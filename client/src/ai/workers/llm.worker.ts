import { CreateMLCEngine, type MLCEngineInterface } from "@mlc-ai/web-llm";
import { WEBLLM_CONFIG } from "../embeddings/bge-config";
import { buildQueryDecompositionPrompt, QUERY_DECOMPOSITION_SYSTEM_PROMPT } from "../llm/prompts";

let engine: MLCEngineInterface | null = null;
let loadingPromise: Promise<void> | null = null;

async function ensureEngine(modelId: string) {
  if (engine) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    self.postMessage({
      type: "status",
      state: "loading",
      device: "webgpu",
      progress: 0,
      progressText: `Initializing ${modelId}…`,
    });

    engine = await CreateMLCEngine(modelId, {
      initProgressCallback: (report) => {
        self.postMessage({
          type: "status",
          state: "loading",
          device: "webgpu",
          progress: Math.round((report.progress || 0) * 100),
          progressText: report.text || "Loading WebLLM weights…",
        });
      },
    });

    self.postMessage({
      type: "status",
      state: "ready",
      device: "webgpu",
      progress: 100,
      progressText: `${modelId} ready (WebGPU)`,
    });
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, query, modelId = WEBLLM_CONFIG.modelId } = event.data || {};
  try {
    if (type === "init") {
      await ensureEngine(modelId);
      self.postMessage({ id, type: "init:done" });
      return;
    }

    if (type === "decompose") {
      await ensureEngine(modelId);
      if (!engine) throw new Error("WebLLM engine unavailable.");
      const reply = await engine.chat.completions.create({
        messages: [
          { role: "system", content: QUERY_DECOMPOSITION_SYSTEM_PROMPT },
          { role: "user", content: buildQueryDecompositionPrompt(String(query || "")) },
        ],
        temperature: WEBLLM_CONFIG.temperature,
        max_tokens: WEBLLM_CONFIG.maxTokens,
      });
      const content = reply.choices?.[0]?.message?.content || "";
      self.postMessage({ id, type: "decompose:done", content });
      return;
    }

    if (type === "unload") {
      await engine?.unload();
      engine = null;
      self.postMessage({
        type: "status",
        state: "idle",
        device: "none",
        progress: 0,
        progressText: "WebLLM unloaded",
      });
      self.postMessage({ id, type: "unload:done" });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "WebLLM worker error";
    self.postMessage({ id, type: "error", error: message });
  }
};
