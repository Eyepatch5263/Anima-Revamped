import { fetchAnimeRecommendations } from "@/services/anime-search";
import type {
  GpuCapabilities,
  PipelineStage,
  RecommendationApiResponse,
  StructuredSearchSpec,
} from "@/types/recommendation";
import { detectGpuCapabilities } from "./gpu-manager";
import { inferenceScheduler } from "./inference-scheduler";
import { embeddingClient } from "../embeddings/embedding-client";
import { decomposeQueryRuleBased } from "../llm/query-decomposer";
import { classifyQueryComplexity } from "../llm/schemas";
import { webLlmClient } from "../llm/webllm-client";
import { applyClientMmr } from "../reranking/cross-encoder";
import { rerankClient } from "../reranking/rerank-client";

export type OrchestratorOptions = {
  useWebLlm?: boolean;
  useCrossEncoder?: boolean;
  includeAdult?: boolean;
  signal?: AbortSignal;
  onStage?: (stage: PipelineStage, message: string) => void;
  onLog?: (line: string) => void;
};

export type OrchestratorResult = {
  capabilities: GpuCapabilities;
  spec: StructuredSearchSpec;
  response: RecommendationApiResponse;
  timingsMs: {
    decompose: number;
    embed: number;
    retrieve: number;
    rerank: number;
    total: number;
  };
};

export async function runRecommendationPipeline(
  rawQuery: string,
  options: OrchestratorOptions = {},
): Promise<OrchestratorResult> {
  const startedAt = performance.now();
  const query = rawQuery.trim();
  if (!query) {
    throw new Error("Please enter a query or mood to search.");
  }

  const onStage = options.onStage || (() => undefined);
  const log = (msg: string) => {
    console.log(msg);
    options.onLog?.(msg);
  };

  onStage("classifying", "Inspecting browser WebGPU capabilities & classifying query…");
  const capabilities = await detectGpuCapabilities();
  const complexity = classifyQueryComplexity(query);
  log(`[Classifier] query="${query}" -> complexity=${complexity} (device=${capabilities.preferredEmbeddingDevice.toUpperCase()})`);

  // Step 1-2: Simple query skips LLM; complex query uses Qwen2.5-3B WebLLM when enabled + WebGPU ready
  const decomposeStart = performance.now();
  let spec: StructuredSearchSpec;
  if (complexity === "high" && options.useWebLlm && capabilities.llmSupported) {
    onStage("decomposing", "Running Qwen2.5-3B Instruct in WebLLM worker to structure query…");
    try {
      spec = await inferenceScheduler.schedule(
        (sig) => webLlmClient.decomposeQuery(query, sig),
        { timeoutMs: 120_000, signal: options.signal },
      );
    } catch {
      spec = decomposeQueryRuleBased(query);
    }
  } else {
    onStage(
      "decomposing",
      complexity === "simple"
        ? "Simple query detected — skipping LLM and embedding directly with GTE Small…"
        : "Extracting structured semantic dimensions & genre/tag requirements…",
    );
    spec = decomposeQueryRuleBased(query);
  }
  const decomposeMs = Math.round(performance.now() - decomposeStart);
  log(`[Decomposer] source=${spec.source} (${decomposeMs}ms) weights=${JSON.stringify(spec.dimensions)}`);

  // Step 3: Browser-side GTE Small (thenlper/gte-small) embeddings via Transformers.js Worker
  const embedStart = performance.now();
  onStage(
    "embedding",
    `Generating GTE Small query embeddings (${capabilities.preferredEmbeddingDevice.toUpperCase()})…`,
  );
  const embeddings = await inferenceScheduler.schedule(
    (sig) => embeddingClient.embedDimensions(spec.dimension_queries, capabilities.preferredEmbeddingDevice, sig),
    { timeoutMs: 120_000, signal: options.signal },
  );
  const embedMs = Math.round(performance.now() - embedStart);
  log(`[Embeddings] GTE Small generated ${Object.keys(embeddings).length} vector(s) in ${embedMs}ms`);

  // Step 4: Backend Qdrant retrieval (RRF + native adult filter + genre/tag + recency boost)
  const useCrossEncoder = options.useCrossEncoder !== false;
  const retrieveStart = performance.now();
  onStage("retrieving", "Retrieving Top 50 Qdrant candidates with RRF & metadata filtering…");
  const rawResponse = await fetchAnimeRecommendations(
    {
      semanticQuery: spec.semantic_query,
      dimensions: spec.dimensions,
      embeddings,
      requirements: spec.requirements,
      exclusions: spec.exclusions,
      includeAdult: Boolean(options.includeAdult),
      limit: useCrossEncoder ? 50 : 16,
    },
    options.signal,
  );
  const retrieveMs = Math.round(performance.now() - retrieveStart);
  log(`[Qdrant] pooled ${rawResponse.totalCandidates} candidates across [${rawResponse.searchedDimensions.join(", ")}] -> ${rawResponse.returnedCount} returned in ${retrieveMs}ms`);

  // Step 5: Browser Cross-Encoder Reranking + MMR diversification -> Top 16
  const rerankStart = performance.now();
  let finalResponse = rawResponse;
  if (useCrossEncoder && rawResponse.results.length > 0) {
    onStage("reranking", "Running browser cross-encoder reranker & MMR diversification…");
    try {
      const reranked = await inferenceScheduler.schedule(
        (sig) =>
          rerankClient.rerankAndDiversify(
            spec.semantic_query,
            rawResponse.results,
            capabilities.preferredEmbeddingDevice,
            16,
            sig,
          ),
        { timeoutMs: 90_000, signal: options.signal },
      );
      finalResponse = {
        ...rawResponse,
        returnedCount: reranked.length,
        rerankingMethod: "cross-encoder-mmr",
        results: reranked,
      };
    } catch {
      // Graceful fallback to backend RRF + MMR Top 16
      const fallbackTop16 = applyClientMmr(rawResponse.results, 16, 0.72);
      finalResponse = {
        ...rawResponse,
        returnedCount: fallbackTop16.length,
        results: fallbackTop16,
      };
    }
  }
  const rerankMs = Math.round(performance.now() - rerankStart);
  log(`[Rerank+MMR] method=${finalResponse.rerankingMethod} -> Top ${finalResponse.returnedCount} in ${rerankMs}ms`);
  finalResponse.results.forEach((item, idx) => {
    log(
      `  #${String(idx + 1).padStart(2, "0")} ${item.title} (${item.year ?? "—"}) | match=${(item.similarityScore * 100).toFixed(1)}%${item.crossEncoderScore !== undefined ? ` | ce=${item.crossEncoderScore.toFixed(3)}` : ""} | genres=[${item.genres.slice(0, 3).join(", ")}]`,
    );
  });

  onStage(
    "done",
    `Retrieved Top ${finalResponse.returnedCount} anime from ${finalResponse.totalCandidates} Qdrant candidates.`,
  );

  return {
    capabilities,
    spec,
    response: finalResponse,
    timingsMs: {
      decompose: decomposeMs,
      embed: embedMs,
      retrieve: retrieveMs,
      rerank: rerankMs,
      total: Math.round(performance.now() - startedAt),
    },
  };
}
