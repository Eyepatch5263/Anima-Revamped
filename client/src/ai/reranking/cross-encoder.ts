import type { RecommendedAnime } from "@/types/recommendation";

export const CROSS_ENCODER_CONFIG = {
  modelId: "Xenova/ms-marco-MiniLM-L-6-v2",
  maxCandidates: 50,
};

export function formatCandidatePassage(item: RecommendedAnime): string {
  let title = item.subtitle || item.title;
  if (item.title && item.title !== title) {
    title += ` (${item.title})`;
  }
  const parts = [`Title: ${title}`];
  if (item.synopsis) {
    parts.push(`Description: ${item.synopsis}`);
  } else if (item.genres.length || item.tags?.length) {
    parts.push(`Themes: ${[...item.genres, ...(item.tags || [])].slice(0, 6).join(", ")}`);
  }
  return parts.join(" | ").slice(0, 480);
}

function calculateDocumentSimilarity(docA: RecommendedAnime, docB: RecommendedAnime): number {
  const genresA = new Set(docA.genres || []);
  const genresB = docB.genres || [];
  const commonGenres = genresB.filter((g) => genresA.has(g)).length;

  const tagsA = new Set(docA.tags || []);
  const tagsB = docB.tags || [];
  const commonTags = tagsB.filter((t) => tagsA.has(t)).length;

  const unionGenres = Math.max(1, genresA.size + genresB.length - commonGenres);
  const unionTags = Math.max(1, tagsA.size + tagsB.length - commonTags);

  const genreOverlap = commonGenres / unionGenres;
  const tagOverlap = commonTags / unionTags;
  return genreOverlap * 0.5 + tagOverlap * 0.5;
}

export function applyClientMmr(
  candidates: RecommendedAnime[],
  limit = 16,
  lambda = 0.85,
): RecommendedAnime[] {
  if (candidates.length <= limit) {
    return [...candidates].sort((a, b) => b.similarityScore - a.similarityScore);
  }
  const remaining = [...candidates].sort((a, b) => b.similarityScore - a.similarityScore);
  const selected: RecommendedAnime[] = [];

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let maxSim = 0;
      for (let j = 0; j < selected.length; j++) {
        const sim = calculateDocumentSimilarity(cand, selected[j]);
        if (sim > maxSim) maxSim = sim;
      }

      const mmr = selected.length === 0
        ? cand.similarityScore
        : lambda * cand.similarityScore - (1 - lambda) * maxSim;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  selected.sort((a, b) => b.similarityScore - a.similarityScore);
  return selected.map(({ vector: _vec, ...rest }) => rest);
}
