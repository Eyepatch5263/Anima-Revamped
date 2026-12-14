import type { Request, Response } from "express";

const DEFAULT_QDRANT_URL = "http://localhost:6333";
const DEFAULT_COLLECTION = "anime-semantic-multivector-gte";
const CACHE_TTL_MS = 10 * 60 * 1000;
const SCROLL_BATCH_SIZE = 1500;
const MAX_POINTS = 25_000;

export type QdrantAnimePoint = {
    id: string | number;
    anilistId: number | null;
    x: number;
    y: number;
    title: string;
    subtitle: string | null;
    genres: string[];
    score: number | null;
    year: number | null;
    format: string | null;
    episodes: number | null;
    studio: string | null;
    synopsis: string | null;
    coverUrl: string | null;
};

export type QdrantDiscoverResponse = {
    collection: string;
    totalPoints: number;
    vectorDimensions: number;
    vectorNames: string[];
    projectedAt: string;
    points: QdrantAnimePoint[];
};

type RawQdrantPoint = {
    id: string | number;
    payload?: Record<string, unknown> | null;
    vector?: number[] | Record<string, number[]> | null;
};

type CachedCollection = {
    expiresAt: number;
    data: QdrantDiscoverResponse;
};

let cachedResponse: CachedCollection | null = null;
let inFlightPromise: Promise<QdrantDiscoverResponse> | null = null;

function qdrantBaseUrl(): string {
    return (process.env.QDRANT_URL || DEFAULT_QDRANT_URL).replace(/\/$/, "");
}

function qdrantCollectionName(): string {
    return process.env.QDRANT_COLLECTION || DEFAULT_COLLECTION;
}

function asString(value: unknown): string | null {
    if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : null;
    }
    return null;
}

function asNumber(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim().length > 0) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

function stripHtml(text: string): string {
    return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractStringList(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value
            .map((item) => {
                if (typeof item === "string") return item.trim();
                if (item && typeof item === "object" && "name" in item) {
                    return asString((item as Record<string, unknown>).name) || "";
                }
                return "";
            })
            .filter(Boolean);
    }
    if (typeof value === "string") {
        return value
            .split(/[,|/]/)
            .map((part) => part.trim())
            .filter(Boolean);
    }
    return [];
}

function extractTitlePair(payload: Record<string, unknown>): { title: string; subtitle: string | null } {
    const titleObj =
        payload.title && typeof payload.title === "object" && !Array.isArray(payload.title)
            ? (payload.title as Record<string, unknown>)
            : null;

    const english =
        asString(payload.title_english) ||
        asString(payload.english_title) ||
        asString(payload.english) ||
        (titleObj ? asString(titleObj.english) || asString(titleObj.userPreferred) : null);

    const romaji =
        asString(payload.title_romaji) ||
        asString(payload.romaji_title) ||
        asString(payload.romaji) ||
        (titleObj ? asString(titleObj.romaji) : null);

    const primary =
        english ||
        asString(payload.title) ||
        asString(payload.name) ||
        romaji ||
        asString(payload.title_native) ||
        "Untitled Anime";

    const secondary = romaji && romaji !== primary ? romaji : asString(payload.title_native);
    return {
        title: primary,
        subtitle: secondary && secondary !== primary ? secondary : null,
    };
}

function extractCoverUrl(payload: Record<string, unknown>): string | null {
    const direct =
        asString(payload.cover_image) ||
        asString(payload.coverUrl) ||
        asString(payload.cover_url) ||
        asString(payload.image_url) ||
        asString(payload.image) ||
        asString(payload.poster) ||
        asString(payload.thumbnail);
    if (direct) return direct;

    const coverObj =
        payload.coverImage && typeof payload.coverImage === "object"
            ? (payload.coverImage as Record<string, unknown>)
            : null;
    if (coverObj) {
        return asString(coverObj.extraLarge) || asString(coverObj.large) || asString(coverObj.medium);
    }
    return asString(payload.coverImage);
}

export function extractAnimeMetadata(
    id: string | number,
    rawPayload?: Record<string, unknown> | null,
): Omit<QdrantAnimePoint, "x" | "y"> {
    const payload = rawPayload || {};
    const { title, subtitle } = extractTitlePair(payload);

    const rawScore =
        asNumber(payload.score) ??
        asNumber(payload.mean_score) ??
        asNumber(payload.averageScore) ??
        asNumber(payload.rating);
    const normalizedScore =
        rawScore === null ? null : rawScore > 10 ? Number((rawScore / 10).toFixed(2)) : Number(rawScore.toFixed(2));

    const genres = extractStringList(payload.genres).length
        ? extractStringList(payload.genres).slice(0, 6)
        : extractStringList(payload.tags).slice(0, 6);

    const rawSynopsis =
        asString(payload.synopsis) || asString(payload.description) || asString(payload.overview) || asString(payload.summary);
    const synopsis = rawSynopsis ? stripHtml(rawSynopsis).slice(0, 220) : null;

    const studiosList = extractStringList(payload.studios);
    const studio = asString(payload.studio) || (studiosList.length ? studiosList.slice(0, 2).join(", ") : null);

    const anilistId =
        asNumber(payload.anilist_id) ??
        asNumber(payload.anilistId) ??
        asNumber(payload.id_anilist) ??
        (typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null);

    return {
        id,
        anilistId,
        title,
        subtitle,
        genres,
        score: normalizedScore,
        year: asNumber(payload.year) ?? asNumber(payload.seasonYear) ?? asNumber(payload.release_year),
        format: asString(payload.format) || asString(payload.type) || asString(payload.media_type),
        episodes: asNumber(payload.episodes) ?? asNumber(payload.episode_count),
        studio,
        synopsis,
        coverUrl: extractCoverUrl(payload),
    };
}

function l2Normalize(vec: number[]): number[] {
    let sumSq = 0;
    for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
    if (sumSq === 0) return vec.slice();
    const inv = 1 / Math.sqrt(sumSq);
    const out = new Array<number>(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] * inv;
    return out;
}

export function combinePointVector(
    rawVector: RawQdrantPoint["vector"],
): { vector: number[]; names: string[] } {
    if (!rawVector) return { vector: [], names: [] };
    if (Array.isArray(rawVector)) {
        return { vector: rawVector, names: ["default"] };
    }
    const entries = Object.entries(rawVector)
        .filter(([, v]) => Array.isArray(v) && v.length > 0)
        .sort(([a], [b]) => a.localeCompare(b));
    if (entries.length === 0) return { vector: [], names: [] };
    if (entries.length === 1) {
        return { vector: entries[0][1], names: [entries[0][0]] };
    }
    const combined: number[] = [];
    const names: string[] = [];
    for (const [name, vec] of entries) {
        names.push(name);
        const normed = l2Normalize(vec);
        for (let i = 0; i < normed.length; i++) combined.push(normed[i]);
    }
    return { vector: combined, names };
}

function powerIterationComponent(
    centered: Float64Array[],
    dim: number,
    deflateVec?: Float64Array,
): Float64Array {
    const vec = new Float64Array(dim);
    for (let d = 0; d < dim; d++) {
        vec[d] = Math.sin((d + 1) * 1.61803398875) + 0.5;
    }

    const normalize = (v: Float64Array) => {
        let norm = 0;
        for (let d = 0; d < dim; d++) norm += v[d] * v[d];
        norm = Math.sqrt(norm);
        if (norm > 1e-12) {
            const inv = 1 / norm;
            for (let d = 0; d < dim; d++) v[d] *= inv;
        } else {
            v[0] = 1;
        }
    };

    if (deflateVec) {
        let dot = 0;
        for (let d = 0; d < dim; d++) dot += vec[d] * deflateVec[d];
        for (let d = 0; d < dim; d++) vec[d] -= dot * deflateVec[d];
    }
    normalize(vec);

    const next = new Float64Array(dim);
    const iterations = 12;
    for (let iter = 0; iter < iterations; iter++) {
        next.fill(0);
        for (let n = 0; n < centered.length; n++) {
            const row = centered[n];
            let proj = 0;
            for (let d = 0; d < dim; d++) proj += row[d] * vec[d];
            for (let d = 0; d < dim; d++) next[d] += proj * row[d];
        }
        if (deflateVec) {
            let dot = 0;
            for (let d = 0; d < dim; d++) dot += next[d] * deflateVec[d];
            for (let d = 0; d < dim; d++) next[d] -= dot * deflateVec[d];
        }
        normalize(next);
        vec.set(next);
    }
    return vec;
}

function robustNormalizeAxis(values: number[]): number[] {
    if (values.length === 0) return [];
    if (values.length === 1) return [0];

    const sorted = [...values].sort((a, b) => a - b);
    const lowIdx = Math.floor(sorted.length * 0.01);
    const highIdx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.99));
    let min = sorted[lowIdx];
    let max = sorted[highIdx];
    if (max - min < 1e-9) {
        min = sorted[0];
        max = sorted[sorted.length - 1];
    }
    const span = max - min;
    if (span < 1e-9) return values.map(() => 0);

    return values.map((v) => {
        const scaled = ((v - min) / span) * 2 - 1;
        return Math.max(-1.05, Math.min(1.05, Number(scaled.toFixed(5))));
    });
}

/**
 * Projects high-dimensional embeddings to 2D coordinates in [-1, 1] using 2-component PCA.
 */
export function projectVectorsTo2D(vectors: number[][]): Array<{ x: number; y: number }> {
    const n = vectors.length;
    if (n === 0) return [];
    if (n === 1) return [{ x: 0, y: 0 }];

    const dim = vectors.reduce((max, v) => Math.max(max, v.length), 0);
    if (dim === 0) return vectors.map(() => ({ x: 0, y: 0 }));

    const mean = new Float64Array(dim);
    for (let i = 0; i < n; i++) {
        const v = vectors[i];
        for (let d = 0; d < v.length; d++) mean[d] += v[d];
    }
    for (let d = 0; d < dim; d++) mean[d] /= n;

    const centered: Float64Array[] = new Array(n);
    for (let i = 0; i < n; i++) {
        const row = new Float64Array(dim);
        const v = vectors[i];
        for (let d = 0; d < dim; d++) {
            row[d] = (d < v.length ? v[d] : 0) - mean[d];
        }
        centered[i] = row;
    }

    const pc1 = powerIterationComponent(centered, dim);
    const pc2 = dim > 1 ? powerIterationComponent(centered, dim, pc1) : new Float64Array(dim);

    const rawX = new Array<number>(n);
    const rawY = new Array<number>(n);
    for (let i = 0; i < n; i++) {
        const row = centered[i];
        let x = 0;
        let y = 0;
        for (let d = 0; d < dim; d++) {
            x += row[d] * pc1[d];
            y += row[d] * pc2[d];
        }
        rawX[i] = x;
        rawY[i] = y;
    }

    const normX = robustNormalizeAxis(rawX);
    const normY = robustNormalizeAxis(rawY);
    return normX.map((x, idx) => ({ x, y: normY[idx] }));
}

async function fetchQdrantPoints(): Promise<QdrantDiscoverResponse> {
    const baseUrl = qdrantBaseUrl();
    const collection = qdrantCollectionName();
    const scrollUrl = `${baseUrl}/collections/${encodeURIComponent(collection)}/points/scroll`;

    const rawPoints: RawQdrantPoint[] = [];
    let offset: string | number | null | undefined = undefined;
    let vectorNames: string[] = [];

    do {
        const body: Record<string, unknown> = {
            limit: SCROLL_BATCH_SIZE,
            with_payload: true,
            with_vector: true,
        };
        if (offset !== undefined && offset !== null) body.offset = offset;

        const response = await fetch(scrollUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(20_000),
        });

        if (!response.ok) {
            throw new Error(`Qdrant returned HTTP ${response.status} for collection "${collection}".`);
        }

        const json = (await response.json()) as {
            result?: { points?: RawQdrantPoint[]; next_page_offset?: string | number | null };
        };
        const batch = json.result?.points || [];
        for (const pt of batch) {
            rawPoints.push(pt);
            if (rawPoints.length >= MAX_POINTS) break;
        }
        offset = json.result?.next_page_offset;
        if (!batch.length || rawPoints.length >= MAX_POINTS) break;
    } while (offset !== undefined && offset !== null);

    const vectors: number[][] = [];
    for (const pt of rawPoints) {
        const combined = combinePointVector(pt.vector);
        if (vectorNames.length === 0 && combined.names.length > 0) {
            vectorNames = combined.names;
        }
        vectors.push(combined.vector);
    }

    const coords = projectVectorsTo2D(vectors);
    const points: QdrantAnimePoint[] = rawPoints.map((pt, idx) => ({
        ...extractAnimeMetadata(pt.id, pt.payload),
        x: coords[idx]?.x ?? 0,
        y: coords[idx]?.y ?? 0,
    }));

    return {
        collection,
        totalPoints: points.length,
        vectorDimensions: vectors[0]?.length ?? 0,
        vectorNames,
        projectedAt: new Date().toISOString(),
        points,
    };
}

export async function getQdrantDiscoverPoints(forceRefresh = false): Promise<QdrantDiscoverResponse> {
    if (!forceRefresh && cachedResponse && cachedResponse.expiresAt > Date.now()) {
        return cachedResponse.data;
    }
    if (!forceRefresh && inFlightPromise) {
        return inFlightPromise;
    }

    inFlightPromise = fetchQdrantPoints()
        .then((data) => {
            cachedResponse = { expiresAt: Date.now() + CACHE_TTL_MS, data };
            return data;
        })
        .finally(() => {
            inFlightPromise = null;
        });

    return inFlightPromise;
}

export async function handleQdrantDiscover(request: Request, response: Response) {
    try {
        const forceRefresh = request.query.refresh === "1" || request.query.refresh === "true";
        const data = await getQdrantDiscoverPoints(forceRefresh);
        response.setHeader("Cache-Control", "public, max-age=300");
        response.status(200).json(data);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to reach Qdrant collection.";
        response.status(502).json({ error: message });
    }
}
