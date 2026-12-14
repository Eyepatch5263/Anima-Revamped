export const BGE_CONFIG = {
  modelId: "Xenova/gte-small",
  dimensions: 384,
  pooling: "mean" as const,
  normalize: true,
  queryPrefix: "",
  maxLength: 512,
};

export const WEBLLM_CONFIG = {
  // modelId: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
  modelId: "Qwen2.5-3B-Instruct-q4f16_1-MLC",
  fallbackModelId: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  maxTokens: 512,
  temperature: 0.15,
};
