import type { ModelStatus, SemanticDimension } from "@/types/recommendation";
import { BGE_CONFIG } from "./bge-config";
import { preprocessBgeQuery } from "./preprocessing";

type StatusListener = (status: ModelStatus) => void;

export class EmbeddingClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  private listeners = new Set<StatusListener>();
  private status: ModelStatus = {
    state: "idle",
    modelId: BGE_CONFIG.modelId,
    device: "none",
    progress: 0,
    progressText: "Embedding worker idle",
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
    const worker = new Worker(new URL("../workers/embedding.worker.ts", import.meta.url), {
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
        entry.reject(new Error(msg.error || "Embedding worker failed."));
      } else {
        entry.resolve(msg);
      }
    };

    worker.onerror = (err) => {
      const error = new Error(err.message || "Embedding worker crashed.");
      this.emitStatus({ state: "error", error: error.message, progressText: "Worker crashed" });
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
        reject(new DOMException("Embedding request aborted", "AbortError"));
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

  async init(preferredDevice: "webgpu" | "wasm" = "webgpu"): Promise<void> {
    await this.callWorker({ type: "init", preferredDevice });
  }

  async embedDimensions(
    queries: Partial<Record<SemanticDimension, string>>,
    preferredDevice: "webgpu" | "wasm" = "webgpu",
    signal?: AbortSignal,
  ): Promise<Partial<Record<SemanticDimension, number[]>>> {
    const entries = Object.entries(queries)
      .map(([dim, text]) => [dim as SemanticDimension, preprocessBgeQuery(text || "")] as const)
      .filter(([, text]) => text.length > 0);

    if (entries.length === 0) return {};

    const res = await this.callWorker<{ vectors: number[][] }>(
      {
        type: "embed",
        texts: entries.map(([, text]) => text),
        preferredDevice,
      },
      signal,
    );

    const out: Partial<Record<SemanticDimension, number[]>> = {};
    entries.forEach(([dim], idx) => {
      if (Array.isArray(res.vectors?.[idx])) {
        out[dim] = res.vectors[idx];
      }
    });
    return out;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
    this.emitStatus({ state: "idle", progress: 0, device: "none", progressText: "Unloaded" });
  }
}

export const embeddingClient = new EmbeddingClient();
