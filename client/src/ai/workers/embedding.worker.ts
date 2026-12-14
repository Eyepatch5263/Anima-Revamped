import { env, pipeline } from "@huggingface/transformers";
import { BGE_CONFIG } from "../embeddings/bge-config";

env.allowLocalModels = false;

type ExtractorFn = (
  texts: string | string[],
  options?: { pooling?: "mean" | "cls" | "none"; normalize?: boolean },
) => Promise<{ tolist: () => number[][] }>;

let extractor: ExtractorFn | null = null;
let activeDevice: "webgpu" | "wasm" = "wasm";
let loadingPromise: Promise<void> | null = null;

async function ensureModel(preferredDevice: "webgpu" | "wasm") {
  if (extractor) return;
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
          progressText: `Loading ${BGE_CONFIG.modelId} (${device.toUpperCase()})…`,
        });

        const pipe = await (pipeline as any)("feature-extraction", BGE_CONFIG.modelId, {
          device,
          dtype: device === "webgpu" ? "fp32" : "q8",
          progress_callback: (info: any) => {
            if (typeof info?.progress === "number") {
              self.postMessage({
                type: "status",
                state: "loading",
                device,
                progress: Math.round(info.progress),
                progressText: info.file ? `Downloading ${info.file} (${Math.round(info.progress)}%)` : `Loading model (${Math.round(info.progress)}%)`,
              });
            }
          },
        });

        extractor = pipe as ExtractorFn;
        activeDevice = device;
        self.postMessage({
          type: "status",
          state: "ready",
          device,
          progress: 100,
          progressText: `GTE Small ready (${device.toUpperCase()})`,
        });
        return;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Failed to load BGE embedding model.");
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, texts, preferredDevice = "webgpu" } = event.data || {};
  try {
    if (type === "init") {
      await ensureModel(preferredDevice);
      self.postMessage({ id, type: "init:done", device: activeDevice });
      return;
    }

    if (type === "embed") {
      await ensureModel(preferredDevice);
      if (!extractor) throw new Error("Embedding pipeline unavailable.");
      const inputList: string[] = Array.isArray(texts) ? texts : [String(texts || "")];
      const output = await extractor(inputList, {
        pooling: BGE_CONFIG.pooling,
        normalize: BGE_CONFIG.normalize,
      });
      const vectors = output.tolist();
      self.postMessage({ id, type: "embed:done", vectors, device: activeDevice });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Embedding worker error";
    self.postMessage({
      id,
      type: "error",
      error: message,
    });
  }
};
