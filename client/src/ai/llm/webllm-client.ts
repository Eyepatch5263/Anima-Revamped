import type { DimensionWeights, ModelStatus, SemanticDimension, StructuredSearchSpec } from "@/types/recommendation";
import { WEBLLM_CONFIG } from "../embeddings/bge-config";
import { normalizeDimensionWeights } from "./schemas";
import { decomposeQueryRuleBased } from "./query-decomposer";

type StatusListener = (status: ModelStatus) => void;

function extractJsonObject(raw: string): unknown {
  const cleaned = raw.replace(/```json|```/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("WebLLM did not return a JSON object.");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

export class WebLLMClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  private listeners = new Set<StatusListener>();
  private status: ModelStatus = {
    state: "idle",
    modelId: WEBLLM_CONFIG.modelId,
    device: "none",
    progress: 0,
    progressText: "WebLLM idle (loads on demand)",
  };

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  getStatus(): ModelStatus {
    return this.status;
  }

  private emitStatus(next: Partial<ModelStatus>) {
    this.status = { ...this.status, ...next };
    this.listeners.forEach((fn) => fn(this.status));
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("../workers/llm.worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data || {};
      if (msg.type === "status") {
        this.emitStatus({
          state: msg.state,
          device: msg.device || this.status.device,
          progress: typeof msg.progress === "number" ? msg.progress : this.status.progress,
          progressText: msg.progressText || this.status.progressText,
        });
        return;
      }

      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);

      if (msg.type === "error") {
        this.emitStatus({ state: "error", error: msg.error, progressText: msg.error });
        entry.reject(new Error(msg.error || "WebLLM worker error"));
      } else {
        entry.resolve(msg);
      }
    };

    worker.onerror = (err) => {
      const error = new Error(err.message || "WebLLM worker crashed.");
      this.emitStatus({ state: "error", error: error.message, progressText: "WebLLM worker crashed" });
      this.pending.forEach((entry) => entry.reject(error));
      this.pending.clear();
      this.worker?.terminate();
      this.worker = null;
    };

    this.worker = worker;
    return worker;
  }

  private callWorker<T>(payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    const worker = this.ensureWorker();
    const id = ++this.reqCounter;

    return new Promise<T>((resolve, reject) => {
      const onAbort = () => {
        this.pending.delete(id);
        reject(new DOMException("WebLLM request aborted", "AbortError"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });

      this.pending.set(id, {
        resolve: (val) => {
          signal?.removeEventListener("abort", onAbort);
          resolve(val);
        },
        reject: (err) => {
          signal?.removeEventListener("abort", onAbort);
          reject(err);
        },
      });

      worker.postMessage({ id, ...payload });
    });
  }

  async decomposeQuery(query: string, signal?: AbortSignal): Promise<StructuredSearchSpec> {
    const res = await this.callWorker<{ content: string }>(
      { type: "decompose", query, modelId: WEBLLM_CONFIG.modelId },
      signal,
    );

    const parsed = extractJsonObject(res.content) as Record<string, any>;
    const fallback = decomposeQueryRuleBased(query);
    const rawFields = (parsed?.fields || parsed || {}) as Record<string, unknown>;
    const rawWeights = (parsed?.weights || parsed?.dimensions || {}) as Record<string, unknown>;

    const fieldVal = (key: string): string => {
      const v = rawFields[key];
      if (Array.isArray(v)) return v.map(String).join(", ").trim();
      return typeof v === "string" ? v.trim() : "";
    };
    const weightVal = (key: string): number => {
      const v = Number(rawWeights[key]);
      return Number.isFinite(v) && v > 0 ? v : 0;
    };

    const strictRel = fieldVal("strict_relationships") || fieldVal("default") || query;
    const dimensionQueries: Partial<Record<SemanticDimension, string>> = {
      default: strictRel,
      core_concepts: fieldVal("core_concepts"),
      character_archetypes: fieldVal("character_archetypes"),
      conflict_types: fieldVal("conflict_types"),
      power_systems: fieldVal("power_systems"),
      strategic_elements: fieldVal("strategic_elements"),
      philosophical_elements: fieldVal("philosophical_elements"),
      world_elements: fieldVal("world_elements"),
    };

    const rawDimWeights: Partial<DimensionWeights> = {
      default: weightVal("strict_relationships") || weightVal("default"),
      core_concepts: weightVal("core_concepts"),
      character_archetypes: weightVal("character_archetypes"),
      conflict_types: weightVal("conflict_types"),
      power_systems: weightVal("power_systems"),
      strategic_elements: weightVal("strategic_elements"),
      philosophical_elements: weightVal("philosophical_elements"),
      world_elements: weightVal("world_elements"),
    };

    // Only keep dimension queries with positive weight
    const dimensions = normalizeDimensionWeights(rawDimWeights);
    const activeQueries: Partial<Record<SemanticDimension, string>> = {};
    for (const [dim, w] of Object.entries(dimensions) as Array<[SemanticDimension, number]>) {
      if (w > 0) {
        activeQueries[dim] = dimensionQueries[dim] || query;
      }
    }

    return {
      complexity: "high",
      semantic_query: query,
      dimension_queries: Object.keys(activeQueries).length ? activeQueries : { default: query },
      dimensions,
      requirements: fallback.requirements,
      exclusions: fallback.exclusions,
      source: "webllm",
    };
  }

  async unload(): Promise<void> {
    if (!this.worker) return;
    await this.callWorker({ type: "unload" }).catch(() => undefined);
    this.worker.terminate();
    this.worker = null;
  }
}

export const webLlmClient = new WebLLMClient();
