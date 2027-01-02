import {
  DAY_START_MINUTE,
  LocationId,
  OvernightPassPayload,
  PASS_OUT_MINUTE,
  SeededRNG,
  SettlementId,
} from '@/core';
import { resolveLifeStage } from '@/data/definitions/races';
import {
  NpcActivity,
  OCCUPATION_DEFINITIONS,
  ScheduleSlot,
  ScheduleTargetZone,
  getScheduleSlotsForNpc,
} from '@/data/definitions/occupations';
import {
  LocationKind,
  MacroWorld,
  SettlementLocation,
  SettlementNode,
  TileCoord,
} from '@/world/types';
import {
  consolidateNpcMemoriesOvernight,
  recordNpcMemory,
} from '@/simulation/npc/MemorySystem';
import {
  NpcRosterDescriptor,
  OvernightPopulationReport,
  PopulationWorldState,
} from '@/simulation/population/types';

export interface ResolvedScheduleDestination {
  readonly slot: ScheduleSlot;
  readonly settlementId: SettlementId;
  readonly locationId: LocationId;
  readonly targetTile: TileCoord;
}

function clamp0100(val: number): number {
  return Math.max(0, Math.min(100, val));
}

function hashStringToUnit(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0x100000000;
}

export function isNpcChildOrInfant(npc: NpcRosterDescriptor): boolean {
  return npc.lifeStage === 'Infant' || npc.lifeStage === 'Child';
}

/**
 * Evaluates which schedule slot an NPC should follow at a given minuteOfDay (360..1560).
 */
export function evaluateScheduleSlot(
  npc: NpcRosterDescriptor,
  minuteOfDay: number
): ScheduleSlot {
  const clampedMinute = Math.max(DAY_START_MINUTE, Math.min(PASS_OUT_MINUTE - 1, minuteOfDay));
  const slots = getScheduleSlotsForNpc(
    npc.occupationId,
    npc.shift,
    isNpcChildOrInfant(npc)
  );

  for (const slot of slots) {
    if (clampedMinute >= slot.startMinute && clampedMinute < slot.endMinute) {
      return slot;
    }
  }

  const fallback = slots[slots.length - 1];
  if (fallback === undefined) {
    return {
      startMinute: DAY_START_MINUTE,
      endMinute: PASS_OUT_MINUTE,
      activity: 'resting',
      targetZone: 'home',
      label: 'Quiet Rest',
    };
  }
  return fallback;
}

function findSettlementLocation(
  settlement: SettlementNode,
  preferredKinds: readonly LocationKind[],
  explicitId?: LocationId
): SettlementLocation {
  if (explicitId !== undefined) {
    const byId = settlement.locations.find((loc) => loc.id === explicitId);
    if (byId !== undefined) {
      return byId;
    }
  }

  for (const kind of preferredKinds) {
    const match = settlement.locations.find((loc) => loc.kind === kind);
    if (match !== undefined) {
      return match;
    }
  }

  const first = settlement.locations[0];
  if (first === undefined) {
    throw new Error(`Settlement ${settlement.id} has no locations.`);
  }
  return first;
}

function computeTileForLocation(
  location: SettlementLocation,
  offset: TileCoord,
  worldWidth: number,
  worldHeight: number
): TileCoord {
  if (
    location.kind === 'Plaza' ||
    location.kind === 'FarmPlot' ||
    location.kind === 'HarborDock' ||
    location.kind === 'WaystoneShrine'
  ) {
    const cx = location.bounds.x + Math.floor(location.bounds.width * 0.5);
    const cy = location.bounds.y + Math.floor(location.bounds.height * 0.5);
    const maxDx = Math.max(1, Math.floor(location.bounds.width * 0.5) - 1);
    const maxDy = Math.max(1, Math.floor(location.bounds.height * 0.5) - 1);
    const dx = Math.max(-maxDx, Math.min(maxDx, offset.x));
    const dy = Math.max(-maxDy, Math.min(maxDy, offset.y));
    return {
      x: Math.max(2, Math.min(worldWidth - 3, cx + dx)),
      y: Math.max(2, Math.min(worldHeight - 3, cy + dy)),
    };
  }

  // Stand right outside door tile on cobble/road with subtle horizontal spread
  const spreadX = Math.max(-2, Math.min(2, offset.x));
  const spreadY = Math.max(1, Math.min(2, Math.abs(offset.y) || 1));
  return {
    x: Math.max(2, Math.min(worldWidth - 3, location.doorTile.x + spreadX)),
    y: Math.max(2, Math.min(worldHeight - 3, location.doorTile.y + spreadY)),
  };
}

function computeOutskirtsPatrolTile(
  npc: NpcRosterDescriptor,
  settlement: SettlementNode,
  minuteOfDay: number,
  worldWidth: number,
  worldHeight: number
): TileCoord {
  // Shift patrol point gently every 2 in-game hours so guards/hunters/scouts genuinely patrol
  const patrolPhase = Math.floor(minuteOfDay / 120);
  const seedPhase = hashStringToUnit(`${npc.id}:patrol:${patrolPhase}`);
  const angle = seedPhase * Math.PI * 2;
  const patrolRadius = Math.max(6, Math.round(settlement.radius * 0.72));

  const tx = Math.round(settlement.center.x + Math.cos(angle) * patrolRadius);
  const ty = Math.round(settlement.center.y + Math.sin(angle) * patrolRadius);
  return {
    x: Math.max(2, Math.min(worldWidth - 3, tx)),
    y: Math.max(2, Math.min(worldHeight - 3, ty)),
  };
}

/**
 * Resolves the concrete Settlement, Location, and Tile coordinate for an NPC's active schedule slot.
 */
export function resolveScheduleDestination(
  npc: NpcRosterDescriptor,
  minuteOfDay: number,
  world: MacroWorld
): ResolvedScheduleDestination {
  const slot = evaluateScheduleSlot(npc, minuteOfDay);
  const homeSettlement =
    world.settlementById.get(npc.homeSettlementId) ?? world.settlements[0];
  const currentSettlement =
    world.settlementById.get(npc.currentSettlementId) ?? homeSettlement;

  if (currentSettlement === undefined || homeSettlement === undefined) {
    throw new Error(`Unable to resolve settlement for NPC ${npc.id}.`);
  }

  const activeSettlement =
    slot.targetZone === 'home' && !OCCUPATION_DEFINITIONS[npc.occupationId].isInterSettlementTraveler
      ? homeSettlement
      : currentSettlement;

  let location: SettlementLocation;
  let targetTile: TileCoord;

  switch (slot.targetZone) {
    case 'home': {
      location = findSettlementLocation(
        activeSettlement,
        ['House', 'Inn', 'Plaza'],
        activeSettlement.id === npc.homeSettlementId ? npc.homeLocationId : undefined
      );
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'workplace': {
      const occDef = OCCUPATION_DEFINITIONS[npc.occupationId];
      location = findSettlementLocation(
        activeSettlement,
        [occDef.primaryWorkplaceKind, ...occDef.fallbackWorkplaceKinds, 'Plaza'],
        activeSettlement.id === npc.homeSettlementId ? npc.workplaceLocationId : undefined
      );
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'plaza': {
      location = findSettlementLocation(activeSettlement, ['Plaza']);
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'inn': {
      location = findSettlementLocation(activeSettlement, ['Inn', 'Plaza']);
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'market': {
      location = findSettlementLocation(activeSettlement, ['Shop', 'Plaza']);
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'guild': {
      location = findSettlementLocation(activeSettlement, ['GuildHall', 'Inn', 'Plaza']);
      targetTile = computeTileForLocation(
        location,
        npc.stationOffset,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'outskirts': {
      location = findSettlementLocation(activeSettlement, ['Plaza']);
      targetTile = computeOutskirtsPatrolTile(
        npc,
        activeSettlement,
        minuteOfDay,
        world.widthTiles,
        world.heightTiles
      );
      break;
    }
    case 'road_travel': {
      location = findSettlementLocation(activeSettlement, ['Stable', 'Plaza']);
      const route = npc.travelRoute;
      if (route !== null && route.waypoints.length > 0) {
        const wp =
          route.waypoints[Math.min(route.waypointIndex, route.waypoints.length - 1)] ??
          activeSettlement.center;
        targetTile = { x: Math.round(wp.x), y: Math.round(wp.y) };
      } else {
        targetTile = computeTileForLocation(
          location,
          npc.stationOffset,
          world.widthTiles,
          world.heightTiles
        );
      }
      break;
    }
  }

  return {
    slot,
    settlementId: activeSettlement.id,
    locationId: location.id,
    targetTile,
  };
}

/**
 * Updates NPC needs deterministically based on activity and elapsed in-game minutes.
 */
export function applyNeedsForElapsedMinutes(
  npc: NpcRosterDescriptor,
  activity: NpcActivity,
  deltaGameMinutes: number
): void {
  if (!Number.isFinite(deltaGameMinutes) || deltaGameMinutes <= 0) {
    return;
  }

  let dEnergy = -0.04;
  let dHunger = -0.04;
  let dSocial = -0.015;
  let dMood = 0;

  switch (activity) {
    case 'sleeping':
      dEnergy = 0.28;
      dHunger = -0.018;
      dSocial = 0;
      dMood = 0.06;
      break;
    case 'resting':
      dEnergy = 0.16;
      dHunger = -0.025;
      dSocial = 0.02;
      dMood = 0.05;
      break;
    case 'dining':
      dEnergy = 0.06;
      dHunger = 0.65;
      dSocial = 0.1;
      dMood = 0.14;
      break;
    case 'socializing':
      dEnergy = -0.035;
      dHunger = -0.035;
      dSocial = 0.24;
      dMood = 0.12;
      break;
    case 'working':
    case 'patrolling':
      dEnergy = -0.075;
      dHunger = -0.055;
      dSocial = 0.015;
      dMood = -0.01;
      break;
    case 'traveling_route':
      dEnergy = -0.085;
      dHunger = -0.06;
      dSocial = 0.01;
      dMood = 0.01;
      break;
    case 'commuting':
    case 'market_errand':
    case 'waking':
      dEnergy = -0.03;
      dHunger = -0.035;
      dSocial = 0.03;
      dMood = 0.02;
      break;
  }

  npc.needs.energy = clamp0100(npc.needs.energy + dEnergy * deltaGameMinutes);
  npc.needs.hunger = clamp0100(npc.needs.hunger + dHunger * deltaGameMinutes);
  npc.needs.social = clamp0100(npc.needs.social + dSocial * deltaGameMinutes);

  const baselineMoodBonus =
    npc.needs.energy > 50 && npc.needs.hunger > 45 ? 0.02 : -0.03;
  npc.needs.mood = clamp0100(
    npc.needs.mood + (dMood + baselineMoodBonus) * deltaGameMinutes
  );
}

/**
 * Executes the daily Overnight Pass (sleep recovery, 28-day seasonal birthdays & aging,
 * traveler overnight leg progress, and 06:00 morning routine reset) for the entire world.
 */
export function runOvernightPopulationPass(params: {
  readonly population: PopulationWorldState;
  readonly world: MacroWorld;
  readonly transition: OvernightPassPayload;
  readonly rng: SeededRNG;
}): OvernightPopulationReport {
  const { population, world, transition, rng } = params;

  let birthdaysCelebrated = 0;
  let stageTransitions = 0;
  let travelersAdvanced = 0;
  let memoriesPromoted = 0;
  let memoriesDecayed = 0;
  let dialoguesPruned = 0;

  for (const npc of population.allNpcs) {
    // 1. Sleep energy recovery & morning refreshment
    const occDef = OCCUPATION_DEFINITIONS[npc.occupationId];
    const isNightShiftWorker =
      (occDef.supportsNightShift && npc.shift === 'night') ||
      occDef.scheduleArchetype === 'bartender_late' ||
      occDef.scheduleArchetype === 'nocturnal_fringe';

    if (isNightShiftWorker) {
      // Night workers finish late and rest during morning hours
      npc.needs.energy = clamp0100(Math.max(42, npc.needs.energy - 12));
      npc.needs.hunger = clamp0100(Math.max(62, npc.needs.hunger + 10));
    } else {
      const restQuality = 88 + rng.nextInt(0, 12);
      npc.needs.energy = clamp0100(Math.max(restQuality, npc.needs.energy + 52));
      npc.needs.hunger = clamp0100(Math.max(76, npc.needs.hunger + 22));
    }
    npc.needs.social = clamp0100(Math.max(55, npc.needs.social + 6));
    npc.needs.mood = clamp0100(Math.max(68, npc.needs.mood + 10));

    // 2. Two-Tier Memory Overnight Consolidation & 5-Day Dialogue Pruning
    const memReport = consolidateNpcMemoriesOvernight(
      npc.memory,
      npc.emotions,
      npc.personality,
      transition
    );
    memoriesPromoted += memReport.promotedCount;
    memoriesDecayed += memReport.decayedCount;
    dialoguesPruned += memReport.prunedDialoguesCount;

    // 3. 28-Day Seasonal Birthday & Aging progression
    if (
      npc.birthday.day === transition.toDay &&
      npc.birthday.season === transition.toSeason
    ) {
      npc.ageYears += 1;
      birthdaysCelebrated += 1;
      const nextStage = resolveLifeStage(npc.raceId, npc.ageYears);
      if (nextStage !== npc.lifeStage) {
        npc.lifeStage = nextStage;
        stageTransitions += 1;
      }
      npc.needs.mood = clamp0100(npc.needs.mood + 14);
      recordNpcMemory(
        npc.memory,
        npc.id,
        {
          day: transition.toDay,
          season: transition.toSeason,
          year: transition.toYear,
          totalDayStamp: transition.totalDaysElapsed,
          category: 'birthday',
          summary: `Celebrated my ${npc.ageYears}th birthday on Day ${transition.toDay} of ${transition.toSeason}!`,
          subjectId: npc.homeSettlementId,
          importance: 7,
          emotionalValence: 75,
          emotionTag: 'joy',
        },
        npc.emotions
      );
    }

    // 4. Advance active inter-city travelers cleanly if mid-route overnight
    if (npc.travelRoute !== null) {
      const dest = world.settlementById.get(npc.travelRoute.destinationSettlementId);
      if (dest !== undefined) {
        npc.currentSettlementId = dest.id;
        npc.travelRoute = null;
        travelersAdvanced += 1;
      }
    }

    // 5. Morning 06:00 Reset
    const morningDest = resolveScheduleDestination(npc, DAY_START_MINUTE, world);
    npc.currentSettlementId = morningDest.settlementId;
    npc.currentLocationId = morningDest.locationId;
    npc.tilePosition.x = morningDest.targetTile.x;
    npc.tilePosition.y = morningDest.targetTile.y;
    npc.currentActivity = morningDest.slot.activity;
    npc.currentScheduleLabel = morningDest.slot.label;
    npc.currentUtilityAction =
      morningDest.slot.activity === 'sleeping'
        ? 'sleep_night'
        : morningDest.slot.activity === 'patrolling'
          ? 'patrol_guard'
          : 'work_duty';
    npc.currentUtilityActionStartMinute = DAY_START_MINUTE;
    npc.currentUtilityReason = `Morning routine: ${morningDest.slot.label}`;
    npc.lastSimulatedMinute = DAY_START_MINUTE;
    npc.lastUpdatedDay = transition.totalDaysElapsed;
  }

  return {
    totalNpcsUpdated: population.allNpcs.length,
    birthdaysCelebrated,
    stageTransitions,
    travelersAdvanced,
    memoriesPromoted,
    memoriesDecayed,
    dialoguesPruned,
    dayNumber: transition.toDay,
    season: transition.toSeason,
    year: transition.toYear,
  };
}

export function getTargetZoneForNpcAtMinute(
  npc: NpcRosterDescriptor,
  minuteOfDay: number
): ScheduleTargetZone {
  return evaluateScheduleSlot(npc, minuteOfDay).targetZone;
}
