import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowUpRight,
    Bookmark,
    CircleAlert,
    Compass,
    LoaderCircle,
    LocateFixed,
    Minus,
    Plus,
    RefreshCw,
    Search,
    Sparkles,
    X,
} from "lucide-react";
import { Link } from "wouter";

const BRAND_MARK = "/anima-brand-mark_e15d6eac.png";

type DiscoverPoint = {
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

type DiscoverPayload = {
    collection: string;
    totalPoints: number;
    vectorDimensions: number;
    vectorNames: string[];
    projectedAt: string;
    points: DiscoverPoint[];
};

const GENRE_PALETTE: Record<string, string> = {
    Action: "#f14337",
    Adventure: "#e7c66a",
    Drama: "#cab3a8",
    Comedy: "#9bb89e",
    Fantasy: "#b89fd4",
    "Sci-Fi": "#7ea3c4",
    Romance: "#e08e9d",
    Mystery: "#d9916b",
    Psychological: "#d4736c",
    Thriller: "#c95b50",
    Supernatural: "#9e94c7",
    "Slice of Life": "#c7bfa8",
};

function colorForPoint(point: DiscoverPoint): string {
    const primary = point.genres[0];
    if (primary && GENRE_PALETTE[primary]) return GENRE_PALETTE[primary];
    return "#a79f94";
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
}

export default function DiscoverPage() {
    const [data, setData] = useState<DiscoverPayload | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [activeGenre, setActiveGenre] = useState<string>("All");
    const [hovered, setHovered] = useState<{ point: DiscoverPoint; sx: number; sy: number } | null>(null);
    const [selected, setSelected] = useState<DiscoverPoint | null>(null);

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef({ scale: 1, offsetX: 0, offsetY: 0 });
    const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; origX: number; origY: number }>({
        active: false,
        moved: false,
        startX: 0,
        startY: 0,
        origX: 0,
        origY: 0,
    });
    const [zoomReadout, setZoomReadout] = useState(100);

    const loadPoints = useCallback(async (forceRefresh = false) => {
        setLoading(true);
        setError(null);
        try {
            const url = forceRefresh ? "/api/qdrant/points?refresh=1" : "/api/qdrant/points";
            const res = await fetch(url);
            const contentType = res.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(
                    "The backend server returned HTML instead of JSON for /api/qdrant/points. Please restart your dev server (npm run dev) so the new Qdrant route is loaded.",
                );
            }
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Failed to load Qdrant collection (${res.status})`);
            }
            const json = (await res.json()) as DiscoverPayload;
            setData(json);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to connect to Qdrant.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPoints(false);
    }, [loadPoints]);

    const topGenres = useMemo(() => {
        if (!data?.points.length) return [];
        const counts = new Map<string, number>();
        for (const pt of data.points) {
            for (const g of pt.genres) {
                counts.set(g, (counts.get(g) || 0) + 1);
            }
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([genre]) => genre);
    }, [data]);

    const normalizedQuery = searchQuery.trim().toLowerCase();

    const matchingSet = useMemo(() => {
        if (!data?.points.length) return null;
        if (!normalizedQuery && activeGenre === "All") return null;

        const matched = new Set<string | number>();
        for (const pt of data.points) {
            const genreOk = activeGenre === "All" || pt.genres.includes(activeGenre);
            if (!genreOk) continue;
            if (!normalizedQuery) {
                matched.add(pt.id);
                continue;
            }
            const haystack = `${pt.title} ${pt.subtitle || ""} ${pt.studio || ""} ${pt.genres.join(" ")}`.toLowerCase();
            if (haystack.includes(normalizedQuery)) matched.add(pt.id);
        }
        return matched;
    }, [data, normalizedQuery, activeGenre]);

    const nearestNeighbors = useMemo(() => {
        if (!selected || !data?.points.length) return [];
        return data.points
            .filter((pt) => pt.id !== selected.id)
            .map((pt) => ({ point: pt, d: distSq(selected.x, selected.y, pt.x, pt.y) }))
            .sort((a, b) => a.d - b.d)
            .slice(0, 6)
            .map((entry) => entry.point);
    }, [selected, data]);

    const worldToScreen = useCallback((wx: number, wy: number, width: number, height: number) => {
        const { scale, offsetX, offsetY } = viewRef.current;
        const baseScale = Math.min(width, height) * 0.42;
        const sx = width / 2 + offsetX + wx * baseScale * scale;
        const sy = height / 2 + offsetY - wy * baseScale * scale;
        return { sx, sy };
    }, []);

    const drawCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const rect = container.getBoundingClientRect();
        const width = Math.max(320, Math.floor(rect.width));
        const height = Math.max(460, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#11110f";
        ctx.fillRect(0, 0, width, height);

        // Subtle editorial coordinate grid
        const { scale, offsetX, offsetY } = viewRef.current;
        const cx = width / 2 + offsetX;
        const cy = height / 2 + offsetY;
        const baseScale = Math.min(width, height) * 0.42 * scale;

        ctx.strokeStyle = "rgba(241, 238, 231, 0.05)";
        ctx.lineWidth = 1;
        const step = 0.5;
        for (let g = -2; g <= 2; g += step) {
            const gx = cx + g * baseScale;
            const gy = cy + g * baseScale;
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, height);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(width, gy);
            ctx.stroke();
        }

        // Center axes
        ctx.strokeStyle = "rgba(241, 238, 231, 0.11)";
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, height);
        ctx.moveTo(0, cy);
        ctx.lineTo(width, cy);
        ctx.stroke();

        if (!data?.points.length) return;

        const hasFilter = matchingSet !== null;
        const pointRadius = Math.max(1.6, Math.min(3.4, 1.85 * Math.pow(scale, 0.35)));

        // First pass: dim / background points
        for (let i = 0; i < data.points.length; i++) {
            const pt = data.points[i];
            if (hasFilter && matchingSet.has(pt.id)) continue;
            const { sx, sy } = worldToScreen(pt.x, pt.y, width, height);
            if (sx < -10 || sx > width + 10 || sy < -10 || sy > height + 10) continue;

            ctx.globalAlpha = hasFilter ? 0.14 : 0.72;
            ctx.fillStyle = colorForPoint(pt);
            ctx.beginPath();
            ctx.arc(sx, sy, pointRadius, 0, Math.PI * 2);
            ctx.fill();
        }

        // Second pass: highlighted / filtered points
        if (hasFilter) {
            for (let i = 0; i < data.points.length; i++) {
                const pt = data.points[i];
                if (!matchingSet.has(pt.id)) continue;
                const { sx, sy } = worldToScreen(pt.x, pt.y, width, height);
                if (sx < -10 || sx > width + 10 || sy < -10 || sy > height + 10) continue;

                ctx.globalAlpha = 0.95;
                ctx.fillStyle = colorForPoint(pt);
                ctx.beginPath();
                ctx.arc(sx, sy, pointRadius * 1.45, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Draw nearest-neighbor links for selected point
        if (selected) {
            const origin = worldToScreen(selected.x, selected.y, width, height);
            ctx.globalAlpha = 0.55;
            ctx.strokeStyle = "#f14337";
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            for (const nb of nearestNeighbors) {
                const target = worldToScreen(nb.x, nb.y, width, height);
                ctx.beginPath();
                ctx.moveTo(origin.sx, origin.sy);
                ctx.lineTo(target.sx, target.sy);
                ctx.stroke();

                ctx.globalAlpha = 0.95;
                ctx.fillStyle = "#e7c66a";
                ctx.beginPath();
                ctx.arc(target.sx, target.sy, pointRadius * 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.setLineDash([]);

            ctx.globalAlpha = 1;
            ctx.strokeStyle = "#f14337";
            ctx.lineWidth = 1.75;
            ctx.beginPath();
            ctx.arc(origin.sx, origin.sy, pointRadius * 3.1, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Draw hovered crosshair + ring
        if (hovered) {
            const { sx, sy } = worldToScreen(hovered.point.x, hovered.point.y, width, height);
            ctx.globalAlpha = 0.4;
            ctx.strokeStyle = "#f1eee7";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx - 18, sy);
            ctx.lineTo(sx + 18, sy);
            ctx.moveTo(sx, sy - 18);
            ctx.lineTo(sx, sy + 18);
            ctx.stroke();

            ctx.globalAlpha = 1;
            ctx.fillStyle = "#f14337";
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(4.5, pointRadius * 2), 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#f1eee7";
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }

        ctx.globalAlpha = 1;
    }, [data, matchingSet, selected, nearestNeighbors, hovered, worldToScreen]);

    useEffect(() => {
        drawCanvas();
    }, [drawCanvas]);

    useEffect(() => {
        const onResize = () => drawCanvas();
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, [drawCanvas]);

    const findPointAt = useCallback(
        (clientX: number, clientY: number): { point: DiscoverPoint; sx: number; sy: number } | null => {
            const canvas = canvasRef.current;
            if (!canvas || !data?.points.length) return null;
            const rect = canvas.getBoundingClientRect();
            const mx = clientX - rect.left;
            const my = clientY - rect.top;
            const hitRadiusSq = 14 * 14;

            let best: DiscoverPoint | null = null;
            let bestDist = hitRadiusSq;
            let bestSx = 0;
            let bestSy = 0;

            for (let i = 0; i < data.points.length; i++) {
                const pt = data.points[i];
                if (matchingSet && !matchingSet.has(pt.id)) continue;
                const { sx, sy } = worldToScreen(pt.x, pt.y, rect.width, rect.height);
                const d = distSq(mx, my, sx, sy);
                if (d < bestDist) {
                    bestDist = d;
                    best = pt;
                    bestSx = sx;
                    bestSy = sy;
                }
            }
            return best ? { point: best, sx: bestSx, sy: bestSy } : null;
        },
        [data, matchingSet, worldToScreen],
    );

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            origX: viewRef.current.offsetX,
            origY: viewRef.current.offsetY,
        };
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (dragRef.current.active) {
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
            viewRef.current.offsetX = dragRef.current.origX + dx;
            viewRef.current.offsetY = dragRef.current.origY + dy;
            setHovered(null);
            drawCanvas();
            return;
        }
        const hit = findPointAt(e.clientX, e.clientY);
        setHovered(hit);
    };

    const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const wasDrag = dragRef.current.moved;
        dragRef.current.active = false;
        if (!wasDrag) {
            const hit = findPointAt(e.clientX, e.clientY);
            setSelected(hit ? hit.point : null);
        }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const prevScale = viewRef.current.scale;
        const factor = e.deltaY < 0 ? 1.16 : 0.86;
        const nextScale = Math.max(0.45, Math.min(18, prevScale * factor));
        const ratio = nextScale / prevScale;

        const cx = rect.width / 2 + viewRef.current.offsetX;
        const cy = rect.height / 2 + viewRef.current.offsetY;
        viewRef.current.offsetX += (mx - cx) * (1 - ratio);
        viewRef.current.offsetY += (my - cy) * (1 - ratio);
        viewRef.current.scale = nextScale;
        setZoomReadout(Math.round(nextScale * 100));
        drawCanvas();
    };

    const adjustZoom = (factor: number) => {
        const nextScale = Math.max(0.45, Math.min(18, viewRef.current.scale * factor));
        viewRef.current.scale = nextScale;
        setZoomReadout(Math.round(nextScale * 100));
        drawCanvas();
    };

    const resetView = () => {
        viewRef.current = { scale: 1, offsetX: 0, offsetY: 0 };
        setZoomReadout(100);
        drawCanvas();
    };

    const matchedCount = matchingSet ? matchingSet.size : (data?.totalPoints ?? 0);

    return (
        <div className="anima-page discover-page">
            <header className="detail-header">
                <Link href="/" className="brand" aria-label="Return to Anima home">
                    <img src={BRAND_MARK} alt="" className="brand__mark" />
                    <span className="brand__name">ANIMA</span>
                </Link>
                <div className="md-reader-header-links">
                    <Link href="/" className="detail-back">Editorial index</Link>
                    <Link href="/manga" className="detail-back">Manga</Link>
                    <Link href="/reader" className="detail-back">Reader</Link>
                    <Link href="/library" className="detail-back"><Bookmark size={16} /> My library</Link>
                </div>
            </header>

            <main className="discover-main">
                <section className="discover-masthead">
                    <div className="discover-masthead__index">
                        <span>09</span>
                        <p>LATENT<br />ATLAS</p>
                    </div>
                    <div className="discover-masthead__copy">
                        <p className="section-heading__eyebrow"><Compass size={14} /> Qdrant Vector Space</p>
                        <h1>Navigate the<br /><em>embedding space.</em></h1>
                        <p>
                            Every point in this constellation is an anime embedding projected from your Qdrant collection. Hover any coordinate to inspect its metadata, or click a node to trace its nearest semantic neighbors.
                        </p>
                    </div>
                    <div className="discover-telemetry">
                        <div><span>COLLECTION</span><b>{data?.collection || "anime-semantic-multivector-gte"}</b></div>
                        <div><span>INDEXED VECTORS</span><b>{data ? data.totalPoints.toLocaleString() : "—"}</b></div>
                        <div><span>DIMENSIONS</span><b>{data ? `${data.vectorDimensions}D` : "—"}</b></div>
                    </div>
                </section>

                <section className="discover-controls" aria-label="Filter and search vector space">
                    <div className="discover-search">
                        <Search size={16} />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filter points by title, genre, or studio…"
                            aria-label="Filter points by title, genre, or studio"
                        />
                        {searchQuery && (
                            <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear filter">
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="discover-genres" role="tablist" aria-label="Genre clusters">
                        <button
                            type="button"
                            className={activeGenre === "All" ? "is-active" : ""}
                            onClick={() => setActiveGenre("All")}
                        >
                            All ({data?.totalPoints.toLocaleString() || "…"})
                        </button>
                        {topGenres.map((genre) => (
                            <button
                                key={genre}
                                type="button"
                                className={activeGenre === genre ? "is-active" : ""}
                                onClick={() => setActiveGenre(genre)}
                            >
                                <i style={{ background: GENRE_PALETTE[genre] || "#a79f94" }} />
                                {genre}
                            </button>
                        ))}
                    </div>
                </section>

                <section className="discover-stage" aria-label="Interactive embedding space">
                    {loading ? (
                        <div className="discover-state">
                            <LoaderCircle className="spin-icon" size={30} />
                            <h2>Projecting Qdrant embeddings…</h2>
                            <p>Scrolling collection vectors and computing 2D principal components.</p>
                        </div>
                    ) : error ? (
                        <div className="discover-state discover-state--error">
                            <CircleAlert size={30} />
                            <h2>Qdrant signal unreachable.</h2>
                            <p>{error}</p>
                            <button type="button" className="button button--signal" onClick={() => loadPoints(true)}>
                                <RefreshCw size={15} /> Retry connection
                            </button>
                        </div>
                    ) : (
                        <div className="discover-canvas-wrap" ref={containerRef}>
                            <canvas
                                ref={canvasRef}
                                onMouseDown={handleMouseDown}
                                onMouseMove={handleMouseMove}
                                onMouseUp={handleMouseUp}
                                onMouseLeave={() => {
                                    dragRef.current.active = false;
                                    setHovered(null);
                                }}
                                onWheel={handleWheel}
                                style={{ cursor: hovered ? "pointer" : "grab" }}
                            />

                            <div className="discover-hud-top">
                                <span>VISIBLE: <b>{matchedCount.toLocaleString()}</b> / {data?.totalPoints.toLocaleString()}</span>
                                <span>ZOOM: <b>{zoomReadout}%</b></span>
                            </div>

                            <div className="discover-hud-controls">
                                <button type="button" onClick={() => adjustZoom(1.25)} aria-label="Zoom in" title="Zoom in"><Plus size={16} /></button>
                                <button type="button" onClick={() => adjustZoom(0.8)} aria-label="Zoom out" title="Zoom out"><Minus size={16} /></button>
                                <button type="button" onClick={resetView} aria-label="Reset view" title="Reset view"><LocateFixed size={16} /></button>
                                <button type="button" onClick={() => loadPoints(true)} aria-label="Refresh from Qdrant" title="Refresh from Qdrant"><RefreshCw size={15} /></button>
                            </div>

                            {hovered && (
                                <div
                                    className="discover-tooltip"
                                    style={{
                                        left: hovered.sx > (containerRef.current?.clientWidth || 800) * 0.62 ? hovered.sx - 310 : hovered.sx + 18,
                                        top: hovered.sy > (containerRef.current?.clientHeight || 500) * 0.65 ? Math.max(12, hovered.sy - 190) : hovered.sy + 18,
                                    }}
                                >
                                    {hovered.point.coverUrl && (
                                        <img src={hovered.point.coverUrl} alt="" className="discover-tooltip__cover" />
                                    )}
                                    <div className="discover-tooltip__body">
                                        <span className="discover-tooltip__meta">
                                            {hovered.point.year || "—"}
                                            {hovered.point.format ? ` · ${hovered.point.format}` : ""}
                                            {hovered.point.score ? ` · ★ ${hovered.point.score}` : ""}
                                        </span>
                                        <h3>{hovered.point.title}</h3>
                                        {hovered.point.genres.length > 0 && (
                                            <div className="discover-tooltip__genres">
                                                {hovered.point.genres.slice(0, 3).map((g) => (
                                                    <span key={g}>{g}</span>
                                                ))}
                                            </div>
                                        )}
                                        {hovered.point.synopsis && <p>{hovered.point.synopsis}</p>}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {selected && (
                        <aside className="discover-inspector" aria-label="Selected anime details">
                            <div className="discover-inspector__head">
                                <span className="section-heading__eyebrow"><Sparkles size={13} /> Selected vector node</span>
                                <button type="button" onClick={() => setSelected(null)} aria-label="Close inspector"><X size={16} /></button>
                            </div>
                            <div className="discover-inspector__card">
                                {selected.coverUrl && <img src={selected.coverUrl} alt={selected.title} />}
                                <div>
                                    <h3>{selected.title}</h3>
                                    {selected.subtitle && <p className="discover-inspector__sub">{selected.subtitle}</p>}
                                    <p className="discover-inspector__stats">
                                        {[selected.year, selected.format, selected.episodes ? `${selected.episodes} ep` : null, selected.score ? `★ ${selected.score}` : null, selected.studio]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </p>
                                    {selected.genres.length > 0 && (
                                        <div className="discover-tooltip__genres">
                                            {selected.genres.map((g) => <span key={g}>{g}</span>)}
                                        </div>
                                    )}
                                    {selected.synopsis && <p className="discover-inspector__synopsis">{selected.synopsis}</p>}
                                    {selected.anilistId && (
                                        <Link href={`/anime/${selected.anilistId}`} className="text-button">
                                            Open anime file <ArrowUpRight size={15} />
                                        </Link>
                                    )}
                                </div>
                            </div>

                            {nearestNeighbors.length > 0 && (
                                <div className="discover-neighbors">
                                    <p className="section-heading__eyebrow">Nearest in embedding space</p>
                                    <div className="discover-neighbors__list">
                                        {nearestNeighbors.map((nb) => (
                                            <button key={nb.id} type="button" onClick={() => setSelected(nb)}>
                                                <b>{nb.title}</b>
                                                <span>{nb.genres.slice(0, 2).join(" · ") || nb.format || "Vector node"}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </aside>
                    )}
                </section>
            </main>

            <footer className="site-footer">
                <div className="site-footer__brand">
                    <img src={BRAND_MARK} alt="" />
                    <span>ANIMA</span>
                </div>
                <p>Semantic vector atlas powered by Qdrant.</p>
            </footer>
        </div>
    );
}
