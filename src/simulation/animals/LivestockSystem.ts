import {
  AnimalId,
  OvernightPassPayload,
  Season,
  SeededRNG,
  SettlementId,
  createAnimalId,
} from '@/core';
import { ItemQuality } from '@/data/definitions/items';
import { WEATHER_SPECS, WeatherType } from '@/simulation/ecosystem/WeatherSystem';

export const LIVESTOCK_SPECIES = [
  'Chicken',
  'Duck',
  'Cow',
  'Sheep',
  'Goat',
  'ManaSlime',
  'FrostWoolYak',
  'StarlightHen',
] as const;

export type LivestockSpecies = (typeof LIVESTOCK_SPECIES)[number];

export type LivestockHousingKind = 'Coop' | 'Barn' | 'ArcanePen';

export type LivestockProduceLabel = 'Egg' | 'Milk' | 'Wool' | 'ManaDew' | 'GoldenEgg';

export interface LivestockSpeciesSpec {
  readonly species: LivestockSpecies;
  readonly displayName: string;
  readonly housing: LivestockHousingKind;
  readonly isFantasy: boolean;
  readonly coldHardy: boolean;
  readonly arcaneAffinity: boolean;
  readonly purchasePriceGold: number;
  readonly dailyHayUnits: number;
  readonly produceLabel: LivestockProduceLabel;
  readonly produceItemKey: 'farm_eggs' | 'fresh_milk' | 'raw_wool' | 'mana_dew' | 'golden_egg';
  readonly yieldIntervalDays: number;
  readonly baseYieldQty: number;
  readonly description: string;
}

export const LIVESTOCK_SPECS: Readonly<Record<LivestockSpecies, LivestockSpeciesSpec>> = {
  Chicken: {
    species: 'Chicken',
    displayName: 'Homestead Chicken',
    housing: 'Coop',
    isFantasy: false,
    coldHardy: false,
    arcaneAffinity: false,
    purchasePriceGold: 85,
    dailyHayUnits: 1,
    produceLabel: 'Egg',
    produceItemKey: 'farm_eggs',
    yieldIntervalDays: 1,
    baseYieldQty: 1,
    description: 'Reliable coop hen laying fresh speckled eggs every morning when fed and cozy.',
  },
  Duck: {
    species: 'Duck',
    displayName: 'Meadow Pond Duck',
    housing: 'Coop',
    isFantasy: false,
    coldHardy: false,
    arcaneAffinity: false,
    purchasePriceGold: 115,
    dailyHayUnits: 1,
    produceLabel: 'Egg',
    produceItemKey: 'farm_eggs',
    yieldIntervalDays: 1,
    baseYieldQty: 1,
    description: 'Cheerful waterfowl fond of wet meadows; produces rich culinary eggs with high Silver+ quality.',
  },
  Cow: {
    species: 'Cow',
    displayName: 'Greenvale Dairy Cow',
    housing: 'Barn',
    isFantasy: false,
    coldHardy: false,
    arcaneAffinity: false,
    purchasePriceGold: 220,
    dailyHayUnits: 2,
    produceLabel: 'Milk',
    produceItemKey: 'fresh_milk',
    yieldIntervalDays: 1,
    baseYieldQty: 2,
    description: 'Gentle barn cow providing creamy daily milk ready for markets or cheesemaking.',
  },
  Sheep: {
    species: 'Sheep',
    displayName: 'Highland Wool Sheep',
    housing: 'Barn',
    isFantasy: false,
    coldHardy: true,
    arcaneAffinity: false,
    purchasePriceGold: 190,
    dailyHayUnits: 2,
    produceLabel: 'Wool',
    produceItemKey: 'raw_wool',
    yieldIntervalDays: 2,
    baseYieldQty: 2,
    description: 'Fluffy pasture grazer growing soft highland fleece every two well-tended mornings.',
  },
  Goat: {
    species: 'Goat',
    displayName: 'Crag Dairy Goat',
    housing: 'Barn',
    isFantasy: false,
    coldHardy: true,
    arcaneAffinity: false,
    purchasePriceGold: 175,
    dailyHayUnits: 1,
    produceLabel: 'Milk',
    produceItemKey: 'fresh_milk',
    yieldIntervalDays: 1,
    baseYieldQty: 1,
    description: 'Hardy nimble goat needing less hay and producing artisan-grade milk.',
  },
  ManaSlime: {
    species: 'ManaSlime',
    displayName: 'Domestic Mana Slime',
    housing: 'ArcanePen',
    isFantasy: true,
    coldHardy: true,
    arcaneAffinity: true,
    purchasePriceGold: 360,
    dailyHayUnits: 1,
    produceLabel: 'ManaDew',
    produceItemKey: 'mana_dew',
    yieldIntervalDays: 1,
    baseYieldQty: 1,
    description: 'Docile azure jelly condensing radiant Mana Dew overnight; thrives in Arcane Mist.',
  },
  FrostWoolYak: {
    species: 'FrostWoolYak',
    displayName: 'Frostpeak Wool Yak',
    housing: 'Barn',
    isFantasy: true,
    coldHardy: true,
    arcaneAffinity: false,
    purchasePriceGold: 340,
    dailyHayUnits: 2,
    produceLabel: 'Wool',
    produceItemKey: 'raw_wool',
    yieldIntervalDays: 2,
    baseYieldQty: 3,
    description: 'Shaggy mountain beast unfazed by Winter snowstorms; yields abundant insulated wool.',
  },
  StarlightHen: {
    species: 'StarlightHen',
    displayName: 'Celestial Starlight Hen',
    housing: 'ArcanePen',
    isFantasy: true,
    coldHardy: false,
    arcaneAffinity: true,
    purchasePriceGold: 480,
    dailyHayUnits: 1,
    produceLabel: 'GoldenEgg',
    produceItemKey: 'golden_egg',
    yieldIntervalDays: 2,
    baseYieldQty: 1,
    description: 'Luminescent enchanted hen laying prized Starlight Golden Eggs for royal kitchens.',
  },
};

export interface PendingLivestockYield {
  readonly id: string;
  readonly animalId: AnimalId;
  readonly animalName: string;
  readonly produceLabel: LivestockProduceLabel;
  readonly itemKey: 'farm_eggs' | 'fresh_milk' | 'raw_wool' | 'mana_dew' | 'golden_egg';
  readonly quality: ItemQuality;
  readonly quantity: number;
  readonly producedDay: number;
}

export interface LivestockEntity {
  readonly id: AnimalId;
  name: string;
  readonly species: LivestockSpecies;
  readonly housing: LivestockHousingKind;
  readonly settlementId: SettlementId;
  affection: number; // 0..100
  happiness: number; // 0..100
  fedToday: boolean;
  pettedToday: boolean;
  grazingOutside: boolean;
  daysSinceLastYield: number;
  acquiredDay: number;
}

export interface OvernightLivestockReport {
  readonly animalsProcessed: number;
  readonly yieldsProducedCount: number;
  readonly totalUnitsProduced: number;
  readonly animalsChilledOutdoors: number;
  readonly animalsPastureGrazed: number;
  readonly yields: readonly PendingLivestockYield[];
}

export interface LivestockActionFeedback {
  readonly ok: boolean;
  readonly message: string;
  readonly collectedYields?: readonly PendingLivestockYield[];
}

export const HAY_PRICE_PER_UNIT_GOLD = 4;

/**
 * Headless Livestock Husbandry System (Barns, Coops & Arcane Pens).
 * Supports 8 standard & fantasy breeds, feeding/hay, petting/brushing, weather-aware outdoor grazing,
 * and deterministic ON_OVERNIGHT_PASS quality yield generation wired to Phase 4 economy items.
 */
export class LivestockSystem {
  private readonly animals = new Map<AnimalId, LivestockEntity>();
  private readonly pendingYields: PendingLivestockYield[] = [];
  private hayStock = 18;
  private nextAnimalSeq = 1;
  private nextYieldSeq = 1;
  private readonly defaultSettlementId: SettlementId;

  constructor(defaultSettlementId: SettlementId, seedStarterAnimals = true) {
    this.defaultSettlementId = defaultSettlementId;
    if (seedStarterAnimals) {
      this.createLivestockInternal('Chicken', 'Pippin', defaultSettlementId, 0, 38, 72);
      this.createLivestockInternal('Cow', 'Clover', defaultSettlementId, 0, 42, 74);
    }
  }

  private createLivestockInternal(
    species: LivestockSpecies,
    name: string,
    settlementId: SettlementId,
    acquiredDay: number,
    affection = 25,
    happiness = 70
  ): LivestockEntity {
    const spec = LIVESTOCK_SPECS[species];
    const id = createAnimalId(`livestock:${this.nextAnimalSeq}`);
    this.nextAnimalSeq += 1;
    const entity: LivestockEntity = {
      id,
      name: name.trim() || spec.displayName,
      species,
      housing: spec.housing,
      settlementId,
      affection: Math.max(0, Math.min(100, affection)),
      happiness: Math.max(0, Math.min(100, happiness)),
      fedToday: false,
      pettedToday: false,
      grazingOutside: false,
      daysSinceLastYield: spec.yieldIntervalDays - 1,
      acquiredDay,
    };
    this.animals.set(id, entity);
    return entity;
  }

  getHayStock(): number {
    return this.hayStock;
  }

  addHayStock(units: number): void {
    const clean = Math.max(0, Math.floor(units));
    this.hayStock = Math.min(999, this.hayStock + clean);
  }

  getAllLivestock(): readonly LivestockEntity[] {
    return Array.from(this.animals.values());
  }

  getLivestockById(id: AnimalId): LivestockEntity | undefined {
    return this.animals.get(id);
  }

  getPendingYields(): readonly PendingLivestockYield[] {
    return this.pendingYields;
  }

  addLivestock(params: {
    readonly species: LivestockSpecies;
    readonly name?: string;
    readonly settlementId?: SettlementId;
    readonly currentDay: number;
  }): LivestockEntity {
    const spec = LIVESTOCK_SPECS[params.species];
    const cleanName =
      params.name !== undefined && params.name.trim().length > 0
        ? params.name.trim()
        : `${spec.species} #${this.nextAnimalSeq}`;
    return this.createLivestockInternal(
      params.species,
      cleanName,
      params.settlementId ?? this.defaultSettlementId,
      params.currentDay
    );
  }

  renameLivestock(id: AnimalId, newName: string): LivestockActionFeedback {
    const animal = this.animals.get(id);
    if (animal === undefined) {
      return { ok: false, message: 'Livestock not found.' };
    }
    const clean = newName.trim().slice(0, 28);
    if (clean.length === 0) {
      return { ok: false, message: 'Name cannot be empty.' };
    }
    animal.name = clean;
    return { ok: true, message: `Renamed animal to ${clean}.` };
  }

  feedAnimal(id: AnimalId): LivestockActionFeedback {
    const animal = this.animals.get(id);
    if (animal === undefined) {
      return { ok: false, message: 'Livestock not found.' };
    }
    if (animal.fedToday) {
      return { ok: false, message: `${animal.name} has already been fed today.` };
    }
    const spec = LIVESTOCK_SPECS[animal.species];
    if (this.hayStock < spec.dailyHayUnits) {
      return {
        ok: false,
        message: `Need ${spec.dailyHayUnits} hay to feed ${animal.name} (${this.hayStock} hay in silo).`,
      };
    }
    this.hayStock -= spec.dailyHayUnits;
    animal.fedToday = true;
    animal.happiness = Math.min(100, animal.happiness + 8);
    animal.affection = Math.min(100, animal.affection + 3);
    return {
      ok: true,
      message: `Fed ${animal.name} (${spec.dailyHayUnits} hay). Ready for tomorrow's ${spec.produceLabel} yield.`,
    };
  }

  feedAllAnimals(): LivestockActionFeedback {
    let fedCount = 0;
    let shortHayCount = 0;
    for (const animal of this.animals.values()) {
      if (animal.fedToday) continue;
      const res = this.feedAnimal(animal.id);
      if (res.ok) fedCount += 1;
      else shortHayCount += 1;
    }
    if (fedCount === 0 && shortHayCount === 0) {
      return { ok: false, message: 'All livestock have already been fed today.' };
    }
    if (fedCount === 0) {
      return { ok: false, message: `Not enough hay in silo (${this.hayStock} left). Restock hay first.` };
    }
    return {
      ok: true,
      message:
        shortHayCount > 0
          ? `Fed ${fedCount} animals (${shortHayCount} still need hay — silo empty).`
          : `Fed all ${fedCount} hungry animals (${this.hayStock} hay remaining).`,
    };
  }

  petOrBrushAnimal(id: AnimalId): LivestockActionFeedback {
    const animal = this.animals.get(id);
    if (animal === undefined) {
      return { ok: false, message: 'Livestock not found.' };
    }
    if (animal.pettedToday) {
      return { ok: false, message: `${animal.name} already enjoyed brushing today.` };
    }
    animal.pettedToday = true;
    animal.affection = Math.min(100, animal.affection + 9);
    animal.happiness = Math.min(100, animal.happiness + 12);
    return {
      ok: true,
      message: `Brushed & petted ${animal.name} (Affection ${animal.affection} · Happiness ${animal.happiness}).`,
    };
  }

  setOutdoorGrazing(
    id: AnimalId,
    grazingOutside: boolean,
    currentWeather?: WeatherType,
    season?: Season
  ): LivestockActionFeedback {
    const animal = this.animals.get(id);
    if (animal === undefined) {
      return { ok: false, message: 'Livestock not found.' };
    }
    animal.grazingOutside = grazingOutside;
    const spec = LIVESTOCK_SPECS[animal.species];
    if (grazingOutside) {
      const harsh =
        (currentWeather !== undefined && WEATHER_SPECS[currentWeather].isHarshOutdoorWeather) ||
        season === 'Winter';
      if (harsh && !spec.coldHardy) {
        return {
          ok: true,
          message: `Let ${animal.name} outside — caution: harsh weather/Winter may chill non-hardy stock!`,
        };
      }
      return {
        ok: true,
        message: `${animal.name} is grazing happily outdoors on fresh pasture.`,
      };
    }
    return {
      ok: true,
      message: `Brought ${animal.name} safely indoors to the ${animal.housing}.`,
    };
  }

  setAllOutdoorGrazing(grazingOutside: boolean): LivestockActionFeedback {
    for (const animal of this.animals.values()) {
      animal.grazingOutside = grazingOutside;
    }
    return {
      ok: true,
      message: grazingOutside
        ? `Opened barn & coop doors — ${this.animals.size} animals grazing outdoors.`
        : `Sheltered all ${this.animals.size} animals safely inside barns & coops.`,
    };
  }

  collectYield(yieldId: string): LivestockActionFeedback {
    const idx = this.pendingYields.findIndex((y) => y.id === yieldId);
    if (idx === -1) {
      return { ok: false, message: 'Morning produce item already collected.' };
    }
    const [removed] = this.pendingYields.splice(idx, 1);
    if (removed === undefined) {
      return { ok: false, message: 'Produce not found.' };
    }
    return {
      ok: true,
      message: `Collected ${removed.quantity}x ${removed.produceLabel} (${removed.quality}) from ${removed.animalName}.`,
      collectedYields: [removed],
    };
  }

  collectAllYields(): LivestockActionFeedback {
    if (this.pendingYields.length === 0) {
      return { ok: false, message: 'No morning livestock yields waiting to be collected.' };
    }
    const collected = this.pendingYields.splice(0, this.pendingYields.length);
    const totalQty = collected.reduce((sum, item) => sum + item.quantity, 0);
    return {
      ok: true,
      message: `Collected ${totalQty} livestock produce units (${collected.length} morning yields) into your satchel!`,
      collectedYields: collected,
    };
  }

  /**
   * Executes inside ON_OVERNIGHT_PASS:
   * Evaluates shelter vs weather, pasture grazing, feeding, affection & happiness,
   * and generates morning produce yields (Egg, Milk, Wool, ManaDew, GoldenEgg) with quality tiers.
   */
  onOvernightPass(params: {
    readonly transition: OvernightPassPayload;
    readonly yesterdayWeather: WeatherType;
    readonly rng: SeededRNG;
  }): OvernightLivestockReport {
    const { transition, yesterdayWeather, rng } = params;
    const weatherSpec = WEATHER_SPECS[yesterdayWeather];
    const isWinter = transition.fromSeason === 'Winter';
    const isFairPastureDay = !weatherSpec.isHarshOutdoorWeather && !isWinter;

    const producedThisMorning: PendingLivestockYield[] = [];
    let totalUnitsProduced = 0;
    let animalsChilledOutdoors = 0;
    let animalsPastureGrazed = 0;

    for (const animal of this.animals.values()) {
      const spec = LIVESTOCK_SPECS[animal.species];
      const animalRng = rng.fork(`livestock:${transition.totalDaysElapsed}:${animal.id}`);

      // Fair-weather outdoor grazing counts as natural feeding + happiness bonus
      let nourished = animal.fedToday;
      if (animal.grazingOutside) {
        if (isFairPastureDay) {
          nourished = true;
          animalsPastureGrazed += 1;
          animal.happiness = Math.min(100, animal.happiness + 10);
          animal.affection = Math.min(100, animal.affection + 2);
        } else if (spec.coldHardy && (weatherSpec.isColdWeather || isWinter) && yesterdayWeather !== 'Blizzard') {
          // FrostWoolYak / Sheep / Goat tolerate mild snow outdoors if fed
          animal.happiness = Math.max(20, animal.happiness - 2);
        } else {
          // Left non-hardy stock out in rain/storm/blizzard/winter!
          animalsChilledOutdoors += 1;
          animal.happiness = Math.max(5, animal.happiness - 22);
          animal.affection = Math.max(0, animal.affection - 5);
        }
      }

      if (spec.arcaneAffinity && weatherSpec.isArcaneWeather) {
        animal.happiness = Math.min(100, animal.happiness + 12);
      }

      if (!nourished) {
        animal.happiness = Math.max(0, animal.happiness - 18);
        animal.affection = Math.max(0, animal.affection - 4);
      } else {
        animal.daysSinceLastYield += 1;
        if (animal.daysSinceLastYield >= spec.yieldIntervalDays && animal.happiness >= 25) {
          animal.daysSinceLastYield = 0;
          const qualityScore = (animal.affection * 0.55 + animal.happiness * 0.45) / 100;
          const roll = animalRng.nextFloat() + (spec.species === 'Duck' || spec.species === 'Goat' ? 0.08 : 0);
          const quality: ItemQuality =
            qualityScore >= 0.85 && roll >= 0.88
              ? 'Masterwork'
              : qualityScore >= 0.65 && roll >= 0.68
                ? 'Gold'
                : qualityScore >= 0.4 && roll >= 0.42
                  ? 'Silver'
                  : 'Normal';

          const arcaneBonusQty =
            spec.arcaneAffinity && weatherSpec.isArcaneWeather ? 1 : 0;
          const qty = spec.baseYieldQty + arcaneBonusQty;

          const entry: PendingLivestockYield = {
            id: `yield:${this.nextYieldSeq}`,
            animalId: animal.id,
            animalName: animal.name,
            produceLabel: spec.produceLabel,
            itemKey: spec.produceItemKey,
            quality,
            quantity: qty,
            producedDay: transition.totalDaysElapsed,
          };
          this.nextYieldSeq += 1;
          this.pendingYields.push(entry);
          producedThisMorning.push(entry);
          totalUnitsProduced += qty;
        }
      }

      // Reset daily chores for the new morning
      animal.fedToday = false;
      animal.pettedToday = false;
    }

    return {
      animalsProcessed: this.animals.size,
      yieldsProducedCount: producedThisMorning.length,
      totalUnitsProduced,
      animalsChilledOutdoors,
      animalsPastureGrazed,
      yields: producedThisMorning,
    };
  }

  exportSaveState(): {
    readonly hayStock: number;
    readonly nextAnimalSeq: number;
    readonly nextYieldSeq: number;
    readonly animals: readonly LivestockEntity[];
    readonly pendingYields: readonly PendingLivestockYield[];
  } {
    return {
      hayStock: this.hayStock,
      nextAnimalSeq: this.nextAnimalSeq,
      nextYieldSeq: this.nextYieldSeq,
      animals: Array.from(this.animals.values()).map((a) => ({ ...a })),
      pendingYields: this.pendingYields.map((y) => ({ ...y })),
    };
  }

  applySaveState(saved: {
    readonly hayStock: number;
    readonly nextAnimalSeq: number;
    readonly nextYieldSeq: number;
    readonly animals: readonly {
      readonly id: string;
      readonly name: string;
      readonly species: LivestockSpecies;
      readonly housing: LivestockHousingKind;
      readonly settlementId: string;
      readonly affection: number;
      readonly happiness: number;
      readonly fedToday: boolean;
      readonly pettedToday: boolean;
      readonly grazingOutside: boolean;
      readonly daysSinceLastYield: number;
      readonly acquiredDay: number;
    }[];
    readonly pendingYields: readonly {
      readonly id: string;
      readonly animalId: string;
      readonly animalName: string;
      readonly produceLabel: LivestockProduceLabel;
      readonly itemKey: 'farm_eggs' | 'fresh_milk' | 'raw_wool' | 'mana_dew' | 'golden_egg';
      readonly quality: ItemQuality;
      readonly quantity: number;
      readonly producedDay: number;
    }[];
  }): void {
    this.hayStock = Math.max(0, Math.round(saved.hayStock));
    this.nextAnimalSeq = Math.max(1, Math.round(saved.nextAnimalSeq));
    this.nextYieldSeq = Math.max(1, Math.round(saved.nextYieldSeq));
    this.animals.clear();
    for (const a of saved.animals) {
      const id = createAnimalId(a.id);
      this.animals.set(id, {
        ...a,
        id,
        settlementId: a.settlementId as SettlementId,
      });
    }
    this.pendingYields.length = 0;
    for (const y of saved.pendingYields) {
      this.pendingYields.push({
        ...y,
        animalId: createAnimalId(y.animalId),
      });
    }
  }
}
