import { SeededRNG } from '@/core';
import {
  NpcActivity,
  OCCUPATION_DEFINITIONS,
  ScheduleSlot,
  ScheduleTargetZone,
} from '@/data/definitions/occupations';
import {
  NpcEmotionState,
  NpcPersonalGoal,
  NpcPersonality,
  UTILITY_ACTION_IDS,
  UtilityActionId,
} from '@/data/schemas/npcPhase3Schema';
import { NpcNeeds } from '@/simulation/population/types';

export interface UtilityEvaluationInput {
  readonly occupationId: keyof typeof OCCUPATION_DEFINITIONS;
  readonly isChildOrInfant: boolean;
  readonly needs: NpcNeeds;
  readonly personality: NpcPersonality;
  readonly emotions: NpcEmotionState;
  readonly goals: readonly NpcPersonalGoal[];
  readonly scheduleSlot: ScheduleSlot;
  readonly minuteOfDay: number;
  readonly currentAction: UtilityActionId | null;
  readonly currentActionStartedMinute: number;
  readonly rng?: SeededRNG;
}

export interface UtilityDecisionResult {
  readonly action: UtilityActionId;
  readonly activity: NpcActivity;
  readonly targetZone: ScheduleTargetZone;
  readonly score: number;
  readonly reason: string;
  readonly scores: Readonly<Record<UtilityActionId, number>>;
  readonly retainedByHysteresis: boolean;
}

const HYSTERESIS_BONUS = 0.14;
const MIN_LOCK_WINDOW_MINUTES = 20;
const URGENT_OVERRIDE_THRESHOLD = 0.92;

function norm01(val: number): number {
  return Math.max(0, Math.min(1, val / 100));
}

function mapActionToActivityAndZone(
  action: UtilityActionId,
  slot: ScheduleSlot
): { readonly activity: NpcActivity; readonly targetZone: ScheduleTargetZone; readonly reason: string } {
  switch (action) {
    case 'sleep_night':
      return { activity: 'sleeping', targetZone: 'home', reason: 'Night rest & energy restoration' };
    case 'eat_meal':
      return {
        activity: 'dining',
        targetZone: slot.targetZone === 'inn' ? 'inn' : 'home',
        reason: 'Hunger urge prioritized for a hot meal',
      };
    case 'rest_recover':
      return {
        activity: 'resting',
        targetZone: 'home',
        reason: 'Low energy or high stress calls for quiet recovery',
      };
    case 'work_duty':
      return {
        activity: slot.activity === 'patrolling' ? 'patrolling' : 'working',
        targetZone: slot.targetZone === 'outskirts' ? 'outskirts' : 'workplace',
        reason: `Duty & discipline focused on ${slot.label}`,
      };
    case 'patrol_guard':
      return {
        activity: 'patrolling',
        targetZone: 'outskirts',
        reason: 'Courage & vigilance guiding town patrol',
      };
    case 'travel_route':
      return {
        activity: 'traveling_route',
        targetZone: 'road_travel',
        reason: 'Inter-settlement route duty active',
      };
    case 'socialize':
      return {
        activity: 'socializing',
        targetZone: slot.targetZone === 'inn' ? 'inn' : 'plaza',
        reason: 'Sociability & fellowship drawing to the square/inn',
      };
    case 'errand_market':
      return {
        activity: 'market_errand',
        targetZone: 'market',
        reason: 'Browsing stalls for supplies and trade deals',
      };
    case 'pursue_goal':
      return {
        activity: slot.targetZone === 'guild' ? 'working' : 'socializing',
        targetZone:
          slot.targetZone === 'guild'
            ? 'guild'
            : slot.targetZone === 'workplace'
              ? 'workplace'
              : 'plaza',
        reason: 'Personal ambition & goal pursuit',
      };
  }
}

/**
 * Utility-Based AI Decision Engine.
 * Evaluates 9 candidate actions from Needs + 7D Personality + Daily Schedule + Occupation Duty
 * + 6-Emotion Mood + Personal Goals, stabilized with Hysteresis to prevent indecisive thrashing.
 */
export function evaluateUtilityDecision(input: UtilityEvaluationInput): UtilityDecisionResult {
  const {
    occupationId,
    isChildOrInfant,
    needs,
    personality,
    emotions,
    goals,
    scheduleSlot,
    minuteOfDay,
    currentAction,
    currentActionStartedMinute,
    rng,
  } = input;

  const occDef = OCCUPATION_DEFINITIONS[occupationId];
  const energyDeficit = 1 - norm01(needs.energy);
  const hungerDeficit = 1 - norm01(needs.hunger);
  const socialDeficit = 1 - norm01(needs.social);

  const discipline = norm01(personality.discipline);
  const ambition = norm01(personality.ambition);
  const sociability = norm01(personality.sociability);
  const courage = norm01(personality.courage);
  const curiosity = norm01(personality.curiosity);
  const greed = norm01(personality.greed);

  const stress = norm01(emotions.stress);
  const fear = norm01(emotions.fear);
  const joy = norm01(emotions.joy);
  const sadness = norm01(emotions.sadness);

  const topGoalPriority = goals.length > 0 ? norm01(goals[0]?.priority ?? 50) : 0.4;
  const isScheduledSleep = scheduleSlot.activity === 'sleeping';
  const isScheduledWork = scheduleSlot.activity === 'working';
  const isScheduledPatrol = scheduleSlot.activity === 'patrolling';
  const isScheduledTravel = scheduleSlot.targetZone === 'road_travel';
  const isScheduledDine = scheduleSlot.activity === 'dining';
  const isScheduledSocial = scheduleSlot.activity === 'socializing';
  const isScheduledMarket = scheduleSlot.activity === 'market_errand';

  const scores: Record<UtilityActionId, number> = {
    sleep_night:
      (isScheduledSleep ? 0.88 : 0.05) +
      (needs.energy < 15 ? 0.92 + energyDeficit * 0.1 : energyDeficit * 0.25) +
      (minuteOfDay >= 23 * 60 && !occDef.supportsNightShift ? 0.22 : 0),

    eat_meal:
      (isScheduledDine ? 0.62 : 0.08) +
      (needs.hunger < 22 ? 0.9 + hungerDeficit * 0.12 : hungerDeficit * 0.58) +
      stress * 0.05,

    rest_recover:
      (scheduleSlot.activity === 'resting' ? 0.56 : 0.1) +
      energyDeficit * 0.55 +
      stress * 0.28 +
      sadness * 0.12 +
      fear * 0.16,

    work_duty: isChildOrInfant
      ? 0.05
      : (isScheduledWork ? 0.58 : 0.12) +
        discipline * 0.22 +
        ambition * 0.12 +
        (1 - stress) * 0.06 -
        energyDeficit * 0.24 -
        hungerDeficit * 0.16,

    patrol_guard:
      !isChildOrInfant &&
      (occDef.category === 'adventure_military' || isScheduledPatrol)
        ? (isScheduledPatrol ? 0.64 : 0.18) +
          courage * 0.2 +
          discipline * 0.14 -
          fear * 0.25 -
          energyDeficit * 0.22
        : 0.02,

    travel_route:
      !isChildOrInfant && occDef.isInterSettlementTraveler
        ? (isScheduledTravel ? 0.76 : 0.1) +
          ambition * 0.1 +
          curiosity * 0.08 -
          energyDeficit * 0.18
        : 0.01,

    socialize:
      (isScheduledSocial ? 0.56 : 0.14) +
      socialDeficit * 0.36 +
      sociability * 0.24 +
      joy * 0.1 -
      stress * 0.14 -
      fear * 0.15,

    errand_market:
      (isScheduledMarket ? 0.55 : 0.12) +
      greed * 0.16 +
      curiosity * 0.12 +
      hungerDeficit * 0.12 -
      (isScheduledSleep ? 0.5 : 0),

    pursue_goal:
      (isScheduledSleep ? 0.04 : 0.18) +
      topGoalPriority * 0.24 +
      ambition * 0.18 +
      curiosity * 0.14 -
      energyDeficit * 0.22 -
      hungerDeficit * 0.18,
  };

  // Small deterministic tie-breaker jitter (<= 0.02) if RNG provided
  if (rng !== undefined) {
    for (const key of UTILITY_ACTION_IDS) {
      scores[key] = Number(Math.max(0, scores[key] + rng.nextFloat() * 0.02).toFixed(4));
    }
  } else {
    for (const key of UTILITY_ACTION_IDS) {
      scores[key] = Number(Math.max(0, scores[key]).toFixed(4));
    }
  }

  // Find pure best candidate before hysteresis
  let rawBest: UtilityActionId = 'work_duty';
  let rawBestScore = -1;
  for (const key of UTILITY_ACTION_IDS) {
    if (scores[key] > rawBestScore) {
      rawBestScore = scores[key];
      rawBest = key;
    }
  }

  // Apply Hysteresis to prevent rapid thrashing between near-tied actions
  let chosen: UtilityActionId = rawBest;
  let retainedByHysteresis = false;
  if (currentAction !== null && currentAction !== rawBest) {
    const minutesOnCurrent = Math.max(0, minuteOfDay - currentActionStartedMinute);
    const currentScore = scores[currentAction];
    const isUrgentOverride = rawBestScore >= URGENT_OVERRIDE_THRESHOLD;

    if (
      !isUrgentOverride &&
      (minutesOnCurrent < MIN_LOCK_WINDOW_MINUTES ||
        currentScore + HYSTERESIS_BONUS >= rawBestScore)
    ) {
      chosen = currentAction;
      retainedByHysteresis = true;
    }
  }

  const mapped = mapActionToActivityAndZone(chosen, scheduleSlot);
  return {
    action: chosen,
    activity: mapped.activity,
    targetZone: mapped.targetZone,
    score: scores[chosen],
    reason: mapped.reason,
    scores,
    retainedByHysteresis,
  };
}
