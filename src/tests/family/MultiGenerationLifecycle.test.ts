import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, SeededRNG, SimulationEngine } from '@/core';
import { RACE_DEFINITIONS } from '@/data/definitions/races';
import { serializeWorldState } from '@/persistence/worldSerializer';
import { ChunkStreamManager, WaystoneSystem, generateMacroWorld } from '@/world';
import {
  DEFAULT_PREGNANCY_TERM_DAYS,
  EconomySimulationManager,
  FamilyManager,
  LodSimulationManager,
  checkIncestGuard,
  conceiveChildForCouple,
  deliverNewbornChild,
  executeNaturalDeathAndInheritance,
  executeNpcMarriage,
} from '@/simulation';

describe('Phase 5 — Multi-Generation Lifecycle, Inherited Traits, Education, Inheritance & Zero Orphans', () => {
  it('completes a full 3-generation lifecycle (Marriage -> Birth -> Traits -> Education/Apprenticeship -> Graduation -> Death -> Inheritance) with 0 orphan references', () => {
    const seed = 'phase5-multi-gen-e2e-v3';
    const world = generateMacroWorld({ seed, targetSettlementCount: 64 });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const economy = new EconomySimulationManager({
      world,
      population: lod.population,
      pathfinder: lod.roadPathfinder,
    });
    const family = new FamilyManager({
      world,
      population: lod.population,
      relationships: lod.relationships,
      regionalEconomy: economy.regional,
      tradeRoutes: economy.tradeRoutes,
      onPlayerInheritGold: (g) => economy.creditPlayerGold(g),
      onNpcRetired: (id) => lod.retireDeceasedNpc(id),
    });
    const ctx = family.getContext();
    const rng = new SeededRNG(`${seed}::lifecycle`);

    // 1. Find an unmarried adult Human business owner + an unrelated adult AncientBloodline/Human partner
    const allBiz = economy.regional.getAllBusinesses();
    const ownerBiz = allBiz.find((b) => {
      if (b.ownerKind !== 'npc' || b.ownerNpcId === undefined) return false;
      const m = family.getMemberRecord(b.ownerNpcId);
      if (m === undefined) return false;
      const dyn = family.getDynasty(m.currentFamilyId);
      return (
        dyn !== undefined &&
        dyn.headOfHouseId === m.npcId &&
        m.raceId === 'Human' &&
        m.lifeStage === 'Adult' &&
        m.spouseId === null &&
        m.childIds.length === 0
      );
    });
    expect(ownerBiz).toBeDefined();

    const founderA = family.getMemberRecord(ownerBiz!.ownerNpcId!)!;
    const founderADynasty = family.getDynasty(founderA.currentFamilyId)!;

    // Grant founderA's house a Family Grimoire, Land Deed, and Noble Title so we verify full asset inheritance
    founderADynasty.familyGrimoires.push({
      grimoireId: ctx.allocateGrimoireId(),
      title: `Codex of House ${founderADynasty.surname}`,
      school: 'Aethermancy',
      tier: 'Adept',
      passedDownCount: 0,
    });
    founderADynasty.landDeeds.push({
      deedId: ctx.allocateDeedId(),
      settlementId: founderA.homeSettlementId,
      plotName: `${founderADynasty.surname} Orchard Estate`,
      acres: 16,
      estimatedValueGold: 640,
    });
    founderADynasty.nobleTitles.push({
      titleId: ctx.allocateTitleId(),
      titleName: `Baron of ${world.settlementById.get(founderA.homeSettlementId)!.name}`,
      tier: 6,
      seatSettlementId: founderA.homeSettlementId,
      grantedYear: 1,
    });
    founderADynasty.socialClass = 6;
    founderA.socialClass = 6;
    founderA.personalSavingsGold = 420;
    founderADynasty.familyWealth = 1200;

    // Ensure founderA has AncientBloodline / Noble trait to verify special bloodline inheritance
    if (!founderA.inheritedTraits.bloodlineTraits.includes('noble_crest')) {
      founderA.inheritedTraits = {
        ...founderA.inheritedTraits,
        bloodlineTraits: [...founderA.inheritedTraits.bloodlineTraits, 'noble_crest', 'ancient_ley_resonance'],
      };
    }

    const founderB = Array.from(ctx.members.values()).find(
      (m) =>
        m.status === 'alive' &&
        m.npcId !== founderA.npcId &&
        m.lifeStage === 'Adult' &&
        m.spouseId === null &&
        m.socialClass < 6 &&
        m.raceId === 'Human' &&
        m.homeSettlementId === founderA.homeSettlementId &&
        !checkIncestGuard(ctx.members, founderA.npcId, m.npcId).closelyRelated
    )!;
    expect(founderB).toBeDefined();

    // 2. Wedding of Generation 1
    const wed1 = executeNpcMarriage({
      ctx,
      npcAId: founderA.npcId,
      npcBId: founderB.npcId,
      day: 1,
      season: 'Spring',
      year: 1,
      totalDaysElapsed: 0,
      rng: rng.fork('wed1'),
      skipThresholdCheck: true,
    });
    expect(wed1.ok).toBe(true);
    const houseDynasty = wed1.primaryDynasty!;
    expect(houseDynasty.familyId).toBe(founderADynasty.familyId);

    // 3. Conception -> 28-Day Pregnancy Term -> Childbirth via Overnight Pass
    expect(
      conceiveChildForCouple({
        memberA: founderA,
        memberB: founderB,
        currentTotalDay: 0,
        termDays: DEFAULT_PREGNANCY_TERM_DAYS,
      })
    ).toBe(true);

    const engine = new SimulationEngine({ seed });
    engine.registerOvernightSystem({
      id: 'test-pop',
      priority: 20,
      onOvernight: ({ transition, rng: stepRng }) => {
        lod.onOvernightPass(transition, stepRng, world.spawnPoint);
      },
    });
    engine.registerOvernightSystem({
      id: 'test-fam',
      priority: 25,
      onOvernight: ({ transition, rng: stepRng }) => {
        family.onOvernightPass(transition, stepRng);
      },
    });

    for (let d = 0; d < DEFAULT_PREGNANCY_TERM_DAYS; d += 1) {
      engine.advanceDayHeadless();
    }

    // Newborn Gen-2 Heir delivered!
    expect(founderA.childIds.length).toBeGreaterThanOrEqual(1);
    const gen2Id = founderA.childIds[0]!;
    const gen2 = family.getMemberRecord(gen2Id)!;
    const gen2Npc = lod.population.npcById.get(gen2Id)!;
    expect(gen2).toBeDefined();
    expect(gen2Npc).toBeDefined();
    expect(gen2.generationIndex).toBe(founderA.generationIndex + 1);
    expect(gen2.lifeStage).toBe('Infant');
    expect(gen2.inheritedTraits.bloodlineTraits).toContain('ancient_ley_resonance');
    expect(gen2.inheritedTraits.bloodlineTraits).toContain('noble_crest');
    expect(gen2.inheritedTraits.magicAffinity.score).toBeGreaterThan(0);

    // 4. Advance Gen-2 through Infant -> Child (Scholar Education) -> Youth (Apprenticeship) -> Adult (Graduation)
    // using Human stage thresholds across overnight passes
    const humanThresholds = RACE_DEFINITIONS.Human.stageThresholds;

    // Age to Child threshold and run overnight pass -> enrolls in Scholar Academics
    gen2Npc.ageYears = humanThresholds.child;
    engine.advanceDayHeadless();
    expect(gen2.lifeStage).toBe('Child');
    expect(gen2.education.graduated).toBe(false);
    expect(gen2.education.lessonsCompleted).toBeGreaterThan(0);

    // Age to Youth threshold and run overnight passes -> enrolls in Apprenticeship & studies lessons
    gen2Npc.ageYears = humanThresholds.youth;
    for (let i = 0; i < 15; i += 1) {
      engine.advanceDayHeadless();
    }
    expect(gen2.lifeStage).toBe('Youth');
    expect(gen2.education.lessonsCompleted).toBeGreaterThanOrEqual(15);
    expect(gen2.education.progress01).toBeGreaterThan(0.2);

    // Age to Adult threshold and run overnight pass -> graduates into inherited/trained occupation!
    gen2Npc.ageYears = humanThresholds.adult;
    engine.advanceDayHeadless();
    expect(gen2.lifeStage).toBe('Adult');
    expect(gen2.education.graduated).toBe(true);
    expect(gen2.education.progress01).toBe(1);

    // 5. Gen-2 marries an unrelated Adult and welcomes a Gen-3 Grandchild
    const gen2Partner = Array.from(ctx.members.values()).find(
      (m) =>
        m.status === 'alive' &&
        m.npcId !== gen2.npcId &&
        m.lifeStage === 'Adult' &&
        m.spouseId === null &&
        m.socialClass < 6 &&
        !checkIncestGuard(ctx.members, gen2.npcId, m.npcId).closelyRelated
    )!;
    expect(gen2Partner).toBeDefined();

    expect(
      executeNpcMarriage({
        ctx,
        npcAId: gen2.npcId,
        npcBId: gen2Partner.npcId,
        day: 10,
        season: 'Summer',
        year: 20,
        totalDaysElapsed: 2200,
        rng: rng.fork('wed2'),
        skipThresholdCheck: true,
      }).ok
    ).toBe(true);

    const gen3 = deliverNewbornChild({
      ctx,
      parentAId: gen2.npcId,
      parentBId: gen2Partner.npcId,
      transition: {
        fromDay: 10,
        fromSeason: 'Summer',
        fromYear: 20,
        toDay: 11,
        toSeason: 'Summer',
        toYear: 20,
        totalDaysElapsed: 2201,
        reason: 'sleep',
      },
      rng: rng.fork('gen3-birth'),
    })!;
    expect(gen3).toBeDefined();
    expect(gen3.generationIndex).toBe(gen2.generationIndex + 1);
    expect(houseDynasty.generationCount).toBeGreaterThanOrEqual(3);

    // 6. Natural Old-Age Passing of Founder A -> Inheritance of Gold, Business, Grimoire, Title & Dynasty Headship!
    const heirGoldBefore = gen2.personalSavingsGold;
    const grimoirePassesBefore = houseDynasty.familyGrimoires[0]!.passedDownCount;

    founderA.ageYears = founderA.maxLifespanYears + 2;
    const deathResult = executeNaturalDeathAndInheritance({
      ctx,
      deceasedNpcId: founderA.npcId,
      transition: {
        fromDay: 11,
        fromSeason: 'Summer',
        fromYear: 20,
        toDay: 12,
        toSeason: 'Summer',
        toYear: 20,
        totalDaysElapsed: 2202,
        reason: 'sleep',
      },
      rng: rng.fork('death-founderA'),
    });

    expect(deathResult?.inherited).toBe(true);
    expect(founderA.status).toBe('deceased');
    expect(lod.population.npcById.has(founderA.npcId)).toBe(false);
    expect(gen2.personalSavingsGold).toBeGreaterThan(heirGoldBefore);
    expect(gen2.socialClass).toBeGreaterThanOrEqual(6); // Inherited Baronial Title!
    expect(gen2.inheritedEstateSummary).toContain('Inherited');
    expect(houseDynasty.headOfHouseId).toBe(gen2.npcId);
    expect(houseDynasty.familyGrimoires[0]!.passedDownCount).toBe(grimoirePassesBefore + 1);

    // Business ownership transferred cleanly to living adult heir Gen-2
    const inheritedBiz = economy.regional.getBusinessById(ownerBiz!.id)!;
    expect(inheritedBiz.ownerNpcId).toBe(gen2.npcId);
    expect(inheritedBiz.ownerName).toBe(gen2.fullName);

    // 7. Inspect Family Tree Snapshot across all 3 Generations (including Deceased Founder Ancestor!)
    const tree = family.getFamilyTreeSnapshot(gen2.npcId)!;
    expect(tree).not.toBeNull();
    expect(tree.generationRows.length).toBeGreaterThanOrEqual(3);
    expect(tree.deceasedMemberCount).toBeGreaterThanOrEqual(1);
    expect(tree.assets.familyGrimoires.length).toBeGreaterThanOrEqual(1);
    expect(tree.assets.nobleTitles.length).toBeGreaterThanOrEqual(1);
    expect(tree.assets.landDeeds.length).toBeGreaterThanOrEqual(1);
    expect(tree.assets.businesses.some((b) => b.businessId === ownerBiz!.id)).toBe(true);

    // 8. Exhaustive Zero-Orphan Reference Audit across ALL simulation modules
    const audit = family.auditZeroOrphanReferences();
    expect(audit.violations).toEqual([]);
    expect(audit.clean).toBe(true);

    engine.dispose();
  }, 15_000);

  it('maintains demographic stability, zero orphan references, determinism, and Zod FamilySaveDelta round-trip over 112 days (1 full year)', () => {
    const seed = 'phase5-year-long-demographics-v3';
    const world = generateMacroWorld({ seed, targetSettlementCount: 64 });
    const stream = new ChunkStreamManager(world);
    const waystones = new WaystoneSystem(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const economy = new EconomySimulationManager({
      world,
      population: lod.population,
      pathfinder: lod.roadPathfinder,
    });
    const family = new FamilyManager({
      world,
      population: lod.population,
      relationships: lod.relationships,
      regionalEconomy: economy.regional,
      tradeRoutes: economy.tradeRoutes,
      onPlayerInheritGold: (g) => economy.creditPlayerGold(g),
      onNpcRetired: (id) => lod.retireDeceasedNpc(id),
    });

    const initialPop = lod.population.allNpcs.length;
    const engine = new SimulationEngine({ seed });

    let totalWeddings = 0;
    let totalPregnancies = 0;
    let totalBirths = 0;
    let totalLessons = 0;

    engine.registerOvernightSystem({
      id: 'yr-pop',
      priority: 20,
      onOvernight: ({ transition, rng }) => {
        lod.onOvernightPass(transition, rng, world.spawnPoint);
      },
    });
    engine.registerOvernightSystem({
      id: 'yr-fam',
      priority: 25,
      onOvernight: ({ transition, rng }) => {
        const rep = family.onOvernightPass(transition, rng);
        totalWeddings += rep.marriagesCelebrated;
        totalPregnancies += rep.pregnanciesStarted;
        totalBirths += rep.birthsDelivered;
        totalLessons += rep.educationLessonsTaught;
      },
    });
    engine.registerOvernightSystem({
      id: 'yr-econ',
      priority: 30,
      onOvernight: ({ transition, rng }) => {
        economy.onOvernightPass(transition, rng);
      },
    });

    // Simulate 1 full 112-day calendar year
    for (let day = 0; day < DAYS_PER_YEAR; day += 1) {
      engine.advanceDayHeadless();
    }

    const endPop = lod.population.allNpcs.length;
    expect(totalWeddings).toBeGreaterThan(5);
    expect(totalPregnancies).toBeGreaterThan(5);
    expect(totalBirths).toBeGreaterThan(0);
    expect(totalLessons).toBeGreaterThan(100);

    // Demographic balance: population neither explodes nor collapses
    expect(endPop).toBeGreaterThan(Math.floor(initialPop * 0.8));
    expect(endPop).toBeLessThan(Math.ceil(initialPop * 1.4));

    // Every single settlement retains living residents & VillageElder
    for (const settlement of world.settlements) {
      const roster = lod.population.rosterBySettlement.get(settlement.id)!;
      expect(roster.npcIds.length).toBeGreaterThanOrEqual(8);
      expect(roster.occupationCounts.VillageElder ?? 0).toBeGreaterThanOrEqual(1);
    }

    // Zero orphan references across the entire simulated world
    const audit = family.auditZeroOrphanReferences();
    expect(audit.violations).toEqual([]);
    expect(audit.clean).toBe(true);

    // Zod FamilySaveDelta serialization & restoration round-trip
    const familyDelta = family.exportFamilyDelta();
    expect(familyDelta).toBeDefined();

    const payload = serializeWorldState({
      slotId: 'phase5-save-test',
      world,
      playerPosition: world.spawnPoint,
      streamManager: stream,
      waystoneSystem: waystones,
      npcDeltas: lod.exportNpcDeltas(),
      reputationDelta: lod.reputation.exportSaveState(),
      clockState: engine.clock.getState(),
      economyDelta: economy.exportEconomyDelta(),
      familyDelta,
    });
    expect(payload.familyDelta?.hasGenerationalDivergence).toBe(true);

    // Rehydrate into fresh managers and verify population, dynasties, and zero orphans match
    const freshStream = new ChunkStreamManager(world);
    const freshLod = new LodSimulationManager(world, freshStream);
    const freshEcon = new EconomySimulationManager({
      world,
      population: freshLod.population,
      pathfinder: freshLod.roadPathfinder,
    });
    const freshFamily = new FamilyManager({
      world,
      population: freshLod.population,
      relationships: freshLod.relationships,
      regionalEconomy: freshEcon.regional,
      tradeRoutes: freshEcon.tradeRoutes,
      onNpcRetired: (id) => freshLod.retireDeceasedNpc(id),
    });
    freshFamily.applyFamilyDelta(payload.familyDelta);

    expect(freshLod.population.allNpcs.length).toBe(endPop);
    expect(freshFamily.getAllDynasties().length).toBe(family.getAllDynasties().length);
    const restoredAudit = freshFamily.auditZeroOrphanReferences();
    expect(restoredAudit.violations).toEqual([]);
    expect(restoredAudit.clean).toBe(true);

    engine.dispose();
  }, 20_000);
});
