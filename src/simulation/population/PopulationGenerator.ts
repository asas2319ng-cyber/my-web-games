import {
  DAY_START_MINUTE,
  DAYS_PER_SEASON,
  LocationId,
  NpcId,
  SEASONS,
  SeededRNG,
  SettlementId,
  WeightedEntry,
  createNpcId,
} from '@/core';
import {
  LifeStage,
  RACE_IDS,
  RaceId,
  generateCulturalName,
  generateNpcAppearance,
  resolveLifeStage,
  sampleAgeForStage,
} from '@/data/definitions/races';
import {
  OCCUPATION_DEFINITIONS,
  OCCUPATION_IDS,
  OccupationId,
  SETTLEMENT_OCCUPATION_PROFILES,
  ShiftType,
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
  NpcRosterDescriptor,
  PopulationWorldState,
  SettlementRosterSummary,
} from '@/simulation/population/types';
import {
  createInitialEmotionState,
  generateNpcPersonalGoals,
  generateNpcPersonality,
  generateNpcTastes,
} from '@/simulation/npc/PersonalitySystem';
import { createInitialNpcMemoryBank } from '@/simulation/npc/MemorySystem';

function createEmptyRaceCounts(): Record<RaceId, number> {
  return {
    Human: 0,
    Elf: 0,
    Dwarf: 0,
    Beastfolk: 0,
    Orc: 0,
    AncientBloodline: 0,
  };
}

function createEmptyOccupationCounts(): Record<OccupationId, number> {
  const counts = {} as Record<OccupationId, number>;
  for (const id of OCCUPATION_IDS) {
    counts[id] = 0;
  }
  return counts;
}

function buildRaceWeightsForSettlement(
  settlement: SettlementNode
): readonly WeightedEntry<RaceId>[] {
  const dominant: RaceId = settlement.culture;
  const baseWeights: Record<RaceId, number> = {
    Human: 14,
    Elf: 9,
    Dwarf: 9,
    Beastfolk: 9,
    Orc: 7,
    AncientBloodline: 5,
  };

  // Boost local regional dominant culture significantly
  baseWeights[dominant] += 48;

  // Contextual settlement-type demographic nuances
  if (settlement.type === 'MageEnclave' || settlement.type === 'RoyalCapital') {
    baseWeights.AncientBloodline += 16;
    baseWeights.Elf += 10;
  } else if (settlement.type === 'MiningOutpost') {
    baseWeights.Dwarf += 22;
    baseWeights.Orc += 12;
  } else if (settlement.type === 'BorderFort') {
    baseWeights.Orc += 16;
    baseWeights.Human += 12;
    baseWeights.Dwarf += 8;
  } else if (settlement.type === 'FishingHamlet' || settlement.type === 'PortCity') {
    baseWeights.Beastfolk += 12;
    baseWeights.Human += 10;
  } else if (settlement.type === 'LoggingCamp') {
    baseWeights.Elf += 12;
    baseWeights.Beastfolk += 10;
    baseWeights.Orc += 8;
  }

  return RACE_IDS.map((raceId) => ({
    item: raceId,
    weight: baseWeights[raceId],
  }));
}

function findLocationByKinds(
  settlement: SettlementNode,
  kinds: readonly LocationKind[],
  rng: SeededRNG
): SettlementLocation {
  for (const kind of kinds) {
    const matches = settlement.locations.filter((loc) => loc.kind === kind);
    if (matches.length > 0) {
      return rng.pick(matches);
    }
  }
  const fallback = settlement.locations[0];
  if (fallback === undefined) {
    throw new Error(`Settlement ${settlement.id} has no locations.`);
  }
  return fallback;
}

function resolveHomeLocation(
  settlement: SettlementNode,
  occupationId: OccupationId,
  rng: SeededRNG
): SettlementLocation {
  if (occupationId === 'Royalty' || occupationId === 'NobleLord') {
    return findLocationByKinds(settlement, ['RoyalPalace', 'House', 'Inn'], rng);
  }
  if (occupationId === 'Innkeeper') {
    return findLocationByKinds(settlement, ['Inn', 'House'], rng);
  }
  if (occupationId === 'TowerMage') {
    return findLocationByKinds(settlement, ['ArcaneTower', 'House'], rng);
  }
  return findLocationByKinds(settlement, ['House', 'Inn', 'Plaza'], rng);
}

function resolveWorkplaceLocation(
  settlement: SettlementNode,
  occupationId: OccupationId,
  rng: SeededRNG
): SettlementLocation {
  const def = OCCUPATION_DEFINITIONS[occupationId];
  return findLocationByKinds(
    settlement,
    [def.primaryWorkplaceKind, ...def.fallbackWorkplaceKinds, 'Plaza'],
    rng
  );
}

function computeStationOffset(indexInSettlement: number, rng: SeededRNG): TileCoord {
  // Deterministic ring around door/plaza tiles so NPCs spread out naturally without stacking
  const ringSlots: readonly TileCoord[] = [
    { x: 0, y: 1 },
    { x: -1, y: 1 },
    { x: 1, y: 1 },
    { x: -2, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 2 },
    { x: -1, y: 2 },
    { x: 1, y: 2 },
    { x: -2, y: 1 },
    { x: 2, y: 1 },
  ];
  const base = ringSlots[indexInSettlement % ringSlots.length] ?? { x: 0, y: 1 };
  const jitterX = rng.nextInt(-1, 1);
  const jitterY = rng.nextInt(0, 1);
  return {
    x: base.x + jitterX,
    y: base.y + jitterY,
  };
}

function resolveRoleTitle(
  occupationId: OccupationId,
  settlementName: string,
  shift: ShiftType,
  lifeStage: LifeStage
): string {
  if (lifeStage === 'Infant') {
    return `Infant of ${settlementName}`;
  }
  if (lifeStage === 'Child') {
    return `Child of ${settlementName}`;
  }

  const def = OCCUPATION_DEFINITIONS[occupationId];
  switch (occupationId) {
    case 'VillageElder':
      return `Elder of ${settlementName}`;
    case 'Innkeeper':
      return `${settlementName} Innkeeper`;
    case 'GuildReceptionist':
      return `${settlementName} Guild Clerk`;
    case 'Stablemaster':
      return `${settlementName} Stablemaster`;
    case 'Royalty':
      return 'Crown Sovereign Court';
    case 'TownGuard':
    case 'Knight':
      return `${def.displayName} (${shift === 'night' ? 'Night Watch' : 'Day Watch'})`;
    default:
      return def.displayName;
  }
}

function pickWorkingLifeStage(occupationId: OccupationId, rng: SeededRNG): LifeStage {
  if (occupationId === 'VillageElder') {
    return 'Elder';
  }
  if (occupationId === 'Royalty' || occupationId === 'NobleLord') {
    return rng.weightedPick([
      { item: 'Youth', weight: 15 },
      { item: 'Adult', weight: 60 },
      { item: 'Elder', weight: 25 },
    ]);
  }
  if (occupationId === 'FreelanceAdventurer' || occupationId === 'Courier' || occupationId === 'Scout') {
    return rng.weightedPick([
      { item: 'Youth', weight: 38 },
      { item: 'Adult', weight: 56 },
      { item: 'Elder', weight: 6 },
    ]);
  }
  return rng.weightedPick([
    { item: 'Youth', weight: 18 },
    { item: 'Adult', weight: 67 },
    { item: 'Elder', weight: 15 },
  ]);
}

function pickInitialTileForLocation(
  location: SettlementLocation,
  settlementCenter: TileCoord,
  offset: TileCoord,
  worldWidth: number,
  worldHeight: number
): { x: number; y: number } {
  const isOpenArea =
    location.kind === 'Plaza' ||
    location.kind === 'FarmPlot' ||
    location.kind === 'HarborDock' ||
    location.kind === 'WaystoneShrine';
  if (isOpenArea) {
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

  const spreadX = Math.max(-2, Math.min(2, offset.x));
  const spreadY = Math.max(1, Math.min(2, Math.abs(offset.y) || 1));
  const x = Math.max(2, Math.min(worldWidth - 3, location.doorTile.x + spreadX));
  const y = Math.max(2, Math.min(worldHeight - 3, location.doorTile.y + spreadY));

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { x: settlementCenter.x, y: settlementCenter.y };
  }
  return { x, y };
}

function canAssignOccupationInSettlement(
  occupationId: OccupationId,
  settlement: SettlementNode,
  currentCounts: Map<OccupationId, number>
): boolean {
  if (occupationId === 'GuildReceptionist' && !settlement.hasGuildHall) {
    return false;
  }
  if (occupationId === 'Royalty' && settlement.type !== 'RoyalCapital') {
    return false;
  }
  const def = OCCUPATION_DEFINITIONS[occupationId];
  if (def.maxPerSettlement !== undefined) {
    const existing = currentCounts.get(occupationId) ?? 0;
    if (existing >= def.maxPerSettlement) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministically populates every settlement in MacroWorld with 6 distinct races
 * and 47 specialized occupations, keeping all residents as lightweight NpcRosterDescriptors.
 */
export function generateWorldPopulation(world: MacroWorld): PopulationWorldState {
  const rootRng = new SeededRNG(`${world.seed}::population-v3`);
  const allNpcs: NpcRosterDescriptor[] = [];
  const npcById = new Map<NpcId, NpcRosterDescriptor>();
  const rosterBySettlement = new Map<SettlementId, SettlementRosterSummary>();
  const travelerNpcIds: NpcId[] = [];

  const worldRaceCounts = createEmptyRaceCounts();
  const worldOccupationCounts = createEmptyOccupationCounts();
  let globalCounter = 0;

  for (const settlement of world.settlements) {
    const sRng = rootRng.fork(`settlement-pop:${settlement.id}`);
    const profile = SETTLEMENT_OCCUPATION_PROFILES[settlement.type];
    const [minRoster, maxRoster] = profile.targetRosterRange;
    const targetCount = sRng.nextInt(minRoster, maxRoster);

    const raceWeights = buildRaceWeightsForSettlement(settlement);
    const localOccupationCounts = new Map<OccupationId, number>();
    const localRaceCounts = createEmptyRaceCounts();
    const usedNames = new Set<string>();
    const settlementNpcIds: NpcId[] = [];
    const householdFamilies: Array<{
      readonly familyName: string;
      readonly raceId: RaceId;
      readonly homeLocationId: LocationId;
      readonly occupationId: OccupationId;
    }> = [];

    let elderNpcId: NpcId | undefined;
    let innkeeperNpcId: NpcId | undefined;
    let guildReceptionistNpcId: NpcId | undefined;
    let shiftCounter = 0;

    // 1. Build ordered occupation list: guaranteed roles first, then weighted fill
    const assignedOccupations: OccupationId[] = [];
    for (const guaranteed of profile.guaranteedRoles) {
      if (canAssignOccupationInSettlement(guaranteed, settlement, localOccupationCounts)) {
        assignedOccupations.push(guaranteed);
        localOccupationCounts.set(guaranteed, (localOccupationCounts.get(guaranteed) ?? 0) + 1);
      }
    }

    let fillAttempts = 0;
    while (assignedOccupations.length < targetCount && fillAttempts < targetCount * 6) {
      fillAttempts += 1;
      const candidate = sRng.weightedPick(
        profile.weightedPool.map((w) => ({ item: w.occupation, weight: w.weight }))
      );
      if (canAssignOccupationInSettlement(candidate, settlement, localOccupationCounts)) {
        assignedOccupations.push(candidate);
        localOccupationCounts.set(candidate, (localOccupationCounts.get(candidate) ?? 0) + 1);
      }
    }

    // Reserve last ~8% of non-guaranteed slots for Child / Infant dependents so all 5 life stages live in communities
    const guaranteedCount = Math.min(profile.guaranteedRoles.length, assignedOccupations.length);
    const dependentStartIndex = Math.max(
      guaranteedCount + 2,
      Math.floor(assignedOccupations.length * 0.91)
    );

    for (let i = 0; i < assignedOccupations.length; i += 1) {
      const occId = assignedOccupations[i];
      if (occId === undefined) continue;
      const occDef = OCCUPATION_DEFINITIONS[occId];

      globalCounter += 1;
      const npcId = createNpcId(`npc:${globalCounter}`);

      const isDependentSlot =
        i >= dependentStartIndex &&
        householdFamilies.length > 0 &&
        !occDef.isInterSettlementTraveler &&
        occDef.maxPerSettlement === undefined;

      let raceId: RaceId;
      let lifeStage: LifeStage;
      let familyNameOverride: string | undefined;
      let homeLocation: SettlementLocation;

      if (isDependentSlot) {
        const parentHouse = sRng.pick(householdFamilies);
        raceId = parentHouse.raceId;
        familyNameOverride = parentHouse.familyName;
        lifeStage = sRng.nextFloat() < 0.35 ? 'Infant' : 'Child';
        homeLocation =
          settlement.locations.find((l) => l.id === parentHouse.homeLocationId) ??
          resolveHomeLocation(settlement, occId, sRng);
      } else {
        raceId = sRng.weightedPick(raceWeights);
        lifeStage = pickWorkingLifeStage(occId, sRng);
        homeLocation = resolveHomeLocation(settlement, occId, sRng);
      }

      const ageYears = sampleAgeForStage(raceId, lifeStage, sRng);
      const resolvedStage = resolveLifeStage(raceId, ageYears);
      const isChildOrInfant = resolvedStage === 'Infant' || resolvedStage === 'Child';

      // Unique name within settlement
      let nameObj = generateCulturalName(raceId, sRng, familyNameOverride);
      for (let retry = 0; retry < 12 && usedNames.has(nameObj.fullName); retry += 1) {
        nameObj = generateCulturalName(raceId, sRng, familyNameOverride);
      }
      usedNames.add(nameObj.fullName);

      if (!isChildOrInfant && householdFamilies.length < 16) {
        householdFamilies.push({
          familyName: nameObj.familyName,
          raceId,
          homeLocationId: homeLocation.id,
          occupationId: occId,
        });
      }

      const workplaceLocation = resolveWorkplaceLocation(settlement, occId, sRng);
      let shift: ShiftType = 'day';
      if (occDef.supportsNightShift && !isChildOrInfant) {
        shift = shiftCounter % 3 === 2 ? 'night' : 'day';
        shiftCounter += 1;
      }

      const birthday = {
        day: sRng.nextInt(1, DAYS_PER_SEASON),
        season: sRng.pick(SEASONS),
      };

      const appearance = generateNpcAppearance({
        raceId,
        socialTier: occDef.socialTier,
        outfitPrimary: occDef.outfit.primary,
        outfitSecondary: occDef.outfit.secondary,
        outfitAccent: occDef.outfit.accent,
        headgear: isChildOrInfant ? 'none' : occDef.outfit.headgear,
        rng: sRng,
      });

      const slots = getScheduleSlotsForNpc(occId, shift, isChildOrInfant);
      const morningSlot = slots[0] ?? {
        startMinute: DAY_START_MINUTE,
        endMinute: 480,
        activity: 'waking' as const,
        targetZone: 'home' as const,
        label: 'Morning Routine',
      };

      const initialLocation =
        morningSlot.targetZone === 'workplace'
          ? workplaceLocation
          : morningSlot.targetZone === 'plaza'
            ? findLocationByKinds(settlement, ['Plaza'], sRng)
            : homeLocation;

      const stationOffset = computeStationOffset(i, sRng);
      const initialPos = pickInitialTileForLocation(
        initialLocation,
        settlement.center,
        stationOffset,
        world.widthTiles,
        world.heightTiles
      );

      const mindRng = sRng.fork(`mind:${npcId}`);
      const regionName = world.regionById.get(settlement.regionId)?.name ?? 'Greenvale Heartland';
      const personality = generateNpcPersonality(raceId, occId, resolvedStage, mindRng);
      const tastes = generateNpcTastes(raceId, occId, personality, mindRng);
      const emotions = createInitialEmotionState(personality, mindRng);
      const goals = generateNpcPersonalGoals(
        occId,
        personality,
        resolvedStage,
        settlement.name,
        mindRng
      );
      const memory = createInitialNpcMemoryBank({
        npcId,
        raceId,
        occupationId: occId,
        settlementName: settlement.name,
        regionName,
        rng: mindRng,
      });

      const descriptor: NpcRosterDescriptor = {
        id: npcId,
        givenName: nameObj.givenName,
        familyName: nameObj.familyName,
        fullName: nameObj.fullName,
        raceId,
        ageYears,
        lifeStage: resolvedStage,
        birthday,
        occupationId: occId,
        socialTier: occDef.socialTier,
        shift,
        settlementRoleTitle: resolveRoleTitle(occId, settlement.name, shift, resolvedStage),
        homeSettlementId: settlement.id,
        homeLocationId: homeLocation.id,
        workplaceLocationId: workplaceLocation.id,
        stationOffset,
        currentSettlementId: settlement.id,
        currentLocationId: initialLocation.id,
        tilePosition: initialPos,
        equipment: isChildOrInfant ? ['Wooden Toy'] : occDef.equipment,
        appearance,
        needs: {
          energy: sRng.nextInt(82, 100),
          hunger: sRng.nextInt(75, 98),
          social: sRng.nextInt(60, 92),
          mood: sRng.nextInt(70, 96),
        },
        personality,
        tastes,
        emotions,
        goals,
        memory,
        currentActivity: morningSlot.activity,
        currentScheduleLabel: morningSlot.label,
        currentUtilityAction:
          morningSlot.activity === 'sleeping'
            ? 'sleep_night'
            : morningSlot.activity === 'patrolling'
              ? 'patrol_guard'
              : 'work_duty',
        currentUtilityActionStartMinute: DAY_START_MINUTE,
        currentUtilityReason: `Morning routine: ${morningSlot.label}`,
        currentUtilityScore: 0.72,
        isDeltaDirty: false,
        lodTier: 3,
        travelRoute: null,
        lastSimulatedMinute: DAY_START_MINUTE,
        lastUpdatedDay: 0,
      };

      allNpcs.push(descriptor);
      npcById.set(npcId, descriptor);
      settlementNpcIds.push(npcId);

      localRaceCounts[raceId] += 1;
      worldRaceCounts[raceId] += 1;
      worldOccupationCounts[occId] += 1;

      if (occId === 'VillageElder' && elderNpcId === undefined) {
        elderNpcId = npcId;
      } else if (occId === 'Innkeeper' && innkeeperNpcId === undefined) {
        innkeeperNpcId = npcId;
      } else if (occId === 'GuildReceptionist' && guildReceptionistNpcId === undefined) {
        guildReceptionistNpcId = npcId;
      }

      if (occDef.isInterSettlementTraveler && !isChildOrInfant) {
        travelerNpcIds.push(npcId);
      }
    }

    const summaryOccupationCounts: Partial<Record<OccupationId, number>> = {};
    for (const [occ, cnt] of localOccupationCounts.entries()) {
      summaryOccupationCounts[occ] = cnt;
    }

    rosterBySettlement.set(settlement.id, {
      settlementId: settlement.id,
      npcIds: settlementNpcIds,
      elderNpcId,
      innkeeperNpcId,
      guildReceptionistNpcId,
      raceCounts: localRaceCounts,
      occupationCounts: summaryOccupationCounts,
    });
  }

  return {
    seed: world.seed,
    allNpcs,
    npcById,
    rosterBySettlement,
    travelerNpcIds,
    worldRaceCounts,
    worldOccupationCounts,
  };
}

function rebuildSettlementRosterSummary(
  settlementId: SettlementId,
  npcIds: readonly NpcId[],
  npcById: ReadonlyMap<NpcId, NpcRosterDescriptor>
): SettlementRosterSummary {
  const raceCounts = createEmptyRaceCounts();
  const occupationCounts: Partial<Record<OccupationId, number>> = {};
  let elderNpcId: NpcId | undefined;
  let innkeeperNpcId: NpcId | undefined;
  let guildReceptionistNpcId: NpcId | undefined;

  for (const id of npcIds) {
    const npc = npcById.get(id);
    if (npc === undefined) continue;
    raceCounts[npc.raceId] += 1;
    occupationCounts[npc.occupationId] = (occupationCounts[npc.occupationId] ?? 0) + 1;
    if (npc.occupationId === 'VillageElder' && elderNpcId === undefined) {
      elderNpcId = id;
    } else if (npc.occupationId === 'Innkeeper' && innkeeperNpcId === undefined) {
      innkeeperNpcId = id;
    } else if (npc.occupationId === 'GuildReceptionist' && guildReceptionistNpcId === undefined) {
      guildReceptionistNpcId = id;
    }
  }

  return {
    settlementId,
    npcIds: [...npcIds],
    elderNpcId,
    innkeeperNpcId,
    guildReceptionistNpcId,
    raceCounts,
    occupationCounts,
  };
}

/**
 * Creates a full NpcRosterDescriptor for newly born infants or immigrating pioneer settlers.
 */
export function createLifecycleNpcDescriptor(params: {
  readonly npcId: NpcId;
  readonly givenName: string;
  readonly familyName: string;
  readonly fullName: string;
  readonly raceId: RaceId;
  readonly ageYears: number;
  readonly birthday: { readonly day: number; readonly season: (typeof SEASONS)[number] };
  readonly occupationId: OccupationId;
  readonly socialTierOverride?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly settlement: SettlementNode;
  readonly world: MacroWorld;
  readonly homeLocationId?: LocationId;
  readonly workplaceLocationId?: LocationId;
  readonly personalityOverride?: NpcRosterDescriptor['personality'];
  readonly rng: SeededRNG;
}): NpcRosterDescriptor {
  const {
    npcId,
    givenName,
    familyName,
    fullName,
    raceId,
    ageYears,
    birthday,
    occupationId,
    settlement,
    world,
    rng,
  } = params;
  const occDef = OCCUPATION_DEFINITIONS[occupationId];
  const resolvedStage = resolveLifeStage(raceId, ageYears);
  const isChildOrInfant = resolvedStage === 'Infant' || resolvedStage === 'Child';
  const socialTier = params.socialTierOverride ?? occDef.socialTier;

  const homeLocation =
    (params.homeLocationId !== undefined
      ? settlement.locations.find((l) => l.id === params.homeLocationId)
      : undefined) ?? resolveHomeLocation(settlement, occupationId, rng);

  const workplaceLocation =
    (params.workplaceLocationId !== undefined
      ? settlement.locations.find((l) => l.id === params.workplaceLocationId)
      : undefined) ?? resolveWorkplaceLocation(settlement, occupationId, rng);

  const shift: ShiftType =
    occDef.supportsNightShift && !isChildOrInfant && rng.nextFloat() < 0.3 ? 'night' : 'day';

  const appearance = generateNpcAppearance({
    raceId,
    socialTier,
    outfitPrimary: occDef.outfit.primary,
    outfitSecondary: occDef.outfit.secondary,
    outfitAccent: occDef.outfit.accent,
    headgear: isChildOrInfant ? 'none' : occDef.outfit.headgear,
    rng,
  });

  const slots = getScheduleSlotsForNpc(occupationId, shift, isChildOrInfant);
  const morningSlot = slots[0] ?? {
    startMinute: DAY_START_MINUTE,
    endMinute: 480,
    activity: 'waking' as const,
    targetZone: 'home' as const,
    label: 'Morning Routine',
  };

  const stationOffset = computeStationOffset(rng.nextInt(0, 9), rng);
  const initialPos = pickInitialTileForLocation(
    homeLocation,
    settlement.center,
    stationOffset,
    world.widthTiles,
    world.heightTiles
  );

  const mindRng = rng.fork(`lifecycle-mind:${npcId}`);
  const regionName = world.regionById.get(settlement.regionId)?.name ?? 'Greenvale Heartland';
  const personality =
    params.personalityOverride ??
    generateNpcPersonality(raceId, occupationId, resolvedStage, mindRng);
  const tastes = generateNpcTastes(raceId, occupationId, personality, mindRng);
  const emotions = createInitialEmotionState(personality, mindRng);
  const goals = generateNpcPersonalGoals(
    occupationId,
    personality,
    resolvedStage,
    settlement.name,
    mindRng
  );
  const memory = createInitialNpcMemoryBank({
    npcId,
    raceId,
    occupationId,
    settlementName: settlement.name,
    regionName,
    rng: mindRng,
  });

  return {
    id: npcId,
    givenName,
    familyName,
    fullName,
    raceId,
    ageYears,
    lifeStage: resolvedStage,
    birthday,
    occupationId,
    socialTier,
    shift,
    settlementRoleTitle: resolveRoleTitle(occupationId, settlement.name, shift, resolvedStage),
    homeSettlementId: settlement.id,
    homeLocationId: homeLocation.id,
    workplaceLocationId: workplaceLocation.id,
    stationOffset,
    currentSettlementId: settlement.id,
    currentLocationId: homeLocation.id,
    tilePosition: initialPos,
    equipment: isChildOrInfant ? ['Wooden Toy'] : occDef.equipment,
    appearance,
    needs: {
      energy: 95,
      hunger: 92,
      social: 85,
      mood: 90,
    },
    personality,
    tastes,
    emotions,
    goals,
    memory,
    currentActivity: morningSlot.activity,
    currentScheduleLabel: morningSlot.label,
    currentUtilityAction:
      morningSlot.activity === 'sleeping'
        ? 'sleep_night'
        : morningSlot.activity === 'patrolling'
          ? 'patrol_guard'
          : 'work_duty',
    currentUtilityActionStartMinute: DAY_START_MINUTE,
    currentUtilityReason: `Morning routine: ${morningSlot.label}`,
    currentUtilityScore: 0.75,
    isDeltaDirty: true,
    lodTier: 3,
    travelRoute: null,
    lastSimulatedMinute: DAY_START_MINUTE,
    lastUpdatedDay: 0,
  };
}

/**
 * Atomically registers a newborn or immigrating NPC into PopulationWorldState.
 */
export function registerNpcInPopulation(
  population: PopulationWorldState,
  npc: NpcRosterDescriptor
): void {
  const allNpcs = population.allNpcs as NpcRosterDescriptor[];
  const npcById = population.npcById as Map<NpcId, NpcRosterDescriptor>;
  const rosterBySettlement = population.rosterBySettlement as Map<
    SettlementId,
    SettlementRosterSummary
  >;
  const travelerNpcIds = population.travelerNpcIds as NpcId[];
  const worldRaceCounts = population.worldRaceCounts as Record<RaceId, number>;
  const worldOccupationCounts = population.worldOccupationCounts as Record<OccupationId, number>;

  if (npcById.has(npc.id)) return;

  allNpcs.push(npc);
  npcById.set(npc.id, npc);
  worldRaceCounts[npc.raceId] = (worldRaceCounts[npc.raceId] ?? 0) + 1;
  worldOccupationCounts[npc.occupationId] =
    (worldOccupationCounts[npc.occupationId] ?? 0) + 1;

  const isChildOrInfant = npc.lifeStage === 'Infant' || npc.lifeStage === 'Child';
  if (
    OCCUPATION_DEFINITIONS[npc.occupationId].isInterSettlementTraveler &&
    !isChildOrInfant &&
    !travelerNpcIds.includes(npc.id)
  ) {
    travelerNpcIds.push(npc.id);
  }

  const existingRoster = rosterBySettlement.get(npc.homeSettlementId);
  const nextIds = existingRoster !== undefined ? [...existingRoster.npcIds, npc.id] : [npc.id];
  rosterBySettlement.set(
    npc.homeSettlementId,
    rebuildSettlementRosterSummary(npc.homeSettlementId, nextIds, npcById)
  );
}

/**
 * Atomically removes a deceased NPC from PopulationWorldState so zero orphan roster references remain.
 */
export function unregisterNpcFromPopulation(
  population: PopulationWorldState,
  npcId: NpcId
): NpcRosterDescriptor | null {
  const allNpcs = population.allNpcs as NpcRosterDescriptor[];
  const npcById = population.npcById as Map<NpcId, NpcRosterDescriptor>;
  const rosterBySettlement = population.rosterBySettlement as Map<
    SettlementId,
    SettlementRosterSummary
  >;
  const travelerNpcIds = population.travelerNpcIds as NpcId[];
  const worldRaceCounts = population.worldRaceCounts as Record<RaceId, number>;
  const worldOccupationCounts = population.worldOccupationCounts as Record<OccupationId, number>;

  const npc = npcById.get(npcId);
  if (npc === undefined) return null;

  npcById.delete(npcId);

  const allIdx = allNpcs.findIndex((item) => item.id === npcId);
  if (allIdx >= 0) {
    allNpcs.splice(allIdx, 1);
  }

  const travIdx = travelerNpcIds.indexOf(npcId);
  if (travIdx >= 0) {
    travelerNpcIds.splice(travIdx, 1);
  }

  worldRaceCounts[npc.raceId] = Math.max(0, (worldRaceCounts[npc.raceId] ?? 1) - 1);
  worldOccupationCounts[npc.occupationId] = Math.max(
    0,
    (worldOccupationCounts[npc.occupationId] ?? 1) - 1
  );

  const existingRoster = rosterBySettlement.get(npc.homeSettlementId);
  if (existingRoster !== undefined) {
    const filteredIds = existingRoster.npcIds.filter((id) => id !== npcId);
    rosterBySettlement.set(
      npc.homeSettlementId,
      rebuildSettlementRosterSummary(npc.homeSettlementId, filteredIds, npcById)
    );
  }

  return npc;
}

/**
 * Atomically transitions an NPC's occupation (e.g. graduation from Youth to Adult trade, or noble office succession).
 */
export function updateNpcOccupationInPopulation(params: {
  readonly population: PopulationWorldState;
  readonly npc: NpcRosterDescriptor;
  readonly newOccupationId: OccupationId;
  readonly settlement: SettlementNode;
  readonly newSocialTier?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly newRoleTitle?: string;
  readonly rng: SeededRNG;
}): void {
  const { population, npc, newOccupationId, settlement, rng } = params;
  const npcById = population.npcById as Map<NpcId, NpcRosterDescriptor>;
  const rosterBySettlement = population.rosterBySettlement as Map<
    SettlementId,
    SettlementRosterSummary
  >;
  const travelerNpcIds = population.travelerNpcIds as NpcId[];
  const worldOccupationCounts = population.worldOccupationCounts as Record<OccupationId, number>;

  const prevOcc = npc.occupationId;
  worldOccupationCounts[prevOcc] = Math.max(0, (worldOccupationCounts[prevOcc] ?? 1) - 1);
  worldOccupationCounts[newOccupationId] = (worldOccupationCounts[newOccupationId] ?? 0) + 1;

  const occDef = OCCUPATION_DEFINITIONS[newOccupationId];
  const isChildOrInfant = npc.lifeStage === 'Infant' || npc.lifeStage === 'Child';
  const workplace = resolveWorkplaceLocation(settlement, newOccupationId, rng);

  npc.occupationId = newOccupationId;
  npc.socialTier = params.newSocialTier ?? Math.max(npc.socialTier, occDef.socialTier) as NpcRosterDescriptor['socialTier'];
  npc.workplaceLocationId = workplace.id;
  npc.equipment = isChildOrInfant ? ['Wooden Toy'] : occDef.equipment;
  npc.settlementRoleTitle =
    params.newRoleTitle ??
    resolveRoleTitle(newOccupationId, settlement.name, npc.shift, npc.lifeStage);
  npc.appearance = {
    ...npc.appearance,
    outfitPrimary: occDef.outfit.primary,
    outfitSecondary: occDef.outfit.secondary,
    outfitAccent: occDef.outfit.accent,
    headgear: isChildOrInfant ? 'none' : occDef.outfit.headgear,
  };
  npc.isDeltaDirty = true;

  const travIdx = travelerNpcIds.indexOf(npc.id);
  if (occDef.isInterSettlementTraveler && !isChildOrInfant) {
    if (travIdx === -1) travelerNpcIds.push(npc.id);
  } else if (travIdx >= 0) {
    travelerNpcIds.splice(travIdx, 1);
    npc.travelRoute = null;
  }

  const existingRoster = rosterBySettlement.get(npc.homeSettlementId);
  if (existingRoster !== undefined) {
    rosterBySettlement.set(
      npc.homeSettlementId,
      rebuildSettlementRosterSummary(npc.homeSettlementId, existingRoster.npcIds, npcById)
    );
  }
}
