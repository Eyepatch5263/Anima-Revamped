import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  CircleAlert,
  Copy,
  LoaderCircle,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { Link } from "wouter";
import { detectGpuCapabilities } from "@/ai/core/gpu-manager";
import { runRecommendationPipeline, type OrchestratorResult } from "@/ai/core/orchestrator";
import { embeddingClient } from "@/ai/embeddings/embedding-client";
import { webLlmClient } from "@/ai/llm/webllm-client";
import { rerankClient } from "@/ai/reranking/rerank-client";
import type { GpuCapabilities, ModelStatus, PipelineStage } from "@/types/recommendation";

const BRAND_MARK = "/anima-brand-mark_e15d6eac.png";

const EXAMPLE_QUERIES = [
  "Intense action battle shonen with superpowers, strategic fights, morally complex characters and a protagonist who gradually becomes overpowered",
  "Rainy cyberpunk noir mystery with philosophical AI themes",
  "Cozy Kyoto slice of life with warm friendships and gentle pacing",
  "Dark psychological mind games with a brilliant anti-hero",
];

const STAGE_LABELS: Record<PipelineStage, string> = {
  idle: "Ready",
  classifying: "01 · Classifying complexity",
  decomposing: "02 · Decomposing semantic dimensions",
  embedding: "03 · Generating GTE Small embeddings",
  retrieving: "04 · Qdrant RRF retrieval & filtering",
  reranking: "05 · Browser cross-encoder + MMR",
  done: "Complete",
  error: "Interrupted",
};

export default function VectorEnginePage() {
  const initialQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("q") || "" : "";

  const [query, setQuery] = useState(initialQuery || EXAMPLE_QUERIES[0]);
  const [useWebLlm, setUseWebLlm] = useState(true);
  const [useCrossEncoder, setUseCrossEncoder] = useState(true);
  const [includeAdult, setIncludeAdult] = useState(false);

  const [capabilities, setCapabilities] = useState<GpuCapabilities | null>(null);

  const [stage, setStage] = useState<PipelineStage>("idle");
  const [stageMessage, setStageMessage] = useState<string>("Enter a query to run browser-native vector inference.");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrchestratorResult | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [showConsole, setShowConsole] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showWebGpuModal, setShowWebGpuModal] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);



  const abortRef = useRef<AbortController | null>(null);
  const autoRanRef = useRef(false);

  useEffect(() => {
    detectGpuCapabilities().then((caps) => {
      setCapabilities(caps);
      if (!caps.llmSupported && !sessionStorage.getItem("anima_webgpu_notice_dismissed")) {
        setShowWebGpuModal(true);
      }
    });
  }, []);

  const executeSearch = useCallback(
    async (text: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setError(null);
      setLogs([`[${new Date().toLocaleTimeString()}] Starting pipeline for: "${text}"`]);
      setStage("classifying");
      try {
        const res = await runRecommendationPipeline(text, {
          useWebLlm,
          useCrossEncoder,
          includeAdult,
          signal: controller.signal,
          onStage: (nextStage, message) => {
            setStage(nextStage);
            setStageMessage(message);
          },
          onLog: (line) => {
            setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${line}`]);
          },
        });
        console.log("result", res);
        setResult(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setStage("idle");
          setStageMessage("Search cancelled.");
          setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] [Cancelled]`]);
          return;
        }
        const msg = err instanceof Error ? err.message : "Recommendation pipeline failed.";
        setStage("error");
        setError(msg);
        setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] [Error] ${msg}`]);
      }
    },
    [useWebLlm, useCrossEncoder, includeAdult],
  );

  useEffect(() => {
    if (initialQuery && !autoRanRef.current) {
      autoRanRef.current = true;
      executeSearch(initialQuery);
    }
  }, [initialQuery, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(query);
  };

  const isRunning =
    stage === "classifying" ||
    stage === "decomposing" ||
    stage === "embedding" ||
    stage === "retrieving" ||
    stage === "reranking";

  return (
    <div className="anima-page rec-page">
      <header className="detail-header">
        <Link href="/" className="brand" aria-label="Return to Anima home">
          <img src={BRAND_MARK} alt="" className="brand__mark" />
          <span className="brand__name">ANIMA</span>
        </Link>
        <div className="md-reader-header-links">
          <Link href="/" className="detail-back">Editorial index</Link>
          <Link href="/discover" className="detail-back">Discover</Link>
          <Link href="/manga" className="detail-back">Manga</Link>
          <Link href="/reader" className="detail-back">Reader</Link>
          <Link href="/library" className="detail-back"><Bookmark size={16} /> My library</Link>
        </div>
      </header>

      <main className="rec-main">
        <section className="rec-masthead">
          <div className="discover-masthead__index">
            <span>08</span>
            <p>VECTOR<br />ENGINE</p>
          </div>
          <div className="rec-masthead__copy">
            <p className="section-heading__eyebrow">Hybrid Browser-Inference Engine</p>
            <h1>Describe a vibe.<br /><em>Let browser AI find it.</em></h1>
            <p>
              Query embeddings run locally in your browser via Transformers.js (GTE Small) with optional WebLLM query decomposition, while Qdrant handles multivector retrieval and MMR diversification.
            </p>
          </div>
        </section>

        <section className="rec-query-desk" aria-label="Semantic query desk">
          <form onSubmit={handleSubmit} className="rec-query-form">
            <label htmlFor="rec-query-input" className="section-heading__eyebrow">Natural language query</label>
            <div className="rec-query-input-row">
              <Search size={18} />
              <input
                id="rec-query-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Describe themes, pacing, character dynamics, or atmosphere…"
              />
              {isRunning ? (
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => abortRef.current?.abort()}
                >
                  <X size={15} /> Cancel
                </button>
              ) : (
                <button type="submit" className="button button--signal" disabled={!query.trim()}>
                  Find
                </button>
              )}
            </div>
          </form>

          <div className="rec-examples">
            <span>BENCHMARK PROMPTS:</span>
            {EXAMPLE_QUERIES.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                className={query === sample ? "is-active" : ""}
                onClick={() => {
                  setQuery(sample);
                  executeSearch(sample);
                }}
              >
                {sample.length > 58 ? `${sample.slice(0, 58)}…` : sample}
              </button>
            ))}
          </div>
          <div className="rec-pipeline-bar" aria-live="polite">
            <div className="rec-pipeline-stage">
              {isRunning && <LoaderCircle className="spin-icon" size={15} />}
              <span>{STAGE_LABELS[stage]}</span>
              <p>{stageMessage}</p>
            </div>
            <div className="rec-timings">
              <button
                type="button"
                role="switch"
                aria-checked={includeAdult}
                onClick={() => setIncludeAdult((v) => !v)}
                style={includeAdult ? { borderColor: "var(--signal)", color: "var(--signal)" } : undefined}
              >
                Adult 18+: {includeAdult ? "On" : "Off"}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={useCrossEncoder}
                onClick={() => setUseCrossEncoder((v) => !v)}
                style={useCrossEncoder ? { borderColor: "var(--signal)", color: "var(--paper)" } : undefined}
              >
                Cross-Encoder: {useCrossEncoder ? "On" : "Off"}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={useWebLlm}
                title={capabilities?.reason || "Toggle Qwen2.5-3B WebLLM query decomposition"}
                onClick={() => {
                  if (!capabilities?.llmSupported) {
                    setShowWebGpuModal(true);
                    return;
                  }
                  setUseWebLlm((v) => !v);
                }}
                style={useWebLlm && capabilities?.llmSupported ? { borderColor: "var(--signal)", color: "var(--paper)" } : undefined}
              >
                Qwen2.5-3B: {capabilities?.llmSupported ? (useWebLlm ? "On" : "Off (Fast)") : "Enable WebGPU"}
              </button>
              {result && (
                <>
                  <span>RRF: <b>{result.timingsMs.retrieve}ms</b></span>
                  <span>RERANK: <b>{result.timingsMs.rerank}ms</b></span>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowConsole((v) => !v)}
                style={showConsole ? { borderColor: "var(--signal)", color: "var(--paper)" } : undefined}
              >
                <Terminal size={12} /> Console ({logs.length})
              </button>
            </div>
          </div>
        </section>

        {showConsole && (
          <section className="rec-console" aria-label="Pipeline execution console">
            <div className="rec-console__head">
              <span><Terminal size={13} /> EXECUTION CONSOLE</span>
              <div>
                {result && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(JSON.stringify(result, null, 2));
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    <Copy size={12} /> {copied ? "Copied JSON" : "Copy JSON"}
                  </button>
                )}
                <button type="button" onClick={() => setLogs([])}>Clear</button>
              </div>
            </div>
            <pre className="rec-console__body">
              {logs.length ? logs.join("\n") : "// Waiting for query execution..."}
            </pre>
          </section>
        )}

        {error && (
          <div className="data-message data-message--error rec-error">
            <CircleAlert size={22} />
            <div>
              <strong>Recommendation pipeline failed.</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        {result && (
          <section className="rec-results" aria-label="Recommended anime">
            <div className="rec-results__head">
              <div>
                <p className="section-heading__eyebrow">Qdrant Top {result.response.returnedCount}</p>
              </div>
            </div>

            {result.response.results.length === 0 ? (
              <div className="data-message data-message--empty">
                <Search size={21} />
                <div>
                  <strong>No matching vectors returned.</strong>
                  <p>Try broadening your query or removing exclusions.</p>
                </div>
              </div>
            ) : (
              <div className="rec-grid">
                {result.response.results.map((item, idx) => {
                  const cardContent = (
                    <>
                      <div className="rec-card__art">
                        {item.coverUrl ? (
                          <img src={item.coverUrl} alt={`Poster for ${item.title}`} loading="lazy" />
                        ) : (
                          <div className="rec-card__fallback" />
                        )}
                        <span className="rec-card__rank">{String(idx + 1).padStart(2, "0")}</span>
                        <b className="rec-card__score">{Math.round(item.similarityScore * 100)}% MATCH</b>
                      </div>
                      <div className="rec-card__body">
                        <p className="rec-card__meta">
                          {[item.year, item.format, item.score ? `★ ${item.score}` : null].filter(Boolean).join(" · ") || "Archive Record"}
                        </p>
                        <h3>{item.title}</h3>
                        {(item.genres.length > 0 || (item.tags && item.tags.length > 0)) && (
                          <div className="rec-card__tags">
                            {item.genres.slice(0, 3).map((g) => (
                              <span key={g}>{g}</span>
                            ))}
                            {item.tags?.slice(0, 2).map((t) => (
                              <span key={`tag-${t}`}>{t}</span>
                            ))}
                          </div>
                        )}
                        {item.synopsis && <p className="rec-card__synopsis">{item.synopsis}</p>}
                      </div>
                    </>
                  );

                  return item.anilistId ? (
                    <Link key={item.id} href={`/anime/${item.anilistId}`} className="rec-card">
                      {cardContent}
                    </Link>
                  ) : (
                    <article key={item.id} className="rec-card">
                      {cardContent}
                    </article>
                  );
                })}
              </div>
            )}
            <div className="rec-pipeline-bar" aria-live="polite">
              <div className="rec-pipeline-stage">
                {isRunning && <LoaderCircle className="spin-icon" size={15} />}
                <span>{STAGE_LABELS[stage]}</span>
                <p>{stageMessage}</p>
              </div>
              <div className="rec-timings">
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeAdult}
                  onClick={() => setIncludeAdult((v) => !v)}
                  style={includeAdult ? { borderColor: "var(--signal)", color: "var(--signal)" } : undefined}
                >
                  Adult 18+: {includeAdult ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useCrossEncoder}
                  onClick={() => setUseCrossEncoder((v) => !v)}
                  style={useCrossEncoder ? { borderColor: "var(--signal)", color: "var(--paper)" } : undefined}
                >
                  Cross-Encoder: {useCrossEncoder ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useWebLlm}
                  disabled={!capabilities?.llmSupported}
                  onClick={() => setUseWebLlm((v) => !v)}
                  style={useWebLlm ? { borderColor: "var(--signal)", color: "var(--paper)" } : undefined}
                >
                  Qwen2.5-3B: {capabilities?.llmSupported ? (useWebLlm ? "On" : "Off (Fast)") : "No WebGPU"}
                </button>
                {result && (
                  <>
                    <span>RRF: <b>{result.timingsMs.retrieve}ms</b></span>
                    <span>RERANK: <b>{result.timingsMs.rerank}ms</b></span>
                  </>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {showWebGpuModal && (
        <div className="rec-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="webgpu-modal-title">
          <div className="rec-modal">
            <div className="rec-modal__head">
              <span className="section-heading__eyebrow">WebGPU Required for Qwen2.5-3B</span>
              <button
                type="button"
                aria-label="Close popup"
                onClick={() => {
                  sessionStorage.setItem("anima_webgpu_notice_dismissed", "1");
                  setShowWebGpuModal(false);
                }}
              >
                <X size={16} />
              </button>
            </div>
            <h2 id="webgpu-modal-title">Enable browser WebGPU flags</h2>
            <p>
              Websites cannot toggle <code>chrome://flags</code> automatically for security reasons, so please enable these two flags in Chrome/Chromium and relaunch to unlock in-browser Qwen2.5-3B inference:
            </p>
            <div className="rec-modal__flags">
              {["chrome://flags/#enable-unsafe-webgpu", "chrome://flags/#enable-vulkan"].map((flagUrl) => (
                <div key={flagUrl} className="rec-modal__flag-row">
                  <code>{flagUrl}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(flagUrl);
                      setCopiedFlag(flagUrl);
                      setTimeout(() => setCopiedFlag(null), 1500);
                    }}
                  >
                    <Copy size={12} /> {copiedFlag === flagUrl ? "Copied" : "Copy"}
                  </button>
                </div>
              ))}
            </div>
            <div className="rec-modal__actions">
              <button
                type="button"
                className="button button--signal"
                onClick={() => {
                  sessionStorage.setItem("anima_webgpu_notice_dismissed", "1");
                  setShowWebGpuModal(false);
                }}
              >
                Continue with Fast Mode (WASM)
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="site-footer">
        <div className="site-footer__brand">
          <img src={BRAND_MARK} alt="" />
          <span>ANIMA</span>
        </div>
        <p>Browser-native GTE Small inference · Qdrant multivector MMR retrieval.</p>
        <Link href="/discover">Explore latent atlas <ArrowUpRight size={15} /></Link>
      </footer>
    </div>
  );
}
