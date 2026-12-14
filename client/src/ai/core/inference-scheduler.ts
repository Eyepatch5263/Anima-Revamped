/**
 * Coordinates heavy WebGPU/WASM worker jobs sequentially so Worker 1 (WebLLM)
 * and Worker 2 (Transformers.js) do not contend for GPU memory simultaneously.
 */
export class InferenceScheduler {
  private tail: Promise<unknown> = Promise.resolve();

  schedule<T>(
    task: (signal: AbortSignal) => Promise<T>,
    options: { timeoutMs?: number; signal?: AbortSignal } = {},
  ): Promise<T> {
    const timeoutMs = options.timeoutMs ?? 60_000;
    const externalSignal = options.signal;

    const run = this.tail.then(async () => {
      if (externalSignal?.aborted) {
        throw new DOMException("Inference cancelled", "AbortError");
      }

      const controller = new AbortController();
      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await task(controller.signal);
      } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener("abort", onExternalAbort);
      }
    });

    this.tail = run.catch(() => undefined);
    return run;
  }
}

export const inferenceScheduler = new InferenceScheduler();
