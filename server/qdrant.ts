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
    tags?: string[];
    score: number | null;
    year: number | null;
    format: string | null;
    episodes: number | null;
    studio: string | null;
    synopsis: string | null;
    coverUrl: string | null;
    isAdult?: boolean;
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

    const genres = extractStringList(payload.genres).slice(0, 6);
    const tags = extractStringList(payload.tags).slice(0, 10);
    const effectiveGenres = genres.length ? genres : tags.slice(0, 6);

    const rawSynopsis =
        asString(payload.synopsis) || asString(payload.description) || asString(payload.overview) || asString(payload.summary);
    const synopsis = rawSynopsis ? stripHtml(rawSynopsis).slice(0, 420) : null;

    const studiosList = extractStringList(payload.studios);
    const studio = asString(payload.studio) || (studiosList.length ? studiosList.slice(0, 2).join(", ") : null);

    const anilistId =
        asNumber(payload.anilist_id) ??
        asNumber(payload.anilistId) ??
        asNumber(payload.id_anilist) ??
        (typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null);

    const adultFlag = payload.isAdult === true || payload.is_adult === true || payload.adult === true;
    const ratingStr = (asString(payload.rating) || asString(payload.contentRating) || asString(payload.age_rating) || "").toLowerCase();
    const hasAdultRating = /\b(rx|hentai|erotica|18\+|adult)\b/i.test(ratingStr);
    const hasAdultGenre = [...effectiveGenres, ...tags].some((g) => /^(hentai|erotica)$/i.test(g.trim()));

    return {
        id,
        anilistId,
        title,
        subtitle,
        genres: effectiveGenres,
        tags,
        score: normalizedScore,
        year: asNumber(payload.start_year) ?? asNumber(payload.year) ?? asNumber(payload.seasonYear) ?? asNumber(payload.release_year),
        format: asString(payload.format) || asString(payload.type) || asString(payload.media_type),
        episodes: asNumber(payload.episodes) ?? asNumber(payload.episode_count),
        studio,
        synopsis,
        coverUrl: extractCoverUrl(payload),
        isAdult: adultFlag || hasAdultRating || hasAdultGenre,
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


export type RecommendationRequestBody = {
  semanticQuery?: string;
  dimensions?: Record<string, number>;
  embeddings?: Record<string, number[]>;
  requirements?: {
    genres?: string[];
    demographics?: string[];
    strategic_combat?: boolean;
    power_progression?: boolean;
    moral_complexity?: boolean;
    min_year?: number;
    min_score?: number;
  };
  exclusions?: string[];
  includeAdult?: boolean;
  limit?: number;
};

export type RecommendedCandidate = ReturnType<typeof extractAnimeMetadata> & {
  similarityScore: number;
  matchedDimensions: string[];
};

let cachedSchemaVectorNames: { expiresAt: number; names: string[]; isNamed: boolean } | null = null;

async function getCollectionVectorSchema(): Promise<{ names: string[]; isNamed: boolean }> {
  if (cachedSchemaVectorNames && cachedSchemaVectorNames.expiresAt > Date.now()) {
    return { names: cachedSchemaVectorNames.names, isNamed: cachedSchemaVectorNames.isNamed };
  }
  const baseUrl = qdrantBaseUrl();
  const collection = qdrantCollectionName();
  const res = await fetch(`${baseUrl}/collections/${encodeURIComponent(collection)}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`Qdrant returned HTTP ${res.status} when inspecting collection "${collection}".`);
  }
  const json = (await res.json()) as {
    result?: { config?: { params?: { vectors?: Record<string, unknown> | { size?: number } } } };
  };
  const vectorsConfig = json.result?.config?.params?.vectors;
  let names = ["default"];
  let isNamed = false;
  if (vectorsConfig && typeof vectorsConfig === "object" && !("size" in vectorsConfig)) {
    const keys = Object.keys(vectorsConfig);
    if (keys.length > 0) {
      names = keys;
      isNamed = true;
    }
  }
  cachedSchemaVectorNames = { expiresAt: Date.now() + CACHE_TTL_MS, names, isNamed };
  return { names, isNamed };
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-12 ? dot / denom : 0;
}

export function applyMmrRanking<T extends { id: string | number; relevance: number; vector: number[] }>(
  candidates: T[],
  limit = 16,
  lambda = 0.72,
): T[] {
  if (candidates.length <= limit) {
    return [...candidates].sort((a, b) => b.relevance - a.relevance);
  }
  const remaining = [...candidates].sort((a, b) => b.relevance - a.relevance);
  const selected: T[] = [];

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let maxSimToSelected = 0;
      if (selected.length > 0 && cand.vector.length > 0) {
        for (let j = 0; j < selected.length; j++) {
          const sim = cosineSimilarity(cand.vector, selected[j].vector);
          if (sim > maxSimToSelected) maxSimToSelected = sim;
        }
      }
      const mmrScore = selected.length === 0
        ? cand.relevance
        : lambda * cand.relevance - (1 - lambda) * maxSimToSelected;
      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
      }
    }

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }
  return selected;
}

type QdrantSearchHit = {
  id: string | number;
  score?: number;
  payload?: Record<string, unknown> | null;
  vector?: number[] | Record<string, number[]> | null;
};

async function searchQdrantVector(
  vector: number[],
  vectorName: string | null,
  limit: number,
  includeAdult: boolean,
): Promise<QdrantSearchHit[]> {
  const baseUrl = qdrantBaseUrl();
  const collection = qdrantCollectionName();
  const searchUrl = `${baseUrl}/collections/${encodeURIComponent(collection)}/points/search`;

  const body: Record<string, unknown> = {
    vector: vectorName ? { name: vectorName, vector } : vector,
    limit,
    with_payload: true,
    with_vector: true,
  };

  if (!includeAdult) {
    body.filter = {
      must_not: [
        { key: "is_adult", match: { value: true } },
        { key: "genres", match: { value: "Hentai" } },
        { key: "genres", match: { value: "Erotica" } },
      ],
    };
  }

  const res = await fetch(searchUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`Qdrant search failed (${res.status}) for vector "${vectorName || "default"}".`);
  }
  const json = (await res.json()) as { result?: QdrantSearchHit[] };
  return json.result || [];
}

function computeRequirementBoost(
  meta: ReturnType<typeof extractAnimeMetadata>,
  requirements: RecommendationRequestBody["requirements"],
): number {
  let boost = 0;
  const genreList = meta.genres.map((g) => g.toLowerCase());
  const tagList = (meta.tags || []).map((t) => t.toLowerCase());
  const genreAndTagText = [...genreList, ...tagList].join(" ");
  const synopsisText = (meta.synopsis || "").toLowerCase();

  if (requirements?.genres?.length) {
    let matchedCount = 0;
    for (const g of requirements.genres) {
      const target = g.toLowerCase();
      if (genreList.some((mg) => mg.includes(target))) {
        boost += 0.1;
        matchedCount++;
      } else if (tagList.some((mt) => mt.includes(target))) {
        boost += 0.05;
        matchedCount++;
      }
    }
    if (matchedCount === 0) {
      boost -= 0.18;
    }
  }

  if (requirements?.min_year && meta.year && meta.year >= requirements.min_year) {
    boost += 0.03;
  }
  if (requirements?.min_score && meta.score && meta.score >= requirements.min_score) {
    boost += 0.04;
  }
  if (requirements?.strategic_combat && /strateg|tactic|outsmart|mind|battle|decept/.test(`${genreAndTagText} ${synopsisText}`)) {
    boost += 0.05;
  }
  if (requirements?.power_progression && /power|stronger|level|awak|overpower|grow|cultivat/.test(`${genreAndTagText} ${synopsisText}`)) {
    boost += 0.05;
  }
  if (requirements?.moral_complexity && /moral|anti-hero|dark|ethic|grey|complex|psychological/.test(`${genreAndTagText} ${synopsisText}`)) {
    boost += 0.05;
  }

  // Gentle recency boost based on start_year (favoring modern productions without erasing classics)
  if (meta.year && meta.year >= 2015) {
    const recencyRatio = Math.min(1, (meta.year - 2015) / 11);
    boost += 0.02 + recencyRatio * 0.045;
  } else if (meta.year && meta.year >= 2005) {
    boost += 0.01;
  }

  // Quality signal so high-rated entries edge out obscure low-rated filler
  if (meta.score && meta.score >= 7.5) {
    boost += Math.min(0.04, (meta.score - 7.5) * 0.02);
  }

  return Math.max(-0.2, Math.min(0.35, boost));
}

export async function recommendFromQdrant(body: RecommendationRequestBody) {
  const limit = Math.max(1, Math.min(50, body.limit || 16));
  const includeAdult = Boolean(body.includeAdult);
  const embeddings = body.embeddings || {};
  const weights = body.dimensions || {};
  const exclusions = (body.exclusions || []).map((e) => e.trim().toLowerCase()).filter(Boolean);

  const schema = await getCollectionVectorSchema();
  const availableNames = new Set(schema.names);

  const searchTasks: Array<{ dim: string; weight: number; vector: number[]; qdrantVectorName: string | null }> = [];
  for (const [dim, vec] of Object.entries(embeddings)) {
    if (!Array.isArray(vec) || vec.length === 0) continue;
    const weight = typeof weights[dim] === "number" && weights[dim] > 0 ? weights[dim] : 0.12;
    if (schema.isNamed) {
      if (availableNames.has(dim)) {
        searchTasks.push({ dim, weight, vector: vec, qdrantVectorName: dim });
      }
    } else if (dim === "default" || searchTasks.length === 0) {
      searchTasks.push({ dim, weight, vector: vec, qdrantVectorName: null });
    }
  }

  if (searchTasks.length === 0) {
    const primaryVec = embeddings.default || Object.values(embeddings).find((v) => Array.isArray(v) && v.length > 0);
    if (!primaryVec) {
      throw new Error("No query embeddings were provided.");
    }
    searchTasks.push({
      dim: schema.names[0] || "default",
      weight: 1,
      vector: primaryVec,
      qdrantVectorName: schema.isNamed ? schema.names[0] : null,
    });
  }

    const poolLimit = 250;
    const hitsByDim = await Promise.all(
        searchTasks.map(async (task) => ({
            task,
            hits: await searchQdrantVector(task.vector, task.qdrantVectorName, poolLimit, includeAdult),
        })),
    );

    const RRF_K = 60;
    const maxTheoreticalRrf = searchTasks.reduce((sum, t) => sum + t.weight / (RRF_K + 1), 0) || 1;

    const candidateMap = new Map<
        string | number,
        {
            meta: ReturnType<typeof extractAnimeMetadata>;
            popularityRank: number;
            rrfScore: number;
            scoresByDim: Record<string, number>;
            matchedDimensions: Set<string>;
            vector: number[];
        }
    >();

    for (const { task, hits } of hitsByDim) {
        for (let rank = 0; rank < hits.length; rank++) {
            const hit = hits[rank];
            const meta = extractAnimeMetadata(hit.id, hit.payload);
            if (!includeAdult && meta.isAdult) continue;
            if (meta.score === 0) continue;
            const haystack = `${meta.title} ${meta.genres.join(" ")} ${(meta.tags || []).join(" ")} ${meta.synopsis || ""}`.toLowerCase();
            if (exclusions.some((ex) => haystack.includes(ex))) continue;

            const rawScore = typeof hit.score === "number" ? hit.score : 0;
            const rrfIncrement = task.weight / (RRF_K + rank + 1);
            const existing = candidateMap.get(hit.id);
            if (existing) {
                existing.rrfScore += rrfIncrement;
                existing.scoresByDim[task.dim] = rawScore;
                existing.matchedDimensions.add(task.dim);
            } else {
                const combined = combinePointVector(hit.vector);
                candidateMap.set(hit.id, {
                    meta,
                    popularityRank: asNumber(hit.payload?.popularity_rank) ?? 0,
                    rrfScore: rrfIncrement,
                    scoresByDim: { [task.dim]: rawScore },
                    matchedDimensions: new Set([task.dim]),
                    vector: combined.vector,
                });
            }
        }
    }

    // Retrieve exact vectors for candidate IDs to compute unpenalized fusion scores across all active vectors
    if (searchTasks.length > 1 && candidateMap.size > 0) {
        try {
            const candidateIds = Array.from(candidateMap.keys()).slice(0, 400);
            const pointsRes = await fetch(
                `${qdrantBaseUrl()}/collections/${encodeURIComponent(qdrantCollectionName())}/points`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: JSON.stringify({ ids: candidateIds, with_vector: true, with_payload: false }),
                    signal: AbortSignal.timeout(10_000),
                },
            );
            if (pointsRes.ok) {
                const pointsJson = (await pointsRes.json()) as {
                    result?: Array<{ id: string | number; vector?: Record<string, number[]> | number[] }>;
                };
                const vectorsMap = new Map<string | number, Record<string, number[]>>();
                for (const p of pointsJson.result || []) {
                    if (p.vector && !Array.isArray(p.vector)) {
                        vectorsMap.set(p.id, p.vector);
                    }
                }
                candidateMap.forEach((cand, id) => {
                    const docVecs = vectorsMap.get(id);
                    if (!docVecs) return;
                    for (const task of searchTasks) {
                        if (cand.scoresByDim[task.dim] === undefined && task.qdrantVectorName) {
                            const vecVal = docVecs[task.qdrantVectorName];
                            cand.scoresByDim[task.dim] = vecVal ? cosineSimilarity(task.vector, vecVal) : 0;
                        }
                    }
                });
            }
        } catch {
            // Non-fatal: proceed with available batch scores
        }
    }

    const totalActiveWeight = searchTasks.reduce((sum, s) => sum + s.weight, 0) || 1;

    const scoredCandidates = Array.from(candidateMap.values()).map((entry) => {
        let weightedCosine = 0;
        for (const task of searchTasks) {
            const s = entry.scoresByDim[task.dim] ?? 0;
            weightedCosine += (task.weight / totalActiveWeight) * s;
        }
        const normalizedRrf = Math.min(1, entry.rrfScore / maxTheoreticalRrf);
        const baseSim = 0.7 * weightedCosine + 0.3 * normalizedRrf;

        const popularityScore = Math.min(1.0, Math.log(Math.max(1, entry.popularityRank)) / 13.82) * 0.05;
        let recencyScore = 0;
        if (entry.meta.year && entry.meta.year > 0) {
            const clampedYear = Math.max(1980, Math.min(2026, entry.meta.year));
            recencyScore = Math.pow((clampedYear - 1980) / (2026 - 1980), 2.5);
        }

        const reqBoost = computeRequirementBoost(entry.meta, body.requirements);
        const preRerankScore = Math.max(
            0.01,
            Math.min(0.99, baseSim * (1.0 + popularityScore + recencyScore * 0.25) + reqBoost),
        );

        return {
            id: entry.meta.id,
            meta: entry.meta,
            relevance: preRerankScore,
            similarityScore: Number(preRerankScore.toFixed(4)),
            matchedDimensions: Array.from(entry.matchedDimensions),
            vector: entry.vector,
        };
    });

    const includeVectors = limit > 16;
    const selected = includeVectors
        ? [...scoredCandidates].sort((a, b) => b.relevance - a.relevance).slice(0, limit)
        : applyMmrRanking(scoredCandidates, limit, 0.85);

    const results: Array<RecommendedCandidate & { vector?: number[] }> = selected.map((item) => ({
        ...item.meta,
        similarityScore: item.similarityScore,
        matchedDimensions: item.matchedDimensions,
        ...(includeVectors ? { vector: item.vector } : {}),
    }));

  return {
    collection: qdrantCollectionName(),
    totalCandidates: candidateMap.size,
    returnedCount: results.length,
    searchedDimensions: searchTasks.map((t) => t.dim),
    rerankingMethod: searchTasks.length > 1 ? ("qdrant-multivector-rrf-mmr" as const) : ("qdrant-single-vector-mmr" as const),
    results,
  };
}

export async function handleQdrantRecommend(request: Request, response: Response) {
  try {
    const body = (request.body || {}) as RecommendationRequestBody;
    const result = await recommendFromQdrant(body);
    response.status(200).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to run Qdrant recommendation query.";
    response.status(502).json({ error: message });
  }
}
