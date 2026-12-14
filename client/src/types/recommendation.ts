export const SEMANTIC_DIMENSIONS = [
  "default",
  "core_concepts",
  "conflict_types",
  "philosophical_elements",
  "character_archetypes",
  "strategic_elements",
  "world_elements",
  "power_systems",
] as const;

export type SemanticDimension = (typeof SEMANTIC_DIMENSIONS)[number];

export type QueryComplexity = "simple" | "high";

export type DimensionWeights = Record<SemanticDimension, number>;

export type QueryRequirements = {
  genres?: string[];
  demographics?: string[];
  strategic_combat?: boolean;
  power_progression?: boolean;
  moral_complexity?: boolean;
  min_year?: number;
  min_score?: number;
};

export type StructuredSearchSpec = {
  complexity: QueryComplexity;
  semantic_query: string;
  dimension_queries: Partial<Record<SemanticDimension, string>>;
  dimensions: DimensionWeights;
  requirements: QueryRequirements;
  exclusions: string[];
  source: "webllm" | "rule-based";
};

export type GpuCapabilities = {
  webgpuSupported: boolean;
  adapterName: string | null;
  maxBufferSizeMB: number | null;
  preferredEmbeddingDevice: "webgpu" | "wasm";
  llmSupported: boolean;
  reason?: string;
};

export type WorkerModelState = "idle" | "loading" | "ready" | "error" | "unavailable";

export type ModelStatus = {
  state: WorkerModelState;
  modelId: string;
  device: "webgpu" | "wasm" | "none";
  progress: number;
  progressText: string;
  error?: string;
};

export type PipelineStage =
  | "idle"
  | "classifying"
  | "decomposing"
  | "embedding"
  | "retrieving"
  | "reranking"
  | "done"
  | "error";

export type RecommendedAnime = {
  id: string | number;
  anilistId: number | null;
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
  similarityScore: number;
  crossEncoderScore?: number;
  matchedDimensions: SemanticDimension[];
  vector?: number[];
};

export type RecommendationApiRequest = {
  semanticQuery: string;
  dimensions: DimensionWeights;
  embeddings: Partial<Record<SemanticDimension, number[]>>;
  requirements: QueryRequirements;
  exclusions: string[];
  includeAdult?: boolean;
  limit?: number;
};

export type RecommendationApiResponse = {
  collection: string;
  totalCandidates: number;
  returnedCount: number;
  searchedDimensions: string[];
  rerankingMethod: "qdrant-multivector-rrf-mmr" | "qdrant-single-vector-mmr" | "cross-encoder-mmr";
  results: RecommendedAnime[];
};
