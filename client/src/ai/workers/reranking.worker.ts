import { env, AutoTokenizer, AutoModelForSequenceClassification } from "@huggingface/transformers";
import { CROSS_ENCODER_CONFIG } from "../reranking/cross-encoder";

env.allowLocalModels = false;

let tokenizer: any = null;
let model: any = null;
let activeDevice: "webgpu" | "wasm" = "wasm";
let loadingPromise: Promise<void> | null = null;

async function ensureReranker(preferredDevice: "webgpu" | "wasm") {
  if (tokenizer && model) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const devicesToTry: Array<"webgpu" | "wasm"> =
      preferredDevice === "webgpu" ? ["webgpu", "wasm"] : ["wasm"];

    let lastError: unknown = null;
    for (const device of devicesToTry) {
      try {
        self.postMessage({
          type: "status",
          state: "loading",
          device,
          progress: 0,
          progressText: `Loading cross-encoder (${device.toUpperCase()})…`,
        });

        const progress_callback = (info: any) => {
          if (typeof info?.progress === "number") {
            self.postMessage({
              type: "status",
              state: "loading",
              device,
              progress: Math.round(info.progress),
              progressText: info.file
                ? `Downloading ${info.file} (${Math.round(info.progress)}%)`
                : `Loading cross-encoder (${Math.round(info.progress)}%)`,
            });
          }
        };

        tokenizer = await AutoTokenizer.from_pretrained(CROSS_ENCODER_CONFIG.modelId, { progress_callback });
        model = await AutoModelForSequenceClassification.from_pretrained(CROSS_ENCODER_CONFIG.modelId, {
          device,
          dtype: device === "webgpu" ? "fp32" : "q8",
          progress_callback,
        });

        activeDevice = device;
        self.postMessage({
          type: "status",
          state: "ready",
          device,
          progress: 100,
          progressText: `Cross-encoder ready (${device.toUpperCase()})`,
        });
        return;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Failed to load cross-encoder model.");
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, query, passages, preferredDevice = "webgpu" } = event.data || {};
  try {
    if (type === "rerank") {
      await ensureReranker(preferredDevice);
      const docs: string[] = Array.isArray(passages) ? passages : [];
      if (docs.length === 0) {
        self.postMessage({ id, type: "rerank:done", scores: [], device: activeDevice });
        return;
      }

      const queries = new Array(docs.length).fill(String(query || ""));
      const inputs = tokenizer(queries, {
        text_pair: docs,
        padding: true,
        truncation: true,
        max_length: 256,
      });

      const outputs = await model(inputs);
      const logitsData = outputs.logits?.data as Float32Array | number[] | undefined;
      const scores: number[] = [];
      if (logitsData) {
        for (let i = 0; i < docs.length; i++) {
          scores.push(sigmoid(Number(logitsData[i] ?? 0)));
        }
      }
      self.postMessage({ id, type: "rerank:done", scores, device: activeDevice });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cross-encoder worker error";
    self.postMessage({ id, type: "error", error: message });
  }
};
