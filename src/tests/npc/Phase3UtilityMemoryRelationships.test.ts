import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import { ChunkStreamManager, generateMacroWorld } from '@/world';
import {
  LodSimulationManager,
  MAX_SHORT_TERM_MEMORIES,
  PLAYER_SUBJECT_ID,
  consolidateNpcMemoriesOvernight,
  evaluateScheduleSlot,
  evaluateUtilityDecision,
  isNpcChildOrInfant,
  recordNpcMemory,
} from '@/simulation';

describe('Phase 3 — Personality, Utility AI, Two-Tier Memory & Relationships', () => {
  it('evaluates Utility AI from Needs + Personality + Schedule + Emotion and enforces Hysteresis stability', () => {
    const world = generateMacroWorld({
      seed: 'phase3-utility-ai-test',
      targetSettlementCount: 64,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const adult = lod.population.allNpcs.find(
      (n) => n.occupationId === 'Farmer' && n.lifeStage === 'Adult'
    )!;
    expect(adult).toBeDefined();

    const middaySlot = evaluateScheduleSlot(adult, 11 * 60);

    // 1. Healthy adult during work shift prioritizes work_duty
    adult.needs.energy = 85;
    adult.needs.hunger = 85;
    adult.needs.social = 75;
    const healthyDecision = evaluateUtilityDecision({
      occupationId: adult.occupationId,
      isChildOrInfant: isNpcChildOrInfant(adult),
      needs: adult.needs,
      personality: adult.personality,
      emotions: adult.emotions,
      goals: adult.goals,
      scheduleSlot: middaySlot,
      minuteOfDay: 11 * 60,
      currentAction: null,
      currentActionStartedMinute: 10 * 60,
    });
    expect(healthyDecision.action).toBe('work_duty');

    // 2. Hysteresis prevents thrashing during minimum dwell window when socialize slightly outscores work_duty
    adult.needs.social = 2;
    adult.needs.energy = 62;
    const lockedDecision = evaluateUtilityDecision({
      occupationId: adult.occupationId,
      isChildOrInfant: false,
      needs: adult.needs,
      personality: { ...adult.personality, sociability: 98, discipline: 20, ambition: 25 },
      emotions: { ...adult.emotions, joy: 85, stress: 10, fear: 0 },
      goals: adult.goals,
      scheduleSlot: middaySlot,
      minuteOfDay: 11 * 60 + 8, // Only 8 mins into action (< 20 min dwell)
      currentAction: 'work_duty',
      currentActionStartedMinute: 11 * 60,
    });
    expect(lockedDecision.scores.socialize).toBeGreaterThan(lockedDecision.scores.work_duty);
    expect(lockedDecision.action).toBe('work_duty');
    expect(lockedDecision.retainedByHysteresis).toBe(true);

    // 3. Urgent starvation overrides hysteresis immediately -> eat_meal
    adult.needs.hunger = 8;
    const starvingDecision = evaluateUtilityDecision({
      occupationId: adult.occupationId,
      isChildOrInfant: false,
      needs: adult.needs,
      personality: adult.personality,
      emotions: adult.emotions,
      goals: adult.goals,
      scheduleSlot: middaySlot,
      minuteOfDay: 11 * 60 + 9,
      currentAction: 'work_duty',
      currentActionStartedMinute: 11 * 60,
    });
    expect(starvingDecision.action).toBe('eat_meal');
    expect(starvingDecision.retainedByHysteresis).toBe(false);
  });

  it('caps Short-Term Memory, decays trivial entries overnight, and promotes high-importance events to Long-Term Memory', () => {
    const world = generateMacroWorld({
      seed: 'phase3-memory-consolidation',
      targetSettlementCount: 64,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const npc = lod.population.allNpcs[0]!;
    const initialLongCount = npc.memory.longTerm.length;

    // Record 30 trivial short-term memories -> strictly capped at MAX_SHORT_TERM_MEMORIES (25)
    for (let i = 0; i < 30; i += 1) {
      recordNpcMemory(
        npc.memory,
        npc.id,
        {
          day: 1,
          season: 'Spring',
          year: 1,
          totalDayStamp: 0,
          category: 'rumor',
          summary: `Heard minor passing remark #${i + 1}.`,
          subjectId: 'town',
          importance: 2,
          emotionalValence: 5,
          emotionTag: 'contentment',
          decayDays: 1,
        },
        npc.emotions
      );
    }
    expect(npc.memory.shortTerm.length).toBeLessThanOrEqual(MAX_SHORT_TERM_MEMORIES);

    // Record a high-salience hero rescue / loved gift memory (importance 9)
    recordNpcMemory(
      npc.memory,
      npc.id,
      {
        day: 1,
        season: 'Spring',
        year: 1,
        totalDayStamp: 0,
        category: 'combat_aid',
        summary: 'The traveler shielded me from wild wolves near the south bridge!',
        subjectId: PLAYER_SUBJECT_ID,
        importance: 9,
        emotionalValence: 90,
        emotionTag: 'joy',
        decayDays: 4,
      },
      npc.emotions
    );

    const report = consolidateNpcMemoriesOvernight(
      npc.memory,
      npc.emotions,
      npc.personality,
      {
        fromDay: 1,
        fromSeason: 'Spring',
        fromYear: 1,
        toDay: 2,
        toSeason: 'Spring',
        toYear: 1,
        totalDaysElapsed: 1,
        reason: 'sleep',
      }
    );

    expect(report.promotedCount).toBeGreaterThanOrEqual(1);
    expect(report.decayedCount).toBeGreaterThanOrEqual(20);
    expect(npc.memory.longTerm.length).toBe(initialLongCount + 1);
    expect(
      npc.memory.longTerm.some((m) => m.summary.includes('shielded me from wild wolves'))
    ).toBe(true);
    // Trivial 1-day memories decayed cleanly
    expect(npc.memory.shortTerm.every((m) => m.decayDaysRemaining > 0)).toBe(true);
  });

  it('tracks 5 Relationship axes, Heart Tiers (0-10), Tags, Gift Tastes, Overnight Promotion & Multi-Tier Reputation', () => {
    const world = generateMacroWorld({
      seed: 'phase3-relationships-rep',
      targetSettlementCount: 64,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const engine = new SimulationEngine({ seed: 'phase3-relationships-rep' });

    const targetNpc = lod.getNearbyNpcs(world.spawnPoint, 10)[0]!;
    expect(targetNpc).toBeDefined();

    // Verify seeded village social circle exists
    const circle = lod.getNpcSocialCircleDetails(targetNpc.id);
    expect(circle.length).toBeGreaterThan(0);

    // Give a LOVED gift -> jumps friendship, trust, heart tier, village + kingdom reputation, and logs salient memory
    const lovedItem = targetNpc.tastes.lovedItems[0]!;
    const giftRng = new SeededRNG('gift-test-rng');
    const lovedOutcome = lod.giveGiftToNpc({
      npcId: targetNpc.id,
      itemName: lovedItem,
      clock: engine.clock.getSnapshot(),
      weather: 'Sunlit Dew Morning',
      tomorrowWeather: 'Gentle Blossom Breeze',
      rng: giftRng,
    });

    expect(lovedOutcome).not.toBeNull();
    expect(lovedOutcome?.giftResult.reactionTier).toBe('loved');
    expect(lovedOutcome?.giftResult.relationship.edge.friendship).toBeGreaterThan(10);
    expect(lovedOutcome?.giftResult.relationship.edge.heartTier).toBeGreaterThanOrEqual(1);
    expect(lod.reputation.getSettlementReputation(targetNpc.homeSettlementId)).toBeGreaterThan(0);
    expect(lod.reputation.getKingdomReputation()).toBeGreaterThan(0);

    // Run overnight pass -> loved gift memory promotes into Long-Term Memory!
    const overnightReport = lod.onOvernightPass(
      {
        fromDay: 1,
        fromSeason: 'Spring',
        fromYear: 1,
        toDay: 2,
        toSeason: 'Spring',
        toYear: 1,
        totalDaysElapsed: 1,
        reason: 'sleep',
      },
      new SeededRNG('overnight-gift'),
      world.spawnPoint
    );
    expect(overnightReport.memoriesPromoted).toBeGreaterThanOrEqual(1);
    expect(
      targetNpc.memory.longTerm.some((m) => m.summary.includes(lovedItem))
    ).toBe(true);

    // Give a DISLIKED gift -> reduces friendship & adds rivalry
    const beforeDislikeFriend = lod.relationships.getPlayerRelationship(targetNpc.id).friendship;
    const dislikedItem = targetNpc.tastes.dislikedItems[0]!;
    const dislikedOutcome = lod.giveGiftToNpc({
      npcId: targetNpc.id,
      itemName: dislikedItem,
      clock: engine.clock.getSnapshot(),
      weather: 'Soft Petal Drizzle',
      tomorrowWeather: 'Sunlit Dew Morning',
      rng: giftRng,
    });
    expect(dislikedOutcome?.giftResult.reactionTier).toBe('disliked');
    expect(dislikedOutcome!.giftResult.relationship.edge.friendship).toBeLessThan(beforeDislikeFriend);
    expect(dislikedOutcome!.giftResult.relationship.edge.rivalry).toBeGreaterThan(0);

    engine.dispose();
  });
});
