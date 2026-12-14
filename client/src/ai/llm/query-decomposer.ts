import type { DimensionWeights, QueryRequirements, SemanticDimension, StructuredSearchSpec } from "@/types/recommendation";
import { classifyQueryComplexity, normalizeDimensionWeights } from "./schemas";

const GENRE_KEYWORDS: Array<[RegExp, string]> = [
  [/\b(action|battle|fight|combat|brawl)\b/i, "Action"],
  [/\b(adventure|journey|odyssey|quest)\b/i, "Adventure"],
  [/\b(comedy|funny|parody|humor)\b/i, "Comedy"],
  [/\b(drama|emotional|tragic|melanchol)\b/i, "Drama"],
  [/\b(fantasy|magic|isekai|sword|demon|dragon)\b/i, "Fantasy"],
  [/\b(mystery|detective|whodunit|investigat)\b/i, "Mystery"],
  [/\b(psycholog|mind\s*game|trauma|mental)\b/i, "Psychological"],
  [/\b(romance|love|relationship|couple)\b/i, "Romance"],
  [/\b(sci-?fi|cyberpunk|space|mecha|futur|ai)\b/i, "Sci-Fi"],
  [/\b(slice of life|cozy|iyashikei|everyday|relaxing|calm)\b/i, "Slice of Life"],
  [/\b(supernatural|ghost|spirit|occult|curse)\b/i, "Supernatural"],
  [/\b(thriller|suspense|survival|death game)\b/i, "Thriller"],
];

export function decomposeQueryRuleBased(rawQuery: string): StructuredSearchSpec {
  const query = rawQuery.trim();
  const complexity = classifyQueryComplexity(query);

  const genres: string[] = [];
  for (const [pattern, genre] of GENRE_KEYWORDS) {
    if (pattern.test(query) && !genres.includes(genre)) genres.push(genre);
  }

  const demographics: string[] = [];
  if (/\bsh[ou]nen\b/i.test(query)) demographics.push("Shounen");
  if (/\bseinen\b/i.test(query)) demographics.push("Seinen");
  if (/\bsh[ou]jo\b/i.test(query)) demographics.push("Shoujo");
  if (/\bjosei\b/i.test(query)) demographics.push("Josei");

  const strategicCombat = /\b(strateg|tactic|outsmart|mind\s*game|clever|smart fight)\b/i.test(query);
  const powerProgression = /\b(overpower|level\s*up|stronger|power\s*progression|grow|weak to strong|training)\b/i.test(query);
  const moralComplexity = /\b(moral|anti-?hero|grey|gray|complex|dark|ethic|villain)\b/i.test(query);
  const hasPowerSystems = /\b(superpower|magic|ability|abilities|nen|chakra|cursed|power system|quirk|stand)\b/i.test(query);
  const hasWorld = /\b(world|cyberpunk|kyoto|space|city|kingdom|dungeon|post-apocalyptic|atmosphere|rainy)\b/i.test(query);

  const rawWeights: Partial<DimensionWeights> = {
    default: complexity === "simple" ? 0.55 : 0.16,
    core_concepts: 0.16,
    conflict_types: genres.includes("Action") || genres.includes("Thriller") ? 0.15 : 0.08,
    philosophical_elements: moralComplexity ? 0.14 : 0.06,
    character_archetypes: powerProgression || moralComplexity ? 0.14 : 0.08,
    strategic_elements: strategicCombat ? 0.16 : 0.05,
    world_elements: hasWorld ? 0.15 : 0.08,
    power_systems: hasPowerSystems || powerProgression ? 0.15 : 0.05,
  };

  const dimensions = normalizeDimensionWeights(rawWeights);
  const requirements: QueryRequirements = {
    ...(genres.length ? { genres } : {}),
    ...(demographics.length ? { demographics } : {}),
    ...(strategicCombat ? { strategic_combat: true } : {}),
    ...(powerProgression ? { power_progression: true } : {}),
    ...(moralComplexity ? { moral_complexity: true } : {}),
  };

  const exclusions: string[] = [];
  const withoutMatch = query.match(/\b(?:without|no|exclude|except)\s+([a-z0-9\s-]{2,24})/i);
  if (withoutMatch?.[1]) {
    exclusions.push(withoutMatch[1].trim());
  }

  const dimensionQueries: Partial<Record<SemanticDimension, string>> = {
    default: query,
  };
  if (complexity === "high") {
    dimensionQueries.core_concepts = query;
    if (strategicCombat) dimensionQueries.strategic_elements = `strategic tactical battles and mind games: ${query}`;
    if (hasPowerSystems || powerProgression) dimensionQueries.power_systems = `superpowers ability progression system: ${query}`;
    if (moralComplexity) dimensionQueries.philosophical_elements = `morally complex characters ethical conflict: ${query}`;
    if (hasWorld) dimensionQueries.world_elements = `immersive world atmosphere setting: ${query}`;
    dimensionQueries.character_archetypes = query;
    dimensionQueries.conflict_types = query;
  }

  return {
    complexity,
    semantic_query: query,
    dimension_queries: dimensionQueries,
    dimensions,
    requirements,
    exclusions,
    source: "rule-based",
  };
}
