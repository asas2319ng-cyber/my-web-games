import { AnimalId, OvernightPassPayload, SeededRNG, SettlementId } from '@/core';
import { ItemQuality } from '@/data/definitions/items';
import type { AnimalSaveDelta } from '@/data/schemas/animalSchema';
import {
  HAY_PRICE_PER_UNIT_GOLD,
  LIVESTOCK_SPECS,
  LivestockActionFeedback,
  LivestockSpecies,
  LivestockSystem,
  OvernightLivestockReport,
} from '@/simulation/animals/LivestockSystem';
import {
  MOUNT_SPECS,
  MountActionFeedback,
  MountSystem,
  MountType,
  STABLE_BOARDING_FEE_GOLD,
} from '@/simulation/animals/MountSystem';
import {
  PET_SPECS,
  PetActionFeedback,
  PetCompanionSystem,
  PetSpecies,
} from '@/simulation/animals/PetCompanionSystem';
import { WeatherType } from '@/simulation/ecosystem/WeatherSystem';
import { WildlifeSpeciesId } from '@/simulation/ecosystem/WildlifeSystem';
import { TileCoord } from '@/world/types';

export interface AnimalEconomyPort {
  getPlayerGold(): number;
  debitPlayerGold(amountGold: number): boolean;
  creditPlayerGold(amountGold: number): void;
  addToPlayerSatchel(itemKey: string, quality: ItemQuality, quantity: number): void;
  getSatchelItemCount(itemKey: string, quality: ItemQuality): number;
  removeFromPlayerSatchel(itemKey: string, quality: ItemQuality, quantity: number): boolean;
}

export interface OvernightAnimalsReport {
  readonly livestock: OvernightLivestockReport;
  readonly expiredRentalMountsCount: number;
  readonly restedMountsCount: number;
}

/**
 * Headless Phase 6 Animals Facade unifying:
 * - LivestockSystem (8 breeds, daily care, outdoor grazing vs weather, overnight yields)
 * - PetCompanionSystem (7 mundane & magical pets, wild taming, Bond 1-10, commands & abilities)
 * - MountSystem (8 mounts, Mount/Dismount indoor guard, Sprint Mount Stamina, Saddlebags, Whistle & Stables)
 * Connects cleanly to EconomySimulationManager via AnimalEconomyPort with zero React/DOM/Canvas imports.
 */
export class AnimalManager {
  readonly livestock: LivestockSystem;
  readonly pets: PetCompanionSystem;
  readonly mounts: MountSystem;

  private readonly economy: AnimalEconomyPort;
  private lastOvernightReport: OvernightAnimalsReport | null = null;

  constructor(params: {
    readonly homeSettlementId: SettlementId;
    readonly spawnPosition: TileCoord;
    readonly economy: AnimalEconomyPort;
    readonly seedStarters?: boolean;
  }) {
    const seed = params.seedStarters ?? true;
    this.economy = params.economy;
    this.livestock = new LivestockSystem(params.homeSettlementId, seed);
    this.pets = new PetCompanionSystem(params.spawnPosition, seed);
    this.mounts = new MountSystem(params.spawnPosition, seed);
  }

  getLastOvernightReport(): OvernightAnimalsReport | null {
    return this.lastOvernightReport;
  }

  // === LIVESTOCK COMMERCE & COLLECTION ===
  buyHay(units: number): LivestockActionFeedback {
    const qty = Math.max(1, Math.floor(units));
    const cost = qty * HAY_PRICE_PER_UNIT_GOLD;
    if (!this.economy.debitPlayerGold(cost)) {
      return {
        ok: false,
        message: `Need ${cost}g to buy ${qty} hay (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    this.livestock.addHayStock(qty);
    return {
      ok: true,
      message: `Bought ${qty} hay bales for ${cost}g (Silo: ${this.livestock.getHayStock()}).`,
    };
  }

  buyLivestock(params: {
    readonly species: LivestockSpecies;
    readonly name?: string;
    readonly settlementId: SettlementId;
    readonly currentDay: number;
  }): LivestockActionFeedback {
    const spec = LIVESTOCK_SPECS[params.species];
    if (!this.economy.debitPlayerGold(spec.purchasePriceGold)) {
      return {
        ok: false,
        message: `Need ${spec.purchasePriceGold}g to purchase a ${spec.displayName} (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    const created = this.livestock.addLivestock(params);
    return {
      ok: true,
      message: `Purchased ${created.name} (${spec.displayName}) for ${spec.purchasePriceGold}g! Housed in your ${spec.housing}.`,
    };
  }

  collectAllLivestockYieldsToSatchel(): LivestockActionFeedback {
    const res = this.livestock.collectAllYields();
    if (!res.ok || res.collectedYields === undefined) {
      return res;
    }
    for (const item of res.collectedYields) {
      this.economy.addToPlayerSatchel(item.itemKey, item.quality, item.quantity);
    }
    return res;
  }

  collectSingleLivestockYieldToSatchel(yieldId: string): LivestockActionFeedback {
    const res = this.livestock.collectYield(yieldId);
    if (!res.ok || res.collectedYields === undefined) {
      return res;
    }
    for (const item of res.collectedYields) {
      this.economy.addToPlayerSatchel(item.itemKey, item.quality, item.quantity);
    }
    return res;
  }

  // === PET ADOPTION & WILD TAMING ===
  adoptCompanionPet(params: {
    readonly species: PetSpecies;
    readonly name?: string;
    readonly spawnPos: TileCoord;
    readonly currentDay: number;
  }): PetActionFeedback {
    const spec = PET_SPECS[params.species];
    const price = spec.adoptionPriceGold ?? 250;
    if (!this.economy.debitPlayerGold(price)) {
      return {
        ok: false,
        message: `Need ${price}g adoption fee for ${spec.displayName} (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    const created = this.pets.adoptPet(params);
    return {
      ok: true,
      message: `Adopted ${created.name} (${spec.displayName}) for ${price}g!`,
      pet: created,
    };
  }

  tameWildCreatureWithFood(params: {
    readonly wildSpeciesId: WildlifeSpeciesId;
    readonly offeredItemKey: string;
    readonly customName?: string;
    readonly spawnPos: TileCoord;
    readonly currentDay: number;
    readonly rng: SeededRNG;
    readonly kind: 'pet' | 'mount';
    readonly consumeFromSatchel?: boolean;
  }): { readonly ok: boolean; readonly message: string; readonly completed: boolean } {
    if (params.consumeFromSatchel) {
      const removed =
        this.economy.removeFromPlayerSatchel(params.offeredItemKey, 'Normal', 1) ||
        this.economy.removeFromPlayerSatchel(params.offeredItemKey, 'Silver', 1);
      if (!removed) {
        return {
          ok: false,
          message: `You need at least 1x ${params.offeredItemKey.replaceAll('_', ' ')} in your satchel to offer while taming.`,
          completed: false,
        };
      }
    }

    if (params.kind === 'pet') {
      const res = this.pets.attemptTameWildPet({
        wildSpeciesId: params.wildSpeciesId,
        offeredItemKey: params.offeredItemKey,
        customName: params.customName,
        spawnPos: params.spawnPos,
        currentDay: params.currentDay,
        rng: params.rng,
      });
      return {
        ok: res.ok,
        message: res.message,
        completed: res.tamedCompleted === true,
      };
    }

    const res = this.mounts.attemptTameWildMount({
      wildSpeciesId: params.wildSpeciesId,
      offeredItemKey: params.offeredItemKey,
      customName: params.customName,
      outdoorPosition: params.spawnPos,
      currentDay: params.currentDay,
      rng: params.rng,
    });
    return {
      ok: res.ok,
      message: res.message,
      completed: res.mount !== undefined,
    };
  }

  // === MOUNT STABLE COMMERCE & SADDLEBAG TRANSFERS ===
  buyMountFromStable(params: {
    readonly type: MountType;
    readonly name?: string;
    readonly outdoorPosition: TileCoord;
    readonly currentDay: number;
  }): MountActionFeedback {
    const spec = MOUNT_SPECS[params.type];
    if (!this.economy.debitPlayerGold(spec.buyPriceGold)) {
      return {
        ok: false,
        message: `Need ${spec.buyPriceGold}g to buy ${spec.displayName} (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    const created = this.mounts.buyMount(params);
    return {
      ok: true,
      message: `Bought ${created.name} (${spec.displayName}) for ${spec.buyPriceGold}g at the Stable!`,
      mount: created,
    };
  }

  rentDailyMountFromStable(params: {
    readonly type: MountType;
    readonly outdoorPosition: TileCoord;
    readonly currentDay: number;
  }): MountActionFeedback {
    const spec = MOUNT_SPECS[params.type];
    if (!this.economy.debitPlayerGold(spec.dailyRentGold)) {
      return {
        ok: false,
        message: `Need ${spec.dailyRentGold}g daily rental fee for ${spec.displayName}.`,
      };
    }
    const created = this.mounts.rentDailyMount(params);
    return {
      ok: true,
      message: `Rented ${spec.displayName} for today (${spec.dailyRentGold}g — returns overnight).`,
      mount: created,
    };
  }

  sellMountToStable(mountId: AnimalId): MountActionFeedback {
    const res = this.mounts.sellMount(mountId);
    if (res.ok && res.goldRefunded !== undefined && res.goldRefunded > 0) {
      this.economy.creditPlayerGold(res.goldRefunded);
    }
    return res;
  }

  boardMountWithFee(mountId: AnimalId, settlementId: SettlementId): MountActionFeedback {
    if (!this.economy.debitPlayerGold(STABLE_BOARDING_FEE_GOLD)) {
      return {
        ok: false,
        message: `Need ${STABLE_BOARDING_FEE_GOLD}g boarding fee to rest your mount at the Stable.`,
      };
    }
    return this.mounts.boardMountAtStable(mountId, settlementId);
  }

  transferSatchelToSaddlebag(params: {
    readonly mountId: AnimalId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
  }): MountActionFeedback {
    const owned = this.economy.getSatchelItemCount(params.itemKey, params.quality);
    if (owned < params.quantity || params.quantity <= 0) {
      return { ok: false, message: 'Not enough items in your satchel to pack into saddlebag.' };
    }
    const res = this.mounts.storeInSaddlebag(params);
    if (res.ok) {
      this.economy.removeFromPlayerSatchel(params.itemKey, params.quality, params.quantity);
    }
    return res;
  }

  transferSaddlebagToSatchel(params: {
    readonly mountId: AnimalId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
  }): MountActionFeedback {
    const res = this.mounts.takeFromSaddlebag(params);
    if (res.ok) {
      this.economy.addToPlayerSatchel(params.itemKey, params.quality, params.quantity);
    }
    return res;
  }

  onOvernightPass(params: {
    readonly transition: OvernightPassPayload;
    readonly yesterdayHomeWeather: WeatherType;
    readonly rng: SeededRNG;
  }): OvernightAnimalsReport {
    const livestockReport = this.livestock.onOvernightPass({
      transition: params.transition,
      yesterdayWeather: params.yesterdayHomeWeather,
      rng: params.rng.fork(`animals-livestock:${params.transition.totalDaysElapsed}`),
    });

    this.pets.onOvernightPass(params.transition);
    const mountOvernight = this.mounts.onOvernightPass(params.transition);

    const report: OvernightAnimalsReport = {
      livestock: livestockReport,
      expiredRentalMountsCount: mountOvernight.expiredRentalIds.length,
      restedMountsCount: mountOvernight.restedMounts,
    };
    this.lastOvernightReport = report;
    return report;
  }

  exportAnimalDelta(): AnimalSaveDelta {
    const ls = this.livestock.exportSaveState();
    const ps = this.pets.exportSaveState();
    const ms = this.mounts.exportSaveState();

    return {
      livestock: {
        hayStock: ls.hayStock,
        nextAnimalSeq: ls.nextAnimalSeq,
        nextYieldSeq: ls.nextYieldSeq,
        animals: ls.animals.map((a) => ({ ...a })),
        pendingYields: ls.pendingYields.map((y) => ({ ...y })),
      },
      pets: {
        activePetId: ps.activePetId,
        nextPetSeq: ps.nextPetSeq,
        pets: ps.pets.map((p) => ({
          ...p,
          position: { ...p.position },
          homePosition: { ...p.homePosition },
        })),
        wildTamingProgress: { ...ps.wildTamingProgress },
      },
      mounts: {
        activeMountId: ms.activeMountId,
        isMounted: ms.isMounted,
        nextMountSeq: ms.nextMountSeq,
        mounts: ms.mounts.map((m) => ({
          ...m,
          parkedPosition: { ...m.parkedPosition },
          saddlebag: m.saddlebag.map((s) => ({ ...s })),
        })),
        wildMountTamingProgress: { ...ms.wildMountTamingProgress },
      },
    };
  }

  applyAnimalDelta(delta?: AnimalSaveDelta): void {
    if (delta === undefined) return;
    this.livestock.applySaveState(delta.livestock);
    this.pets.applySaveState(delta.pets);
    this.mounts.applySaveState(delta.mounts);
  }
}
