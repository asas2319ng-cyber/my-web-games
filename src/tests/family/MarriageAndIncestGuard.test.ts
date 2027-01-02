import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import { ChunkStreamManager, generateMacroWorld } from '@/world';
import {
  EconomySimulationManager,
  FamilyManager,
  LodSimulationManager,
  checkIncestGuard,
  deliverNewbornChild,
  evaluateNpcMarriageEligibility,
  executeNpcMarriage,
} from '@/simulation';

describe('Phase 5 — Marriage System, Incest Guard & Player Courtship Foundation', () => {
  function createWorldHarness(seed: string) {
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
    return { world, stream, lod, economy, family };
  }

  it('enforces Romance/Trust/Friendship thresholds and unites dynasties & households upon wedding', () => {
    const { world, lod, family } = createWorldHarness('phase5-marriage-thresholds-v3');
    const ctx = family.getContext();

    // Pick two unrelated unmarried adults in the starter settlement from different birth dynasties
    const starterRoster = lod.population.rosterBySettlement.get(world.starterSettlementId)!;
    const candidates = starterRoster.npcIds
      .map((id) => family.getMemberRecord(id)!)
      .filter((m) => m !== undefined && m.lifeStage === 'Adult' && m.spouseId === null);

    const partnerA = candidates[0]!;
    const partnerB = candidates.find(
      (c) =>
        c.npcId !== partnerA.npcId &&
        c.birthFamilyId !== partnerA.birthFamilyId &&
        Math.abs(c.socialClass - partnerA.socialClass) <= 2 &&
        !checkIncestGuard(ctx.members, partnerA.npcId, c.npcId).closelyRelated
    )!;
    expect(partnerA).toBeDefined();
    expect(partnerB).toBeDefined();

    // Before courtship, marriage is rejected for insufficient romance
    const preCheck = evaluateNpcMarriageEligibility(ctx, partnerA.npcId, partnerB.npcId);
    expect(preCheck.eligible).toBe(false);

    // Raise Romance, Trust & Friendship past thresholds
    lod.relationships.applyNpcToNpcInteraction({
      npcAId: partnerA.npcId,
      npcBId: partnerB.npcId,
      delta: { friendship: 75, trust: 70, respect: 60, romance: 82, rivalry: -50 },
      currentTotalDay: 5,
    });

    const eligibleCheck = evaluateNpcMarriageEligibility(ctx, partnerA.npcId, partnerB.npcId);
    expect(eligibleCheck.eligible).toBe(true);

    const wedResult = executeNpcMarriage({
      ctx,
      npcAId: partnerA.npcId,
      npcBId: partnerB.npcId,
      day: 6,
      season: 'Spring',
      year: 1,
      totalDaysElapsed: 5,
      rng: new SeededRNG('wedding-rng'),
    });
    expect(wedResult.ok).toBe(true);
    expect(partnerA.spouseId).toBe(partnerB.npcId);
    expect(partnerB.spouseId).toBe(partnerA.npcId);
    expect(partnerA.currentFamilyId).toBe(partnerB.currentFamilyId);
    expect(partnerA.householdId).toBe(partnerB.householdId);
    expect(partnerA.familyName).toBe(partnerB.familyName);

    const sharedHousehold = family.getHousehold(partnerA.householdId!)!;
    expect(sharedHousehold.memberIds).toContain(partnerA.npcId);
    expect(sharedHousehold.memberIds).toContain(partnerB.npcId);

    const edgeAB = lod.relationships.getNpcToNpcEdge(partnerA.npcId, partnerB.npcId);
    expect(edgeAB.tags).toContain('Partner');
    expect(edgeAB.tags).toContain('Family');
    expect(family.auditZeroOrphanReferences().clean).toBe(true);
  });

  it('strictly blocks self, parent-child, sibling, aunt/uncle, and first-cousin unions via Incest Guard', () => {
    const { world, lod, family } = createWorldHarness('phase5-incest-guard-v3');
    const ctx = family.getContext();
    const rng = new SeededRNG('incest-guard-test');

    const adults = lod.population.allNpcs
      .map((n) => family.getMemberRecord(n.id)!)
      .filter((m) => m !== undefined && m.lifeStage === 'Adult' && m.spouseId === null);

    // Find 4 completely unrelated adults (2 founding couples -> 2 children -> cousins)
    const distinct: typeof adults = [];
    for (const a of adults) {
      if (
        distinct.every(
          (prev) =>
            prev.birthFamilyId !== a.birthFamilyId &&
            prev.homeSettlementId === world.starterSettlementId &&
            !checkIncestGuard(ctx.members, prev.npcId, a.npcId).closelyRelated
        )
      ) {
        if (a.homeSettlementId === world.starterSettlementId) {
          distinct.push(a);
        }
      }
      if (distinct.length >= 4) break;
    }
    // Fallback to any settlement if starter lacks 4 distinct single adults
    if (distinct.length < 4) {
      for (const a of adults) {
        if (
          distinct.every(
            (prev) =>
              prev.birthFamilyId !== a.birthFamilyId &&
              !checkIncestGuard(ctx.members, prev.npcId, a.npcId).closelyRelated
          )
        ) {
          distinct.push(a);
        }
        if (distinct.length >= 4) break;
      }
    }
    expect(distinct.length).toBeGreaterThanOrEqual(4);

    const [p1, p2, ext1, ext2] = distinct as [
      (typeof distinct)[number],
      (typeof distinct)[number],
      (typeof distinct)[number],
      (typeof distinct)[number],
    ];

    const transition = {
      fromDay: 1,
      fromSeason: 'Spring' as const,
      fromYear: 1,
      toDay: 2,
      toSeason: 'Spring' as const,
      toYear: 1,
      totalDaysElapsed: 1,
      reason: 'sleep' as const,
    };

    // Couple 1 marries and has two children (sibA, sibB)
    expect(
      executeNpcMarriage({
        ctx,
        npcAId: p1.npcId,
        npcBId: p2.npcId,
        day: 2,
        season: 'Spring',
        year: 1,
        totalDaysElapsed: 1,
        rng,
        skipThresholdCheck: true,
      }).ok
    ).toBe(true);

    const sibA = deliverNewbornChild({
      ctx,
      parentAId: p1.npcId,
      parentBId: p2.npcId,
      transition,
      rng: rng.fork('sibA'),
    })!;
    const sibB = deliverNewbornChild({
      ctx,
      parentAId: p1.npcId,
      parentBId: p2.npcId,
      transition,
      rng: rng.fork('sibB'),
    })!;
    expect(sibA).toBeDefined();
    expect(sibB).toBeDefined();

    // Age sibA & sibB to adulthood to test adult marriage guard directly
    sibA.ageYears = 24;
    sibA.lifeStage = 'Adult';
    lod.population.npcById.get(sibA.npcId)!.ageYears = 24;
    lod.population.npcById.get(sibA.npcId)!.lifeStage = 'Adult';
    sibB.ageYears = 22;
    sibB.lifeStage = 'Adult';
    lod.population.npcById.get(sibB.npcId)!.ageYears = 22;
    lod.population.npcById.get(sibB.npcId)!.lifeStage = 'Adult';

    // Self, Parent-Child, Sibling checks
    expect(checkIncestGuard(ctx.members, p1.npcId, p1.npcId).closelyRelated).toBe(true);
    expect(checkIncestGuard(ctx.members, p1.npcId, sibA.npcId).closelyRelated).toBe(true);
    expect(checkIncestGuard(ctx.members, sibA.npcId, sibB.npcId)).toEqual({
      closelyRelated: true,
      relationDegree: 'sibling',
    });

    // Even with skipThresholdCheck=true, executeNpcMarriage MUST refuse sibling marriage!
    const blockedSibWedding = executeNpcMarriage({
      ctx,
      npcAId: sibA.npcId,
      npcBId: sibB.npcId,
      day: 3,
      season: 'Spring',
      year: 20,
      totalDaysElapsed: 2000,
      rng,
      skipThresholdCheck: true,
    });
    expect(blockedSibWedding.ok).toBe(false);

    // SibA marries ext1 and bears cousinA; SibB marries ext2 and bears cousinB
    expect(
      executeNpcMarriage({
        ctx,
        npcAId: sibA.npcId,
        npcBId: ext1.npcId,
        day: 4,
        season: 'Spring',
        year: 20,
        totalDaysElapsed: 2001,
        rng,
        skipThresholdCheck: true,
      }).ok
    ).toBe(true);
    expect(
      executeNpcMarriage({
        ctx,
        npcAId: sibB.npcId,
        npcBId: ext2.npcId,
        day: 4,
        season: 'Spring',
        year: 20,
        totalDaysElapsed: 2001,
        rng,
        skipThresholdCheck: true,
      }).ok
    ).toBe(true);

    const cousinA = deliverNewbornChild({
      ctx,
      parentAId: sibA.npcId,
      parentBId: ext1.npcId,
      transition,
      rng: rng.fork('cousinA'),
    })!;
    const cousinB = deliverNewbornChild({
      ctx,
      parentAId: sibB.npcId,
      parentBId: ext2.npcId,
      transition,
      rng: rng.fork('cousinB'),
    })!;

    // Grandparent-Grandchild, Aunt/Uncle-Niece/Nephew, and First Cousins MUST be blocked!
    expect(checkIncestGuard(ctx.members, p1.npcId, cousinA.npcId).closelyRelated).toBe(true);
    expect(checkIncestGuard(ctx.members, sibB.npcId, cousinA.npcId)).toEqual({
      closelyRelated: true,
      relationDegree: 'aunt_uncle_niece_nephew',
    });
    expect(checkIncestGuard(ctx.members, cousinA.npcId, cousinB.npcId)).toEqual({
      closelyRelated: true,
      relationDegree: 'first_cousin',
    });
    expect(family.auditZeroOrphanReferences().clean).toBe(true);
  });

  it('supports Phase 10 Player courtship and marriage proposal gates cleanly', () => {
    const { world, lod, family } = createWorldHarness('phase5-player-romance-v3');
    const engine = new SimulationEngine({ seed: 'phase5-player-romance-v3' });
    const clock = engine.clock.getSnapshot();

    const target = lod.population.rosterBySettlement
      .get(world.starterSettlementId)!
      .npcIds.map((id) => family.getMemberRecord(id)!)
      .find((m) => m !== undefined && m.lifeStage === 'Adult' && m.spouseId === null)!;
    expect(target).toBeDefined();

    // 1. Rejected at neutral relationship
    expect(family.beginCourtshipWithNpc(target.npcId, clock).ok).toBe(false);
    expect(family.proposeMarriageToNpc(target.npcId, clock, 'Hearthbound').ok).toBe(false);

    // 2. Build Heart Tier 6+ for courtship
    lod.relationships.applyPlayerInteraction(
      target.npcId,
      { friendship: 70, trust: 65, respect: 60, romance: 40 },
      clock.totalDaysElapsed
    );
    const courtRes = family.beginCourtshipWithNpc(target.npcId, clock);
    expect(courtRes.ok).toBe(true);
    expect(family.getPlayerCourtshipState().courtingNpcIds).toContain(target.npcId);

    // 3. Build Heart Tier 8+ & Romance 75+ for wedding proposal
    lod.relationships.applyPlayerInteraction(
      target.npcId,
      { friendship: 25, trust: 25, respect: 20, romance: 55 },
      clock.totalDaysElapsed
    );
    const wedRes = family.proposeMarriageToNpc(target.npcId, clock, 'Hearthbound');
    expect(wedRes.ok).toBe(true);
    expect(family.getPlayerCourtshipState().spouseNpcId).toBe(target.npcId);
    expect(target.spouseId).toBe('player');

    const tree = family.getFamilyTreeSnapshot(target.npcId)!;
    expect(tree.household?.includesPlayer).toBe(true);
    expect(family.auditZeroOrphanReferences().clean).toBe(true);

    engine.dispose();
  });
});
