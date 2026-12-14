import type { GpuCapabilities } from "@/types/recommendation";

let cachedCapabilities: GpuCapabilities | null = null;

export async function detectGpuCapabilities(): Promise<GpuCapabilities> {
  if (cachedCapabilities) return cachedCapabilities;

  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { gpu?: { requestAdapter: (opts?: any) => Promise<any> } }) : null;
  if (!nav?.gpu) {
    cachedCapabilities = {
      webgpuSupported: false,
      adapterName: null,
      maxBufferSizeMB: null,
      preferredEmbeddingDevice: "wasm",
      llmSupported: false,
      reason: "navigator.gpu is unavailable in this browser (on Linux Chrome, enable chrome://flags/#enable-unsafe-webgpu and #enable-vulkan).",
    };
    return cachedCapabilities;
  }

  try {
    const adapter =
      (await nav.gpu.requestAdapter({ powerPreference: "high-performance" })) ||
      (await nav.gpu.requestAdapter());
    if (!adapter) {
      cachedCapabilities = {
        webgpuSupported: false,
        adapterName: null,
        maxBufferSizeMB: null,
        preferredEmbeddingDevice: "wasm",
        llmSupported: false,
        reason: "WebGPU adapter returned null (on Linux Chrome, enable chrome://flags/#enable-unsafe-webgpu and #enable-vulkan).",
      };
      return cachedCapabilities;
    }

    const info = (adapter as any).info || (await (adapter as any).requestAdapterInfo?.().catch(() => null));
    const adapterName = info?.description || info?.device || info?.vendor || "WebGPU Adapter";
    const maxBufferBytes = adapter.limits?.maxBufferSize;
    const maxBufferSizeMB = typeof maxBufferBytes === "number" ? Math.round(maxBufferBytes / (1024 * 1024)) : null;

    cachedCapabilities = {
      webgpuSupported: true,
      adapterName,
      maxBufferSizeMB,
      preferredEmbeddingDevice: "webgpu",
      llmSupported: true,
    };
    return cachedCapabilities;
  } catch {
    cachedCapabilities = {
      webgpuSupported: false,
      adapterName: null,
      maxBufferSizeMB: null,
      preferredEmbeddingDevice: "wasm",
      llmSupported: false,
    };
    return cachedCapabilities;
  }
}
