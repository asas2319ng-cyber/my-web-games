import { describe, expect, it } from 'vitest';
import { Season, SeededRNG, SimulationEngine } from '@/core';
import { ChunkStreamManager, generateMacroWorld } from '@/world';
import {
  LodSimulationManager,
  NpcRosterDescriptor,
} from '@/simulation';

describe('Phase 3 — Massive Layered Dialogue Engine Diversity & 5-Day Anti-Repeat', () => {
  it('generates 20 clearly distinct voiced dialogues across 20 NPCs of varied occupations, races, personalities, and weather', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const engine = new SimulationEngine({ seed: 'dialogue-diversity-20' });

    // Pick 20 NPCs with distinct occupations across diverse races
    const selected: NpcRosterDescriptor[] = [];
    const seenOccs = new Set<string>();
    for (const npc of lod.population.allNpcs) {
      if (npc.lifeStage === 'Infant' || npc.lifeStage === 'Child') continue;
      if (!seenOccs.has(npc.occupationId)) {
        seenOccs.add(npc.occupationId);
        selected.push(npc);
        if (selected.length === 20) break;
      }
    }
    expect(selected.length).toBe(20);

    const weatherCycle = [
      'Sunlit Dew Morning',
      'Soft Petal Drizzle',
      'Golden Clear Sky',
      'Distant Thunderheads',
      'Crisp Amber Wind',
      'Silver Snow Flurries',
    ];
    const seasonCycle: readonly Season[] = ['Spring', 'Summer', 'Autumn', 'Winter'];

    const openingTexts = new Set<string>();
    const dailyChatTexts = new Set<string>();
    const voiceRegistersSeen = new Set<string>();
    const rng = new SeededRNG('dialogue-20-npcs-rng');

    selected.forEach((npc, idx) => {
      const clockSnap = {
        ...engine.clock.getSnapshot(),
        season: seasonCycle[idx % seasonCycle.length]!,
        minuteOfDay: 360 + (idx % 5) * 240,
      };
      const weather = weatherCycle[idx % weatherCycle.length]!;
      const tomorrowWeather = weatherCycle[(idx + 1) % weatherCycle.length]!;

      const opening = lod.converseWithNpc({
        npcId: npc.id,
        topic: 'opening',
        clock: clockSnap,
        weather,
        tomorrowWeather,
        rng,
      });
      const daily = lod.converseWithNpc({
        npcId: npc.id,
        topic: 'daily_chat',
        clock: clockSnap,
        weather,
        tomorrowWeather,
        rng,
      });

      expect(opening).not.toBeNull();
      expect(daily).not.toBeNull();
      openingTexts.add(opening!.turn.text);
      dailyChatTexts.add(daily!.turn.text);
      voiceRegistersSeen.add(opening!.turn.voiceRegister);
    });

    // All 20 NPCs must produce 20 completely unique opening lines and 20 unique daily craft chats
    expect(openingTexts.size).toBe(20);
    expect(dailyChatTexts.size).toBe(20);
    // Multiple distinct Compositional Voice Matrix registers represented
    expect(voiceRegistersSeen.size).toBeGreaterThanOrEqual(5);

    engine.dispose();
  });

  it('guarantees zero repeated opening dialogue templates for the same NPC across 5 consecutive in-game days and supports all 6 Multi-Turn topics', () => {
    const world = generateMacroWorld({
      seed: 'dialogue-antirepeat-v3',
      targetSettlementCount: 64,
    });
    const stream = new ChunkStreamManager(world);
    stream.ensureSightRingLoaded(world.spawnPoint.x, world.spawnPoint.y, {
      widthTiles: 44,
      heightTiles: 26,
    });
    const lod = new LodSimulationManager(world, stream);
    const engine = new SimulationEngine({ seed: 'dialogue-antirepeat-v3' });
    const npc = lod.getNearbyNpcs(world.spawnPoint, 10)[0]!;
    const rng = new SeededRNG('antirepeat-5days');

    const seenOpeningIds = new Set<string>();
    const seenOpeningTexts = new Set<string>();

    // Converse across 5 consecutive in-game days with overnight passes between each day
    for (let dayIndex = 0; dayIndex < 5; dayIndex += 1) {
      const snap = engine.clock.getSnapshot();
      const res = lod.converseWithNpc({
        npcId: npc.id,
        topic: 'opening',
        clock: snap,
        weather: dayIndex % 2 === 0 ? 'Sunlit Dew Morning' : 'Soft Petal Drizzle',
        tomorrowWeather: 'Gentle Blossom Breeze',
        rng,
      });
      expect(res).not.toBeNull();
      // Extract the greeting opener ID (3rd segment in dialogueId) and full text
      const openerKey = res!.turn.dialogueId.split('|')[2] ?? res!.turn.dialogueId;
      expect(seenOpeningIds.has(openerKey)).toBe(false);
      seenOpeningIds.add(openerKey);
      seenOpeningTexts.add(res!.turn.text);

      // Advance 1 day overnight
      const prevSnap = engine.clock.getSnapshot();
      const nextSnap = engine.advanceDayHeadless();
      lod.onOvernightPass(
        {
          fromDay: prevSnap.day,
          fromSeason: prevSnap.season,
          fromYear: prevSnap.year,
          toDay: nextSnap.day,
          toSeason: nextSnap.season,
          toYear: nextSnap.year,
          totalDaysElapsed: nextSnap.totalDaysElapsed,
          reason: 'headless',
        },
        rng.fork(`night:${dayIndex}`),
        world.spawnPoint
      );
    }

    expect(seenOpeningIds.size).toBe(5);
    expect(seenOpeningTexts.size).toBe(5);

    // Exercise ALL 6 Multi-Turn Topic Tree branches + Farewell
    const topics = [
      'daily_chat',
      'local_rumors',
      'lore_history',
      'ask_about_others',
      'personal_request',
      'apprenticeship',
      'farewell',
    ] as const;

    const topicOutputs = new Set<string>();
    for (const topic of topics) {
      const turnRes = lod.converseWithNpc({
        npcId: npc.id,
        topic,
        clock: engine.clock.getSnapshot(),
        weather: 'Golden Clear Sky',
        tomorrowWeather: 'Warm Meadow Sun',
        recentChronicleRumor: 'Caravan arrived with northern mithril.',
        rng,
      });
      expect(turnRes).not.toBeNull();
      expect(turnRes!.turn.text.length).toBeGreaterThan(25);
      topicOutputs.add(turnRes!.turn.text);
    }
    expect(topicOutputs.size).toBe(topics.length);

    engine.dispose();
  });
});
