import { describe, expect, it } from 'vitest';
import { LIFE_STAGES, RACE_IDS } from '@/data/definitions/races';
import { OCCUPATION_IDS } from '@/data/definitions/occupations';
import { NpcRosterDescriptorSchema } from '@/data/schemas/populationSchema';
import { generateMacroWorld } from '@/world';
import { generateWorldPopulation } from '@/simulation';

describe('PopulationGenerator — 6 Races & 47 Specialized Occupations', () => {
  it('generates 100% deterministic world population of 2,000+ NPCs covering all 6 races, 5 life stages, and 47 occupations', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });

    const popA = generateWorldPopulation(world);
    const popB = generateWorldPopulation(world);

    expect(popA.allNpcs.length).toBeGreaterThanOrEqual(2000);
    expect(popA.allNpcs.length).toBe(popB.allNpcs.length);
    expect(popA.allNpcs.slice(0, 25)).toEqual(popB.allNpcs.slice(0, 25));

    // All 6 canonical races must be present
    for (const raceId of RACE_IDS) {
      expect(popA.worldRaceCounts[raceId]).toBeGreaterThan(50);
    }

    // All 47 specialized occupations (35+ required) must be present across the world
    expect(OCCUPATION_IDS.length).toBeGreaterThanOrEqual(35);
    for (const occupationId of OCCUPATION_IDS) {
      expect(popA.worldOccupationCounts[occupationId]).toBeGreaterThan(0);
    }

    // All 5 life stages (Infant, Child, Youth, Adult, Elder) must exist
    const presentStages = new Set(popA.allNpcs.map((n) => n.lifeStage));
    for (const stage of LIFE_STAGES) {
      expect(presentStages.has(stage)).toBe(true);
    }

    // High visual appearance diversity so villagers do not look identical
    const uniqueAppearances = new Set(popA.allNpcs.map((n) => n.appearance.code));
    expect(uniqueAppearances.size).toBeGreaterThan(Math.floor(popA.allNpcs.length * 0.65));

    // Validate sample descriptors strictly against Zod schema
    for (const npc of popA.allNpcs.slice(0, 120)) {
      expect(() => NpcRosterDescriptorSchema.parse(npc)).not.toThrow();
    }
  });

  it('matches settlement occupation profiles, enforces unique civic role caps, and binds valid homes & workplaces', () => {
    const world = generateMacroWorld({
      seed: 'living-world-v3-hearth',
      targetSettlementCount: 78,
    });
    const population = generateWorldPopulation(world);

    for (const settlement of world.settlements) {
      const roster = population.rosterBySettlement.get(settlement.id);
      expect(roster).toBeDefined();
      if (roster === undefined) continue;

      const locationIds = new Set(settlement.locations.map((l) => l.id));
      const settlementNpcs = roster.npcIds
        .map((id) => population.npcById.get(id))
        .filter((n) => n !== undefined);

      expect(settlementNpcs.length).toBeGreaterThanOrEqual(18);

      // Unique civic role caps per settlement
      const elderCount = roster.occupationCounts.VillageElder ?? 0;
      const innkeeperCount = roster.occupationCounts.Innkeeper ?? 0;
      const receptionistCount = roster.occupationCounts.GuildReceptionist ?? 0;
      const royaltyCount = roster.occupationCounts.Royalty ?? 0;

      expect(elderCount).toBe(1);
      expect(innkeeperCount).toBe(1);
      expect(receptionistCount).toBeLessThanOrEqual(settlement.hasGuildHall ? 1 : 0);

      if (settlement.type === 'RoyalCapital') {
        expect(royaltyCount).toBeGreaterThanOrEqual(1);
        expect(roster.occupationCounts.Knight ?? 0).toBeGreaterThanOrEqual(2);
        expect(roster.occupationCounts.Banker ?? 0).toBeGreaterThanOrEqual(1);
        expect(roster.occupationCounts.TowerMage ?? 0).toBeGreaterThanOrEqual(1);
        expect(receptionistCount).toBe(1);
      } else {
        expect(royaltyCount).toBe(0);
      }

      if (settlement.type === 'FishingHamlet') {
        expect(roster.occupationCounts.Fisher ?? 0).toBeGreaterThanOrEqual(2);
        expect(roster.occupationCounts.Carpenter ?? 0).toBeGreaterThanOrEqual(1);
      } else if (settlement.type === 'MiningOutpost') {
        expect(roster.occupationCounts.Miner ?? 0).toBeGreaterThanOrEqual(2);
        expect(roster.occupationCounts.Blacksmith ?? 0).toBeGreaterThanOrEqual(1);
        expect(roster.occupationCounts.Stablemaster ?? 0).toBe(1);
      } else if (settlement.type === 'FarmingVillage') {
        expect(roster.occupationCounts.Farmer ?? 0).toBeGreaterThanOrEqual(2);
        expect(roster.occupationCounts.Baker ?? 0).toBeGreaterThanOrEqual(1);
      } else if (settlement.type === 'MageEnclave') {
        expect(roster.occupationCounts.TowerMage ?? 0).toBeGreaterThanOrEqual(2);
        expect(roster.occupationCounts.Alchemist ?? 0).toBeGreaterThanOrEqual(1);
      }

      // Every NPC must bind to real homeLocationId and workplaceLocationId in their settlement
      for (const npc of settlementNpcs) {
        expect(npc.homeSettlementId).toBe(settlement.id);
        expect(locationIds.has(npc.homeLocationId)).toBe(true);
        expect(locationIds.has(npc.workplaceLocationId)).toBe(true);
        expect(npc.equipment.length).toBeGreaterThan(0);
      }
    }
  });
});
