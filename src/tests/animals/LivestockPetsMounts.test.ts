import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SeededRNG, SimulationEngine } from '@/core';
import { AnimalSaveDeltaSchema } from '@/data/schemas/animalSchema';
import {
  AnimalManager,
  LIVESTOCK_SPECIES,
  MOUNT_SPECS,
  MOUNT_TYPES,
  PET_SPECIES,
} from '@/simulation/animals';
import { EconomySimulationManager } from '@/simulation/economy';
import { EcosystemManager } from '@/simulation/ecosystem';
import { generateWorldPopulation } from '@/simulation/population/PopulationGenerator';
import {
  loadWorldFromIndexedDB,
  saveWorldToIndexedDB,
  serializeWorldState,
} from '@/persistence/worldSerializer';
import { ChunkStreamManager, WaystoneSystem, generateMacroWorld } from '@/world';

function setupPhase6Harness(seed = 'p6-animals-seed') {
  const world = generateMacroWorld({ seed, targetSettlementCount: 64 });
  const population = generateWorldPopulation(world);
  const economy = new EconomySimulationManager({ world, population });
  economy.creditPlayerGold(10_000);
  const ecosystem = new EcosystemManager(world, 'Spring', 1);
  const animals = new AnimalManager({
    homeSettlementId: world.starterSettlementId,
    spawnPosition: world.spawnPoint,
    economy,
    seedStarters: true,
  });
  return { world, population, economy, ecosystem, animals };
}

describe('Phase 6 — Livestock Husbandry, Companion Pets & Taming, Riding Mounts, Saddlebags & Persistence', () => {
  it('supports all 8 livestock breeds, daily care, outdoor grazing vs weather, overnight yields, and Phase 4 market selling', () => {
    const { world, economy, animals } = setupPhase6Harness('p6-livestock');
    expect(LIVESTOCK_SPECIES).toHaveLength(8);

    // Purchase fantasy & standard breeds
    expect(
      animals.buyLivestock({
        species: 'ManaSlime',
        name: 'AetherBlob',
        settlementId: world.starterSettlementId,
        currentDay: 1,
      }).ok
    ).toBe(true);
    expect(
      animals.buyLivestock({
        species: 'StarlightHen',
        name: 'Lumina',
        settlementId: world.starterSettlementId,
        currentDay: 1,
      }).ok
    ).toBe(true);
    expect(
      animals.buyLivestock({
        species: 'FrostWoolYak',
        name: 'Boreal',
        settlementId: world.starterSettlementId,
        currentDay: 1,
      }).ok
    ).toBe(true);

    // Feed and pet all animals
    const feedRes = animals.livestock.feedAllAnimals();
    expect(feedRes.ok).toBe(true);
    for (const a of animals.livestock.getAllLivestock()) {
      expect(a.fedToday).toBe(true);
      const beforeAff = a.affection;
      const petRes = animals.livestock.petOrBrushAnimal(a.id);
      expect(petRes.ok).toBe(true);
      expect(a.affection).toBeGreaterThan(beforeAff);
    }

    // Run overnight pass under ArcaneMist (boosts ManaSlime!)
    const engine = new SimulationEngine({
      seed: 'p6-livestock-sim',
      clock: { initialDay: 1, initialSeason: 'Spring', initialYear: 1 },
    });
    engine.registerOvernightSystem({
      id: 'livestock-pass',
      onOvernight: ({ transition, rng }) => {
        animals.onOvernightPass({
          transition,
          yesterdayHomeWeather: 'ArcaneMist',
          rng,
        });
      },
    });

    engine.advanceDayHeadless();

    const yields = animals.livestock.getPendingYields();
    expect(yields.length).toBeGreaterThanOrEqual(4);
    const yieldLabels = new Set(yields.map((y) => y.produceLabel));
    expect(yieldLabels.has('Egg')).toBe(true);
    expect(yieldLabels.has('Milk')).toBe(true);
    expect(yieldLabels.has('ManaDew')).toBe(true);
    expect(yieldLabels.has('GoldenEgg')).toBe(true);

    // Collect morning yields straight into Phase 4 economy satchel & sell/consign!
    const collectRes = animals.collectAllLivestockYieldsToSatchel();
    expect(collectRes.ok).toBe(true);
    expect(animals.livestock.getPendingYields().length).toBe(0);

    const satchel = economy.getPlayerSatchel();
    const manaDewSlot = satchel.find((s) => s.itemKey === 'mana_dew');
    const goldenEggSlot = satchel.find((s) => s.itemKey === 'golden_egg');
    expect(manaDewSlot).toBeDefined();
    expect(goldenEggSlot).toBeDefined();

    // Sell ManaDew directly in town shop during open hours (10:00 = 600)
    const goldBeforeSale = economy.getPlayerGold();
    const sale = economy.sellItemToSettlement({
      settlementId: world.starterSettlementId,
      itemKey: 'mana_dew',
      quantity: 1,
      quality: manaDewSlot!.quality,
      minuteOfDay: 10 * 60,
    });
    expect(sale.ok).toBe(true);
    expect(economy.getPlayerGold()).toBeGreaterThan(goldBeforeSale);
  });

  it('supports all 7 companion pets, wild taming, Bond Level 1-10 progression, commands, and live gameplay abilities', () => {
    const { world, animals } = setupPhase6Harness('p6-pets');
    expect(PET_SPECIES).toHaveLength(7);

    // Adopt ArcaneWisp and verify dungeon light + mana regen bonuses
    const adoptRes = animals.adoptCompanionPet({
      species: 'ArcaneWisp',
      name: 'Lumen',
      spawnPos: world.spawnPoint,
      currentDay: 1,
    });
    expect(adoptRes.ok).toBe(true);
    const wisp = adoptRes.pet!;
    expect(wisp.bondLevel).toBe(1);

    const bonusesFollow = animals.pets.getActivePetBonuses();
    expect(bonusesFollow.dungeonLightRadiusTiles).toBeGreaterThan(0);
    expect(bonusesFollow.manaRegenPerMinute).toBeGreaterThan(0);

    // Rename & set Guard vs StayAtHome commands
    expect(animals.pets.renamePet(wisp.id, 'Starlight').ok).toBe(true);
    expect(animals.pets.getPetById(wisp.id)!.name).toBe('Starlight');
    expect(animals.pets.setPetCommand(wisp.id, 'StayAtHome').ok).toBe(true);
    expect(animals.pets.getActivePetBonuses().manaRegenPerMinute).toBe(0);
    expect(animals.pets.setPetCommand(wisp.id, 'Guard').ok).toBe(true);
    expect(animals.pets.getActivePetBonuses().combatAssistPower).toBeGreaterThan(0);

    // Feed + Pet over multiple mornings raises Bond Level smoothly
    for (let day = 1; day <= 4; day += 1) {
      animals.pets.feedPet(wisp.id, true);
      animals.pets.petCompanion(wisp.id);
      animals.pets.onOvernightPass({
        fromDay: day,
        fromSeason: 'Spring',
        fromYear: 1,
        toDay: day + 1,
        toSeason: 'Spring',
        toYear: 1,
        totalDaysElapsed: day,
        reason: 'headless',
      });
    }
    expect(wisp.bondLevel).toBeGreaterThanOrEqual(3);

    // Deterministic Wild Taming: offer favorite food until wild ForestFox joins as pet!
    const rng = new SeededRNG('tame-fox-test');
    let tamed = false;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const res = animals.tameWildCreatureWithFood({
        wildSpeciesId: 'wild_forest_fox',
        offeredItemKey: 'orchard_apple',
        customName: 'Rusty',
        spawnPos: world.spawnPoint,
        currentDay: 5,
        rng,
        kind: 'pet',
      });
      expect(res.ok).toBe(true);
      if (res.completed) {
        tamed = true;
        break;
      }
    }
    expect(tamed).toBe(true);
    const fox = animals.pets.getAllPets().find((p) => p.species === 'ForestFox' && p.origin === 'tamed_wild');
    expect(fox).toBeDefined();
    expect(fox!.name).toBe('Rusty');
  });

  it('supports all 8 mounts, speed & Mount Stamina sprint, indoor/dungeon block, Whistle Summon, Saddlebags, and Stables', () => {
    const { world, economy, animals } = setupPhase6Harness('p6-mounts');
    expect(MOUNT_TYPES).toHaveLength(8);

    // Starter horse speed vs on foot
    const footSpeed = animals.mounts.getEffectiveSpeedMultiplier({
      terrain: 'road',
      weather: 'Sunny',
      isSprinting: false,
    });
    expect(footSpeed).toBe(1);

    // Mount blocked inside building / inner dungeon!
    const blockedIndoor = animals.mounts.mountActive({
      playerPosition: world.spawnPoint,
      isInsideBuildingOrDungeon: true,
    });
    expect(blockedIndoor.ok).toBe(false);
    expect(animals.mounts.getIsMounted()).toBe(false);

    // Whistle outdoors brings mount close & allows mounting
    const whistleOut = animals.mounts.whistleSummon({
      playerPosition: world.spawnPoint,
      isInsideBuildingOrDungeon: false,
    });
    expect(whistleOut.ok).toBe(true);
    const mountOk = animals.mounts.mountActive({
      playerPosition: world.spawnPoint,
      isInsideBuildingOrDungeon: false,
    });
    expect(mountOk.ok).toBe(true);
    expect(animals.mounts.getIsMounted()).toBe(true);

    const trotSpeed = animals.mounts.getEffectiveSpeedMultiplier({
      terrain: 'road',
      weather: 'Sunny',
      isSprinting: false,
    });
    const sprintSpeed = animals.mounts.getEffectiveSpeedMultiplier({
      terrain: 'road',
      weather: 'Sunny',
      isSprinting: true,
    });
    expect(trotSpeed).toBeGreaterThan(footSpeed);
    expect(sprintSpeed).toBeGreaterThan(trotSpeed);

    // Sprinting drains Mount Stamina cleanly and recovers when resting
    const activeMount = animals.mounts.getActiveMount()!;
    const initialStamina = activeMount.stamina;
    const sprintTick = animals.mounts.tickMountStamina({
      deltaRealSeconds: 2,
      isMoving: true,
      isSprinting: true,
      weather: 'Sunny',
    });
    expect(sprintTick.usedMountStamina).toBe(true);
    expect(activeMount.stamina).toBeLessThan(initialStamina);

    // Entering building or dungeon auto-dismounts & parks safely outside
    const autoParked = animals.mounts.enforceIndoorOrDungeonSafety(true, { x: 100, y: 100 });
    expect(autoParked).toBe(true);
    expect(animals.mounts.getIsMounted()).toBe(false);
    expect(activeMount.parkedPosition).toEqual({ x: 100, y: 100 });

    // Saddlebag transfers with Player Satchel
    const wheatBefore = economy.getSatchelItemCount('wheat_grain', 'Normal');
    expect(wheatBefore).toBeGreaterThanOrEqual(2);
    const packRes = animals.transferSatchelToSaddlebag({
      mountId: activeMount.id,
      itemKey: 'wheat_grain',
      quality: 'Normal',
      quantity: 2,
    });
    expect(packRes.ok).toBe(true);
    expect(economy.getSatchelItemCount('wheat_grain', 'Normal')).toBe(wheatBefore - 2);
    expect(activeMount.saddlebag.find((s) => s.itemKey === 'wheat_grain')?.quantity).toBe(2);

    const unpackRes = animals.transferSaddlebagToSatchel({
      mountId: activeMount.id,
      itemKey: 'wheat_grain',
      quality: 'Normal',
      quantity: 1,
    });
    expect(unpackRes.ok).toBe(true);
    expect(economy.getSatchelItemCount('wheat_grain', 'Normal')).toBe(wheatBefore - 1);

    // Buy mythic WindStrider & Rent daily MountainRam (rental expires cleanly overnight!)
    const buyWind = animals.buyMountFromStable({
      type: 'WindStrider',
      name: 'Zephyr',
      outdoorPosition: world.spawnPoint,
      currentDay: 1,
    });
    expect(buyWind.ok).toBe(true);
    expect(MOUNT_SPECS.WindStrider.baseSpeedMultiplier).toBeGreaterThan(MOUNT_SPECS.FarmHorse.baseSpeedMultiplier);

    const rentRam = animals.rentDailyMountFromStable({
      type: 'MountainRam',
      outdoorPosition: world.spawnPoint,
      currentDay: 1,
    });
    expect(rentRam.ok).toBe(true);
    expect(rentRam.mount!.isRented).toBe(true);

    const overnight = animals.mounts.onOvernightPass({
      fromDay: 1,
      fromSeason: 'Spring',
      fromYear: 1,
      toDay: 2,
      toSeason: 'Spring',
      toYear: 1,
      totalDaysElapsed: 2,
      reason: 'headless',
    });
    expect(overnight.expiredRentalIds).toContain(rentRam.mount!.id);
    expect(animals.mounts.getMountById(rentRam.mount!.id)).toBeUndefined();
  });

  it('persists and restores all Phase 6 Nature, Livestock, Companion Pets, Mounts & Saddlebags cleanly via Zod & IndexedDB without data loss', async () => {
    const { world, economy, ecosystem, animals } = setupPhase6Harness('p6-save-load');
    const streamManager = new ChunkStreamManager(world);
    const waystoneSystem = new WaystoneSystem(world);

    // Mutate crops, livestock, pets, mounts & saddlebag
    const regionId = world.regions[0]!.id;
    ecosystem.flora.plantCrop({
      x: 42,
      y: 44,
      regionId,
      cropId: 'starlight_lotus',
      season: 'Spring',
      currentDay: 1,
      weather: 'Sunny',
    });
    ecosystem.flora.waterPlot(42, 44);
    animals.buyLivestock({
      species: 'StarlightHen',
      name: 'Comet',
      settlementId: world.starterSettlementId,
      currentDay: 1,
    });
    animals.adoptCompanionPet({
      species: 'BabyDrake',
      name: 'Ember',
      spawnPos: world.spawnPoint,
      currentDay: 1,
    });
    const activeMount = animals.mounts.getActiveMount()!;
    animals.transferSatchelToSaddlebag({
      mountId: activeMount.id,
      itemKey: 'wildflower_honey',
      quality: 'Silver',
      quantity: 2,
    });
    animals.mounts.feedMountForBond(activeMount.id);

    const animalDelta = AnimalSaveDeltaSchema.parse(animals.exportAnimalDelta());
    const ecosystemDelta = ecosystem.exportEcosystemDelta();

    const payload = serializeWorldState({
      slotId: 'phase6-roundtrip-slot',
      world,
      playerPosition: world.spawnPoint,
      streamManager,
      waystoneSystem,
      economyDelta: economy.exportEconomyDelta(),
      ecosystemDelta,
      animalDelta,
    });

    const dbName = 'living-world-phase6-test-db';
    await saveWorldToIndexedDB(payload, dbName);
    const loaded = await loadWorldFromIndexedDB('phase6-roundtrip-slot', dbName);

    expect(loaded).not.toBeNull();
    expect(loaded!.ecosystemDelta).toBeDefined();
    expect(loaded!.animalDelta).toBeDefined();

    // Restore into fresh instances and verify 100% fidelity
    const restoredEco = new EcosystemManager(world, 'Spring', 1);
    restoredEco.applyEcosystemDelta(loaded!.ecosystemDelta);
    expect(restoredEco.flora.getPlot(42, 44)?.cropId).toBe('starlight_lotus');
    expect(restoredEco.flora.getPlot(42, 44)?.watered).toBe(true);

    const restoredAnimals = new AnimalManager({
      homeSettlementId: world.starterSettlementId,
      spawnPosition: world.spawnPoint,
      economy,
      seedStarters: false,
    });
    restoredAnimals.applyAnimalDelta(loaded!.animalDelta);

    expect(restoredAnimals.livestock.getAllLivestock().some((a) => a.name === 'Comet')).toBe(true);
    expect(restoredAnimals.pets.getAllPets().some((p) => p.name === 'Ember' && p.species === 'BabyDrake')).toBe(true);
    const restoredMount = restoredAnimals.mounts.getMountById(activeMount.id)!;
    expect(restoredMount.saddlebag.find((s) => s.itemKey === 'wildflower_honey')?.quantity).toBe(2);
    expect(restoredMount.fedToday).toBe(true);
  });
});
