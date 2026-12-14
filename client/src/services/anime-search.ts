import type { RecommendationApiRequest, RecommendationApiResponse } from "@/types/recommendation";

export async function fetchAnimeRecommendations(
  payload: RecommendationApiRequest,
  signal?: AbortSignal,
): Promise<RecommendationApiResponse> {
  const response = await fetch("/api/recommendations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(
      "Backend returned HTML instead of JSON for /api/recommendations. Restart your dev server (npm run dev) so the new route is active.",
    );
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Recommendation API failed (${response.status}).`);
  }

  return (await response.json()) as RecommendationApiResponse;
}
