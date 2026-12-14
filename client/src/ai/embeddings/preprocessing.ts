import { BGE_CONFIG } from "./bge-config";

/**
 * Normalizes whitespace and applies BGE retrieval query instruction prefix.
 */
export function preprocessBgeQuery(text: string, usePrefix = false): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (usePrefix && !cleaned.startsWith(BGE_CONFIG.queryPrefix)) {
    return `${BGE_CONFIG.queryPrefix}${cleaned}`;
  }
  return cleaned;
}

export function l2NormalizeVector(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) sumSq += vector[i] * vector[i];
  if (sumSq === 0) return vector;
  const inv = 1 / Math.sqrt(sumSq);
  return vector.map((v) => v * inv);
}
