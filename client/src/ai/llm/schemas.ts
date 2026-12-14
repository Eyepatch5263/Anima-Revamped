import { z } from "zod";
import { SEMANTIC_DIMENSIONS, type DimensionWeights, type QueryComplexity } from "@/types/recommendation";

export const dimensionWeightsSchema = z.object({
  default: z.number().min(0).max(1),
  core_concepts: z.number().min(0).max(1),
  conflict_types: z.number().min(0).max(1),
  philosophical_elements: z.number().min(0).max(1),
  character_archetypes: z.number().min(0).max(1),
  strategic_elements: z.number().min(0).max(1),
  world_elements: z.number().min(0).max(1),
  power_systems: z.number().min(0).max(1),
});

export const structuredSearchSpecSchema = z.object({
  complexity: z.enum(["simple", "high"]),
  semantic_query: z.string().min(1),
  dimension_queries: z
    .record(z.string(), z.string())
    .optional()
    .default({}),
  dimensions: dimensionWeightsSchema,
  requirements: z
    .object({
      genres: z.array(z.string()).optional(),
      demographics: z.array(z.string()).optional(),
      strategic_combat: z.boolean().optional(),
      power_progression: z.boolean().optional(),
      moral_complexity: z.boolean().optional(),
      min_year: z.number().optional(),
      min_score: z.number().optional(),
    })
    .default({}),
  exclusions: z.array(z.string()).default([]),
});

export function normalizeDimensionWeights(raw: Partial<DimensionWeights>): DimensionWeights {
  const weights: DimensionWeights = {
    default: Math.max(0, raw.default ?? 0.15),
    core_concepts: Math.max(0, raw.core_concepts ?? 0.15),
    conflict_types: Math.max(0, raw.conflict_types ?? 0.14),
    philosophical_elements: Math.max(0, raw.philosophical_elements ?? 0.14),
    character_archetypes: Math.max(0, raw.character_archetypes ?? 0.14),
    strategic_elements: Math.max(0, raw.strategic_elements ?? 0.14),
    world_elements: Math.max(0, raw.world_elements ?? 0.14),
    power_systems: Math.max(0, raw.power_systems ?? 0.14),
  };

  const sum = Object.values(weights).reduce((acc, v) => acc + v, 0);
  if (sum <= 0) {
    weights.default = 1;
    return weights;
  }
  for (const key of SEMANTIC_DIMENSIONS) {
    weights[key] = Number((weights[key] / sum).toFixed(4));
  }
  return weights;
}

const COMPLEX_INDICATORS = new Set([
  "where", "who", "with", "about", "protagonist", "main", "female", "male",
  "character", "carrying", "carried", "has", "have", "had", "finds", "secretly",
  "stumbles", "lives", "works", "fights", "defeats", "seeks", "tries", "trying",
  "wants", "wanting", "looks", "looking", "tells", "story", "plot", "legend",
  "myth", "god", "shinigami", "book", "notebook", "notebooks", "death", "complex",
  "world", "planet", "gradually", "becomes", "morally", "strategic", "superpowers",
]);

const SEARCH_STOP_WORDS = new Set([
  "anime", "show", "shows", "series", "movie", "movies", "tv", "recommendation",
  "recommendations", "type", "like", "a", "an", "the", "of", "in", "on", "at",
  "to", "for", "and", "or", "recommend", "me", "some", "good", "best", "great",
  "watch", "watching", "suggestion", "suggestions", "list",
]);

const SIMPLE_KEYWORDS = new Set([
  "action", "adventure", "comedy", "drama", "fantasy", "horror", "mystery",
  "psychological", "romance", "sci", "fi", "scifi", "slice", "life", "supernatural",
  "thriller", "philosophical", "emotional", "romantic", "sad", "happy", "dark",
  "mecha", "shounen", "shoujo", "seinen", "josei", "school", "magic", "military",
  "music", "sports", "historical", "isekai", "cyberpunk", "steampunk", "postapocalyptic",
  "space", "superpower", "vampire", "demons", "angels", "gods", "noir", "cozy", "rainy",
]);

export function isSimpleQuery(query: string): boolean {
  const clean = query.toLowerCase().trim().replace(/[^a-z0-9\s]/g, " ");
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;

  if (words.some((w) => COMPLEX_INDICATORS.has(w))) {
    return false;
  }

  const contentWords = words.filter((w) => !SEARCH_STOP_WORDS.has(w));
  if (contentWords.length <= 3) return true;
  return contentWords.every((w) => SIMPLE_KEYWORDS.has(w));
}

export function classifyQueryComplexity(query: string): QueryComplexity {
  return isSimpleQuery(query) ? "simple" : "high";
}
