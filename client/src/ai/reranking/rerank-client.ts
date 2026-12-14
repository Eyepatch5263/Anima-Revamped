import type { ModelStatus, RecommendedAnime } from "@/types/recommendation";
import { applyClientMmr, CROSS_ENCODER_CONFIG, formatCandidatePassage } from "./cross-encoder";

type StatusListener = (status: ModelStatus) => void;

export class RerankClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  private listeners = new Set<StatusListener>();
  private status: ModelStatus = {
    state: "idle",
    modelId: CROSS_ENCODER_CONFIG.modelId,
    device: "none",
    progress: 0,
    progressText: "Cross-encoder idle",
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
    const worker = new Worker(new URL("../workers/reranking.worker.ts", import.meta.url), {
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
        entry.reject(new Error(msg.error || "Cross-encoder worker failed."));
      } else {
        entry.resolve(msg);
      }
    };

    worker.onerror = (err) => {
      const error = new Error(err.message || "Cross-encoder worker crashed.");
      this.emitStatus({ state: "error", error: error.message, progressText: "Worker crashed" });
      this.pending.forEach((entry) => entry.reject(error));
      this.pending.clear();
      this.worker?.terminate();
      this.worker = null;
    };

    this.worker = worker;
    return worker;
  }

  async rerankAndDiversify(
    query: string,
    candidates: RecommendedAnime[],
    preferredDevice: "webgpu" | "wasm" = "webgpu",
    limit = 16,
    signal?: AbortSignal,
  ): Promise<RecommendedAnime[]> {
    if (candidates.length === 0) return [];
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const topSlice = candidates.slice(0, CROSS_ENCODER_CONFIG.maxCandidates);
    const passages = topSlice.map(formatCandidatePassage);

    const worker = this.ensureWorker();
    const id = ++this.reqCounter;

    const res = await new Promise<{ scores: number[] }>((resolve, reject) => {
      const onAbort = () => {
        this.pending.delete(id);
        reject(new DOMException("Reranking aborted", "AbortError"));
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

      worker.postMessage({ id, type: "rerank", query, passages, preferredDevice });
    });

    const scored = topSlice.map((item, idx) => {
      const rawCE = typeof res.scores?.[idx] === "number" ? res.scores[idx] : item.similarityScore;
      // Calibrate conservative MS-MARCO sigmoid outputs with x^0.3, then blend 30% CE + 70% vector similarity
      const calibratedCE = Math.pow(Math.max(0, rawCE), 0.3);
      const blended = calibratedCE * 0.3 + item.similarityScore * 0.7;

      let recencyScore = 0;
      if (item.year && item.year > 0) {
        const clampedYear = Math.max(1980, Math.min(2026, item.year));
        recencyScore = Math.pow((clampedYear - 1980) / (2026 - 1980), 2.5);
      }
      const boosted = Number(Math.min(0.99, blended * (1.0 + recencyScore * 0.15)).toFixed(4));

      return {
        ...item,
        crossEncoderScore: Number(calibratedCE.toFixed(4)),
        similarityScore: boosted,
      };
    });

    return applyClientMmr(scored, limit, 0.85);
  }
}

export const rerankClient = new RerankClient();
