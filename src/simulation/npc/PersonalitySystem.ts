import { SeededRNG } from '@/core';
import {
  OCCUPATION_DEFINITIONS,
  OccupationId,
} from '@/data/definitions/occupations';
import { LifeStage, RaceId } from '@/data/definitions/races';
import {
  OCCUPATION_CATEGORY_GIFTS,
  OCCUPATION_SPECIFIC_LOVED_GIFT,
  RACE_DISLIKED_GIFTS,
  RACE_LOVED_GIFTS,
  UNIVERSAL_DISLIKED_POOL,
} from '@/data/definitions/gifts';
import {
  EMOTION_KEYS,
  EmotionKey,
  GoalKind,
  NpcEmotionState,
  NpcPersonalGoal,
  NpcPersonality,
  NpcTastes,
} from '@/data/schemas/npcPhase3Schema';

function clamp0100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

const RACE_PERSONALITY_BIAS: Record<
  RaceId,
  Partial<Record<'ambition' | 'empathy' | 'courage' | 'sociability' | 'discipline' | 'greed' | 'curiosity', number>>
> = {
  Human: { ambition: 8, sociability: 6, curiosity: 5 },
  Elf: { curiosity: 10, discipline: 8, empathy: 6, greed: -8 },
  Dwarf: { discipline: 12, courage: 8, greed: 6, sociability: -2 },
  Beastfolk: { courage: 8, curiosity: 10, sociability: 6, discipline: -4 },
  Orc: { courage: 14, ambition: 8, discipline: 5, sociability: -5 },
  AncientBloodline: { curiosity: 14, ambition: 10, discipline: 8, sociability: -6 },
};

const OCCUPATION_PERSONALITY_BIAS: Partial<
  Record<
    OccupationId,
    Partial<Record<'ambition' | 'empathy' | 'courage' | 'sociability' | 'discipline' | 'greed' | 'curiosity', number>>
  >
> = {
  Farmer: { discipline: 10, empathy: 8, greed: -6 },
  Blacksmith: { discipline: 12, courage: 8, ambition: 5 },
  Baker: { empathy: 12, sociability: 10, discipline: 8 },
  Innkeeper: { sociability: 16, empathy: 12, curiosity: 6 },
  Bartender: { sociability: 14, curiosity: 10, greed: 4 },
  TowerMage: { curiosity: 18, discipline: 12, ambition: 10, sociability: -8 },
  Alchemist: { curiosity: 16, discipline: 10 },
  Healer: { empathy: 18, discipline: 10, greed: -12 },
  CaravanMerchant: { greed: 14, sociability: 12, ambition: 10, courage: 6 },
  Grocer: { sociability: 10, greed: 8, discipline: 6 },
  Banker: { greed: 16, discipline: 14, ambition: 10, empathy: -8 },
  TownGuard: { courage: 14, discipline: 14, empathy: 4 },
  Knight: { courage: 18, discipline: 16, ambition: 8 },
  FreelanceAdventurer: { courage: 16, curiosity: 14, ambition: 10, discipline: -6 },
  Scout: { courage: 12, curiosity: 14, sociability: -6 },
  Royalty: { ambition: 18, discipline: 10, greed: 6 },
  NobleLord: { ambition: 16, greed: 12, sociability: 6, empathy: -6 },
  VillageElder: { empathy: 14, discipline: 10, curiosity: 8, greed: -10 },
  TaxCollector: { greed: 14, discipline: 12, empathy: -12 },
  TravelingBard: { sociability: 18, curiosity: 14, empathy: 8, discipline: -8 },
  Bandit: { greed: 18, courage: 10, empathy: -16, discipline: -10 },
  BlackMarketBroker: { greed: 20, curiosity: 10, ambition: 12, empathy: -14 },
  Scholar: { curiosity: 18, discipline: 12, greed: -6 },
  Cartographer: { curiosity: 16, courage: 8, discipline: 8 },
};

function deriveTraitTags(
  p: Omit<NpcPersonality, 'traitTags'>,
  occupationId: OccupationId
): string[] {
  const tags: string[] = [];
  if (p.empathy >= 70) tags.push('Warmhearted');
  else if (p.empathy <= 30) tags.push('Guarded');

  if (p.ambition >= 72) tags.push('Driven');
  if (p.courage >= 72) tags.push('Bold');
  else if (p.courage <= 28) tags.push('Cautious');

  if (p.sociability >= 72) tags.push('Gregarious');
  else if (p.sociability <= 28) tags.push('Solitary');

  if (p.discipline >= 72) tags.push('Steadfast');
  else if (p.discipline <= 28) tags.push('Free-Spirited');

  if (p.greed >= 70) tags.push('Shrewd');
  else if (p.greed <= 28) tags.push('Generous');

  if (p.curiosity >= 72) tags.push('Inquisitive');

  if (tags.length === 0) {
    const occCat = OCCUPATION_DEFINITIONS[occupationId].category;
    if (occCat === 'craft_processing') tags.push('Artisan-Minded');
    else if (occCat === 'magic_scholarship') tags.push('Contemplative');
    else if (occCat === 'adventure_military') tags.push('Vigilant');
    else tags.push('Grounded');
  }
  return tags.slice(0, 4);
}

/**
 * Generates a deterministic 7-dimension Personality profile + Trait Tags
 * grounded in Race, Occupation, and LifeStage using SeededRNG.
 */
export function generateNpcPersonality(
  raceId: RaceId,
  occupationId: OccupationId,
  lifeStage: LifeStage,
  rng: SeededRNG
): NpcPersonality {
  const raceBias = RACE_PERSONALITY_BIAS[raceId];
  const occBias = OCCUPATION_PERSONALITY_BIAS[occupationId] ?? {};
  const isYoung = lifeStage === 'Infant' || lifeStage === 'Child' || lifeStage === 'Youth';
  const isElder = lifeStage === 'Elder';

  const roll = (key: keyof typeof raceBias, extra = 0): number => {
    // Soft bell curve around 50 via average of two uniform draws
    const base = (rng.nextFloat() + rng.nextFloat()) * 42 + 8;
    const rb = raceBias[key] ?? 0;
    const ob = occBias[key] ?? 0;
    return clamp0100(base + rb + ob + extra);
  };

  const dims = {
    ambition: roll('ambition', isYoung ? 4 : isElder ? -6 : 0),
    empathy: roll('empathy', isElder ? 6 : 0),
    courage: roll('courage', isYoung ? 4 : 0),
    sociability: roll('sociability', isYoung ? 5 : 0),
    discipline: roll('discipline', isElder ? 8 : isYoung ? -6 : 0),
    greed: roll('greed', isYoung ? -6 : 0),
    curiosity: roll('curiosity', isYoung ? 10 : 0),
  };

  return {
    ...dims,
    traitTags: deriveTraitTags(dims, occupationId),
  };
}

function dedupeList(items: readonly string[], exclude: Set<string>, limit: number): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (!exclude.has(item) && !out.includes(item)) {
      out.push(item);
      if (out.length >= limit) break;
    }
  }
  return out;
}

function shuffleWithRng<T>(items: readonly T[], rng: SeededRNG): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = copy[i];
    copy[i] = copy[j]!;
    copy[j] = tmp!;
  }
  return copy;
}

/**
 * Generates coherent Gift Preferences (loved / liked / disliked) aligned with Occupation, Race, and Personality.
 */
export function generateNpcTastes(
  raceId: RaceId,
  occupationId: OccupationId,
  personality: NpcPersonality,
  rng: SeededRNG
): NpcTastes {
  const occDef = OCCUPATION_DEFINITIONS[occupationId];
  const catGifts = OCCUPATION_CATEGORY_GIFTS[occDef.category];
  const specific = OCCUPATION_SPECIFIC_LOVED_GIFT[occupationId];
  const raceLoved = RACE_LOVED_GIFTS[raceId];

  const lovedCandidates: string[] = [];
  if (specific !== undefined) lovedCandidates.push(specific);
  lovedCandidates.push(rng.pick(raceLoved));
  lovedCandidates.push(...shuffleWithRng(catGifts.loved, rng));
  if (personality.curiosity >= 70) lovedCandidates.push('Illuminated Lore Scroll');
  if (personality.greed >= 70) lovedCandidates.push('Faceted Flame Garnet');
  if (personality.empathy >= 70) lovedCandidates.push('Wildflower Honey');

  const lovedItems = dedupeList(lovedCandidates, new Set(), 3);
  const used = new Set(lovedItems);

  const likedCandidates: string[] = [
    ...shuffleWithRng(catGifts.liked, rng),
    ...shuffleWithRng(raceLoved, rng),
    'Warm Honeyed Loaf',
    'Spiced Autumn Cider',
    'Sun-Ripened Orchard Apple',
  ];
  const likedItems = dedupeList(likedCandidates, used, 4);
  for (const l of likedItems) used.add(l);

  const dislikedCandidates: string[] = [
    ...RACE_DISLIKED_GIFTS[raceId],
    ...shuffleWithRng(UNIVERSAL_DISLIKED_POOL, rng),
  ];
  const dislikedItems = dedupeList(dislikedCandidates, used, 3);

  return { lovedItems, likedItems, dislikedItems };
}

export function resolveDominantEmotion(
  emotions: Omit<NpcEmotionState, 'dominant'>
): EmotionKey {
  let bestKey: EmotionKey = 'contentment';
  let bestVal = -1;
  for (const key of EMOTION_KEYS) {
    const val = emotions[key];
    if (val > bestVal) {
      bestVal = val;
      bestKey = key;
    }
  }
  return bestKey;
}

export function createInitialEmotionState(
  personality: NpcPersonality,
  rng: SeededRNG
): NpcEmotionState {
  const base = {
    joy: clamp0100(40 + personality.sociability * 0.25 + rng.nextInt(-8, 12)),
    contentment: clamp0100(52 + personality.discipline * 0.18 + rng.nextInt(-6, 12)),
    stress: clamp0100(14 + personality.ambition * 0.18 - personality.empathy * 0.08 + rng.nextInt(0, 10)),
    anger: clamp0100(8 + (100 - personality.empathy) * 0.14 + rng.nextInt(0, 8)),
    sadness: clamp0100(10 + rng.nextInt(0, 10)),
    fear: clamp0100(8 + (100 - personality.courage) * 0.16 + rng.nextInt(0, 8)),
  };
  return {
    ...base,
    dominant: resolveDominantEmotion(base),
  };
}

export function applyEmotionDelta(
  emotions: NpcEmotionState,
  deltas: Partial<Record<EmotionKey, number>>
): void {
  for (const key of EMOTION_KEYS) {
    const delta = deltas[key];
    if (delta !== undefined && delta !== 0) {
      emotions[key] = clamp0100(emotions[key] + delta);
    }
  }
  emotions.dominant = resolveDominantEmotion(emotions);
}

/**
 * Generates 2 coherent Personal Goals shaped by Occupation, Personality, and LifeStage.
 */
export function generateNpcPersonalGoals(
  occupationId: OccupationId,
  personality: NpcPersonality,
  lifeStage: LifeStage,
  settlementName: string,
  rng: SeededRNG
): NpcPersonalGoal[] {
  const occDef = OCCUPATION_DEFINITIONS[occupationId];
  const candidates: Array<{ readonly kind: GoalKind; readonly title: string; readonly priority: number }> = [];

  if (lifeStage === 'Infant' || lifeStage === 'Child') {
    candidates.push(
      { kind: 'build_friendship', title: `Make close friends around ${settlementName}`, priority: 78 },
      { kind: 'seek_knowledge', title: 'Learn stories and trades from the elders', priority: 64 }
    );
  } else {
    if (occDef.category === 'craft_processing') {
      candidates.push({
        kind: 'master_craft',
        title: `Forge a renowned masterpiece as ${occDef.displayName}`,
        priority: clamp0100(55 + personality.discipline * 0.3 + personality.ambition * 0.15),
      });
    } else if (occDef.category === 'magic_scholarship') {
      candidates.push({
        kind: 'seek_knowledge',
        title: `Uncover rare arcane insights in ${settlementName}`,
        priority: clamp0100(58 + personality.curiosity * 0.35),
      });
    } else if (occDef.category === 'adventure_military') {
      candidates.push({
        kind: 'protect_town',
        title: `Keep ${settlementName} and its roads safe`,
        priority: clamp0100(56 + personality.courage * 0.35),
      });
    } else if (occDef.category === 'service_commerce') {
      candidates.push({
        kind: 'grow_wealth',
        title: `Expand trade ledger and savings in ${settlementName}`,
        priority: clamp0100(52 + personality.greed * 0.35 + personality.ambition * 0.15),
      });
    } else if (occDef.category === 'governance_fringe') {
      candidates.push({
        kind: 'rise_in_rank',
        title: `Increase influence across ${settlementName} affairs`,
        priority: clamp0100(54 + personality.ambition * 0.38),
      });
    } else {
      candidates.push({
        kind: 'keep_hearth',
        title: `Bring in a bountiful seasonal yield for ${settlementName}`,
        priority: clamp0100(55 + personality.discipline * 0.3),
      });
    }

    // Secondary personal goal driven by strongest personality dimension
    if (personality.sociability >= 65 || personality.empathy >= 68) {
      candidates.push({
        kind: 'build_friendship',
        title: 'Deepen bonds at the hearth and plaza',
        priority: clamp0100(48 + personality.sociability * 0.35),
      });
    } else if (personality.curiosity >= 65) {
      candidates.push({
        kind: 'explore_wilds',
        title: 'Hear tales from distant regions and ancient ruins',
        priority: clamp0100(46 + personality.curiosity * 0.35),
      });
    } else if (personality.greed >= 65) {
      candidates.push({
        kind: 'grow_wealth',
        title: 'Amass a nest egg of gold and rare gems',
        priority: clamp0100(46 + personality.greed * 0.35),
      });
    } else if (lifeStage === 'Youth' || lifeStage === 'Adult') {
      candidates.push({
        kind: 'find_romance',
        title: 'Find a kindred spirit to share a hearth with',
        priority: clamp0100(42 + personality.empathy * 0.3),
      });
    } else {
      candidates.push({
        kind: 'keep_hearth',
        title: `Pass down wisdom to the next generation of ${settlementName}`,
        priority: 62,
      });
    }
  }

  return candidates.slice(0, 2).map((c, idx) => ({
    id: `goal:${idx + 1}:${c.kind}`,
    kind: c.kind,
    title: c.title,
    progress01: Number((0.15 + rng.nextFloat() * 0.45).toFixed(2)),
    priority: c.priority,
  }));
}

export type GiftReactionTier = 'loved' | 'liked' | 'neutral' | 'disliked';

export function evaluateGiftPreference(
  tastes: NpcTastes,
  itemName: string
): GiftReactionTier {
  if (tastes.lovedItems.includes(itemName)) return 'loved';
  if (tastes.likedItems.includes(itemName)) return 'liked';
  if (tastes.dislikedItems.includes(itemName)) return 'disliked';
  return 'neutral';
}
