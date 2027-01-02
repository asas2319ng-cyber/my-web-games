import {
  OvernightPassPayload,
  Season,
  SeededRNG,
} from '@/core';
import { OCCUPATION_DEFINITIONS, OccupationId } from '@/data/definitions/occupations';
import { RaceId } from '@/data/definitions/races';
import {
  EmotionKey,
  MemoryCategory,
  NpcEmotionState,
  NpcMemoryEntry,
  NpcPersonality,
  RecentDialogueRecord,
} from '@/data/schemas/npcPhase3Schema';
import { applyEmotionDelta } from '@/simulation/npc/PersonalitySystem';

export const MAX_SHORT_TERM_MEMORIES = 25;
export const MAX_LONG_TERM_MEMORIES = 24;
export const DIALOGUE_ANTI_REPEAT_DAYS = 5;
export const LONG_TERM_PROMOTION_IMPORTANCE = 7;

export interface NpcMemoryBank {
  shortTerm: NpcMemoryEntry[];
  longTerm: NpcMemoryEntry[];
  recentDialogueIds: RecentDialogueRecord[];
  nextMemorySeq: number;
}

export interface RecordMemoryInput {
  readonly day: number;
  readonly season: Season;
  readonly year: number;
  readonly totalDayStamp: number;
  readonly category: MemoryCategory;
  readonly summary: string;
  readonly subjectId: string;
  readonly importance: number; // 1..10 (>= 7 promotes overnight to long-term)
  readonly emotionalValence: number; // -100..100
  readonly emotionTag: EmotionKey;
  readonly decayDays?: number;
}

export interface OvernightMemoryReport {
  readonly promotedCount: number;
  readonly decayedCount: number;
  readonly prunedDialoguesCount: number;
}

const FORMATIVE_MEMORIES_BY_CATEGORY: Record<string, readonly string[]> = {
  agriculture_resource: [
    'Brought in the finest autumn harvest after a week of gentle rains in {town}.',
    'Learned to read the soil and morning mist across {region} from family elders.',
  ],
  craft_processing: [
    'Finished my first true masterwork piece at the {town} workshop.',
    'Kept the hearth-fires burning through the long frost of {region}.',
  ],
  magic_scholarship: [
    'Felt the ley-lines hum clearly for the first time near {town}.',
    'Copied an ancient star-chart of {region} by candlelight without a single smudge.',
  ],
  service_commerce: [
    'Struck a fair bargain that kept {town} stocked through a lean winter.',
    'Hosted travelers from across {region} with warm lantern light and full cups.',
  ],
  adventure_military: [
    'Stood watch along the {region} boundary road until dawn broke calm and clear.',
    'Escorted a delayed trade wagon safely back to the gates of {town}.',
  ],
  governance_fringe: [
    'Navigated delicate local politics in {town} without spilling a drop of ink.',
    'Heard whispered truths from every corner of {region} before sunset.',
  ],
};

/**
 * Seeds a lightweight initial Two-Tier Memory Bank with 1 formative long-term memory
 * so every resident feels rooted in their settlement and region from Day 1.
 */
export function createInitialNpcMemoryBank(params: {
  readonly npcId: string;
  readonly raceId: RaceId;
  readonly occupationId: OccupationId;
  readonly settlementName: string;
  readonly regionName: string;
  readonly rng: SeededRNG;
}): NpcMemoryBank {
  const { npcId, occupationId, settlementName, regionName, rng } = params;
  const occCat = OCCUPATION_DEFINITIONS[occupationId].category;
  const templates =
    FORMATIVE_MEMORIES_BY_CATEGORY[occCat] ?? FORMATIVE_MEMORIES_BY_CATEGORY.agriculture_resource!;
  const chosen = rng
    .pick(templates)
    .replace('{town}', settlementName)
    .replace('{region}', regionName);

  const formative: NpcMemoryEntry = {
    id: `${npcId}:mem:0`,
    tier: 'long_term',
    day: 1,
    season: 'Spring',
    year: 1,
    totalDayStamp: 0,
    category: 'work_milestone',
    summary: chosen,
    subjectId: settlementName,
    importance: 8,
    emotionalValence: 42,
    emotionTag: 'contentment',
    decayDaysRemaining: 0,
  };

  return {
    shortTerm: [],
    longTerm: [formative],
    recentDialogueIds: [],
    nextMemorySeq: 1,
  };
}

/**
 * Records a new Short-Term Memory (buffer capped at 25 entries) and applies
 * immediate emotional feedback to the NPC's mood state.
 */
export function recordNpcMemory(
  bank: NpcMemoryBank,
  npcId: string,
  input: RecordMemoryInput,
  emotions?: NpcEmotionState
): NpcMemoryEntry {
  const importance = Math.max(1, Math.min(10, Math.round(input.importance)));
  const decayDays =
    input.decayDays ??
    (importance >= 8 ? 5 : importance >= 5 ? 3 : 2);

  const entry: NpcMemoryEntry = {
    id: `${npcId}:mem:${bank.nextMemorySeq}`,
    tier: 'short_term',
    day: input.day,
    season: input.season,
    year: input.year,
    totalDayStamp: input.totalDayStamp,
    category: input.category,
    summary: input.summary.slice(0, 240),
    subjectId: input.subjectId,
    importance,
    emotionalValence: Math.max(-100, Math.min(100, Math.round(input.emotionalValence))),
    emotionTag: input.emotionTag,
    decayDaysRemaining: decayDays,
  };
  bank.nextMemorySeq += 1;

  // Insert newest first; trim least important oldest entries if over cap
  bank.shortTerm.unshift(entry);
  if (bank.shortTerm.length > MAX_SHORT_TERM_MEMORIES) {
    // Drop lowest-importance entry from the older tail so high-importance events are never lost before overnight consolidation
    let dropIndex = bank.shortTerm.length - 1;
    let lowestImportance = 99;
    for (let i = bank.shortTerm.length - 1; i >= Math.floor(MAX_SHORT_TERM_MEMORIES * 0.5); i -= 1) {
      const candidate = bank.shortTerm[i];
      if (candidate !== undefined && candidate.importance < lowestImportance) {
        lowestImportance = candidate.importance;
        dropIndex = i;
      }
    }
    bank.shortTerm.splice(dropIndex, 1);
  }

  if (emotions !== undefined) {
    const magnitude = Math.max(4, Math.round(Math.abs(entry.emotionalValence) * 0.25));
    if (entry.emotionalValence >= 0) {
      applyEmotionDelta(emotions, {
        [entry.emotionTag]: magnitude,
        contentment: Math.round(magnitude * 0.4),
        stress: -Math.round(magnitude * 0.35),
      });
    } else {
      applyEmotionDelta(emotions, {
        [entry.emotionTag]: magnitude,
        stress: Math.round(magnitude * 0.45),
        joy: -Math.round(magnitude * 0.4),
      });
    }
  }

  return entry;
}

/**
 * Executes Overnight Memory Consolidation during ON_OVERNIGHT_PASS:
 * 1. Promotes salient Short-Term Memories (importance >= 7: loved gifts, aid, betrayal, milestones, calamities) into permanent Long-Term Memory.
 * 2. Decays remaining Short-Term Memories by 1 day and prunes expired trivial entries.
 * 3. Prunes dialogue anti-repeat entries older than 5 in-game days.
 * 4. Gently settles transient emotions toward personality-grounded baseline overnight.
 */
export function consolidateNpcMemoriesOvernight(
  bank: NpcMemoryBank,
  emotions: NpcEmotionState,
  personality: NpcPersonality,
  transition: OvernightPassPayload
): OvernightMemoryReport {
  let promotedCount = 0;
  let decayedCount = 0;

  const existingLongIds = new Set(bank.longTerm.map((m) => m.id));
  const survivingShort: NpcMemoryEntry[] = [];

  for (const mem of bank.shortTerm) {
    const shouldPromote =
      mem.importance >= LONG_TERM_PROMOTION_IMPORTANCE ||
      mem.category === 'betrayal' ||
      mem.category === 'combat_aid' ||
      mem.category === 'calamity';

    if (shouldPromote && !existingLongIds.has(mem.id)) {
      bank.longTerm.unshift({
        ...mem,
        tier: 'long_term',
        decayDaysRemaining: 0,
      });
      existingLongIds.add(mem.id);
      promotedCount += 1;
    }

    const nextDecay = mem.decayDaysRemaining - 1;
    if (nextDecay > 0) {
      survivingShort.push({
        ...mem,
        decayDaysRemaining: nextDecay,
      });
    } else {
      decayedCount += 1;
    }
  }

  bank.shortTerm = survivingShort;

  // Keep Long-Term Memory bounded to most salient/recent milestones
  if (bank.longTerm.length > MAX_LONG_TERM_MEMORIES) {
    bank.longTerm.sort((a, b) => {
      if (b.importance !== a.importance) return b.importance - a.importance;
      return b.totalDayStamp - a.totalDayStamp;
    });
    bank.longTerm = bank.longTerm.slice(0, MAX_LONG_TERM_MEMORIES);
  }

  // Prune dialogue anti-repeat history older than 5 in-game days
  const beforeDlg = bank.recentDialogueIds.length;
  bank.recentDialogueIds = bank.recentDialogueIds.filter(
    (rec) => transition.totalDaysElapsed - rec.day < DIALOGUE_ANTI_REPEAT_DAYS
  );
  const prunedDialoguesCount = beforeDlg - bank.recentDialogueIds.length;

  // Overnight emotional rest & stabilization
  const calmJoyTarget = 42 + personality.sociability * 0.2;
  const calmContentTarget = 55 + personality.discipline * 0.15;
  applyEmotionDelta(emotions, {
    joy: Math.round((calmJoyTarget - emotions.joy) * 0.25),
    contentment: Math.round((calmContentTarget - emotions.contentment) * 0.25),
    stress: -Math.min(emotions.stress, 14),
    anger: -Math.min(emotions.anger, 16),
    sadness: -Math.min(emotions.sadness, 10),
    fear: -Math.min(emotions.fear, 12),
  });

  return {
    promotedCount,
    decayedCount,
    prunedDialoguesCount,
  };
}

/**
 * Checks whether a dialogue template/key was spoken within the last `windowDays` (default 5 in-game days).
 */
export function wasDialogueSpokenRecently(
  bank: NpcMemoryBank,
  dialogueId: string,
  currentTotalDay: number,
  windowDays = DIALOGUE_ANTI_REPEAT_DAYS
): boolean {
  for (const rec of bank.recentDialogueIds) {
    if (rec.id === dialogueId && currentTotalDay - rec.day < windowDays) {
      return true;
    }
  }
  return false;
}

/**
 * Records a spoken dialogue ID against the current in-game day for 5-day anti-repeat filtering.
 */
export function recordDialogueSpoken(
  bank: NpcMemoryBank,
  dialogueId: string,
  currentTotalDay: number
): void {
  const existingIdx = bank.recentDialogueIds.findIndex((r) => r.id === dialogueId);
  if (existingIdx >= 0) {
    bank.recentDialogueIds[existingIdx] = { id: dialogueId, day: currentTotalDay };
  } else {
    bank.recentDialogueIds.unshift({ id: dialogueId, day: currentTotalDay });
  }
  if (bank.recentDialogueIds.length > 40) {
    bank.recentDialogueIds = bank.recentDialogueIds.slice(0, 40);
  }
}

/**
 * Retrieves the most salient memory involving a subject (e.g. 'player') for Dialogue Memory Callbacks.
 */
export function getMostRelevantMemoryForSubject(
  bank: NpcMemoryBank,
  subjectId: string
): NpcMemoryEntry | null {
  const recentMatch = bank.shortTerm.find((m) => m.subjectId === subjectId);
  if (recentMatch !== undefined) return recentMatch;
  const longMatch = bank.longTerm.find((m) => m.subjectId === subjectId);
  return longMatch ?? null;
}
