import {
  AnimalId,
  OvernightPassPayload,
  SeededRNG,
  SettlementId,
  createAnimalId,
} from '@/core';
import { ITEM_BY_KEY, ItemQuality } from '@/data/definitions/items';
import { WEATHER_SPECS, WeatherType } from '@/simulation/ecosystem/WeatherSystem';
import { WILDLIFE_SPECIES, WildlifeSpeciesId } from '@/simulation/ecosystem/WildlifeSystem';
import { BiomeType, TerrainType, TileCoord } from '@/world/types';

export const MOUNT_TYPES = [
  'FarmHorse',
  'SwiftCourser',
  'Warhorse',
  'MountainRam',
  'TamedDireWolf',
  'ArcaneStag',
  'FrostBear',
  'WindStrider',
] as const;

export type MountType = (typeof MOUNT_TYPES)[number];

export type MountRarity = 'Common' | 'Uncommon' | 'Rare' | 'Mythic';

export interface SaddlebagSlot {
  readonly itemKey: string;
  readonly quality: ItemQuality;
  quantity: number;
}

export interface MountSpec {
  readonly type: MountType;
  readonly displayName: string;
  readonly rarity: MountRarity;
  readonly isMagical: boolean;
  readonly nativeBiomes: readonly BiomeType[];
  readonly buyPriceGold: number;
  readonly dailyRentGold: number;
  readonly baseSpeedMultiplier: number;
  readonly sprintSpeedMultiplier: number;
  readonly baseMaxStamina: number;
  readonly staminaDrainPerSec: number;
  readonly staminaRegenPerSec: number;
  readonly poiseResistance: number; // 0..100 knockback / combat poise
  readonly saddlebagCapacitySlots: number;
  readonly favoredTerrains: readonly TerrainType[];
  readonly favoredTerrainBonus: number; // e.g. 1.18
  readonly spriteColorPrimary: string;
  readonly spriteColorAccent: string;
  readonly description: string;
}

export const MOUNT_SPECS: Readonly<Record<MountType, MountSpec>> = {
  FarmHorse: {
    type: 'FarmHorse',
    displayName: 'Greenvale Farm Horse',
    rarity: 'Common',
    isMagical: false,
    nativeBiomes: ['greenvale_meadow', 'silver_coast'],
    buyPriceGold: 320,
    dailyRentGold: 35,
    baseSpeedMultiplier: 1.45,
    sprintSpeedMultiplier: 1.85,
    baseMaxStamina: 100,
    staminaDrainPerSec: 16,
    staminaRegenPerSec: 14,
    poiseResistance: 45,
    saddlebagCapacitySlots: 8,
    favoredTerrains: ['road', 'meadow', 'grass'],
    favoredTerrainBonus: 1.1,
    spriteColorPrimary: '#8b5a2b',
    spriteColorAccent: '#f5deb3',
    description: 'Dependable, balanced saddle horse with generous saddlebags for everyday village travel.',
  },
  SwiftCourser: {
    type: 'SwiftCourser',
    displayName: 'Sunroad Swift Courser',
    rarity: 'Uncommon',
    isMagical: false,
    nativeBiomes: ['greenvale_meadow', 'silver_coast'],
    buyPriceGold: 680,
    dailyRentGold: 65,
    baseSpeedMultiplier: 1.7,
    sprintSpeedMultiplier: 2.15,
    baseMaxStamina: 115,
    staminaDrainPerSec: 17,
    staminaRegenPerSec: 16,
    poiseResistance: 40,
    saddlebagCapacitySlots: 6,
    favoredTerrains: ['road', 'meadow', 'cobble_plaza'],
    favoredTerrainBonus: 1.18,
    spriteColorPrimary: '#d97706',
    spriteColorAccent: '#fef3c7',
    description: 'Fleet-footed thoroughbred built for blistering speed across paved roads and open plains.',
  },
  Warhorse: {
    type: 'Warhorse',
    displayName: 'Ironclad Warhorse',
    rarity: 'Uncommon',
    isMagical: false,
    nativeBiomes: ['ashenlands_volcanic', 'greenvale_meadow'],
    buyPriceGold: 850,
    dailyRentGold: 80,
    baseSpeedMultiplier: 1.5,
    sprintSpeedMultiplier: 1.9,
    baseMaxStamina: 135,
    staminaDrainPerSec: 14,
    staminaRegenPerSec: 13,
    poiseResistance: 92,
    saddlebagCapacitySlots: 10,
    favoredTerrains: ['road', 'stone', 'cobble_plaza'],
    favoredTerrainBonus: 1.1,
    spriteColorPrimary: '#475569',
    spriteColorAccent: '#fbbf24',
    description: 'Barded charger impervious to heavy blows with sturdy saddlebags for long expeditions.',
  },
  MountainRam: {
    type: 'MountainRam',
    displayName: 'Frostpeak Mountain Ram',
    rarity: 'Uncommon',
    isMagical: false,
    nativeBiomes: ['frostpeak_tundra', 'arcane_highlands'],
    buyPriceGold: 620,
    dailyRentGold: 55,
    baseSpeedMultiplier: 1.48,
    sprintSpeedMultiplier: 1.88,
    baseMaxStamina: 120,
    staminaDrainPerSec: 13,
    staminaRegenPerSec: 15,
    poiseResistance: 75,
    saddlebagCapacitySlots: 8,
    favoredTerrains: ['snow', 'stone', 'mountain_peak'],
    favoredTerrainBonus: 1.24,
    spriteColorPrimary: '#cbd5e1',
    spriteColorAccent: '#78716c',
    description: 'Sure-footed horned alpine mount dashing effortlessly over snowdrifts and stone ridges.',
  },
  TamedDireWolf: {
    type: 'TamedDireWolf',
    displayName: 'Tamed Dire Wolf',
    rarity: 'Rare',
    isMagical: false,
    nativeBiomes: ['eldoria_forest', 'frostpeak_tundra'],
    buyPriceGold: 920,
    dailyRentGold: 90,
    baseSpeedMultiplier: 1.62,
    sprintSpeedMultiplier: 2.08,
    baseMaxStamina: 125,
    staminaDrainPerSec: 15,
    staminaRegenPerSec: 17,
    poiseResistance: 68,
    saddlebagCapacitySlots: 6,
    favoredTerrains: ['forest_floor', 'grass', 'snow'],
    favoredTerrainBonus: 1.22,
    spriteColorPrimary: '#64748b',
    spriteColorAccent: '#e2e8f0',
    description: 'Giant woodland predator bonded through wild taming; unmatched sprint speed beneath forest canopies.',
  },
  ArcaneStag: {
    type: 'ArcaneStag',
    displayName: 'Leyline Arcane Stag',
    rarity: 'Mythic',
    isMagical: true,
    nativeBiomes: ['arcane_highlands', 'eldoria_forest'],
    buyPriceGold: 1450,
    dailyRentGold: 140,
    baseSpeedMultiplier: 1.75,
    sprintSpeedMultiplier: 2.2,
    baseMaxStamina: 140,
    staminaDrainPerSec: 12,
    staminaRegenPerSec: 19,
    poiseResistance: 72,
    saddlebagCapacitySlots: 8,
    favoredTerrains: ['forest_floor', 'meadow', 'grass'],
    favoredTerrainBonus: 1.2,
    spriteColorPrimary: '#38bdf8',
    spriteColorAccent: '#c084fc',
    description: 'Luminous leyline antlered steed surging faster during Arcane Mist across meadows and forests.',
  },
  FrostBear: {
    type: 'FrostBear',
    displayName: 'Glacier Frost Bear',
    rarity: 'Rare',
    isMagical: true,
    nativeBiomes: ['frostpeak_tundra'],
    buyPriceGold: 1280,
    dailyRentGold: 120,
    baseSpeedMultiplier: 1.45,
    sprintSpeedMultiplier: 1.82,
    baseMaxStamina: 160,
    staminaDrainPerSec: 12,
    staminaRegenPerSec: 14,
    poiseResistance: 96,
    saddlebagCapacitySlots: 14,
    favoredTerrains: ['snow', 'stone', 'forest_floor'],
    favoredTerrainBonus: 1.22,
    spriteColorPrimary: '#e0f2fe',
    spriteColorAccent: '#0284c7',
    description: 'Massive northern frost-furred bear with enormous 14-slot merchant saddlebags and glacial poise.',
  },
  WindStrider: {
    type: 'WindStrider',
    displayName: 'Aether Wind Strider',
    rarity: 'Mythic',
    isMagical: true,
    nativeBiomes: ['arcane_highlands', 'silver_coast'],
    buyPriceGold: 1850,
    dailyRentGold: 175,
    baseSpeedMultiplier: 1.85,
    sprintSpeedMultiplier: 2.35,
    baseMaxStamina: 150,
    staminaDrainPerSec: 14,
    staminaRegenPerSec: 20,
    poiseResistance: 65,
    saddlebagCapacitySlots: 10,
    favoredTerrains: ['road', 'meadow', 'sand', 'grass', 'snow'],
    favoredTerrainBonus: 1.15,
    spriteColorPrimary: '#2dd4bf',
    spriteColorAccent: '#fef08a',
    description: 'Mythic gale-born feathered steed skimming effortlessly over every road, dune, and highland.',
  },
};

export interface RidingMount {
  readonly id: AnimalId;
  name: string;
  readonly type: MountType;
  readonly isRented: boolean;
  readonly rentalExpiresDay: number | null;
  bondLevel: number; // 1..10
  bondXp: number; // 0..100
  stamina: number;
  maxStamina: number;
  stabledAtSettlementId: SettlementId | null;
  parkedPosition: TileCoord;
  fedToday: boolean;
  saddlebag: SaddlebagSlot[];
  acquiredDay: number;
}

export interface MountActionFeedback {
  readonly ok: boolean;
  readonly message: string;
  readonly mount?: RidingMount;
  readonly goldRefunded?: number;
}

const MAX_MOUNT_BOND = 10;
const MOUNT_BOND_XP_STEP = 100;
export const STABLE_BOARDING_FEE_GOLD = 12;

export function computeMountMaxStamina(type: MountType, bondLevel: number): number {
  const spec = MOUNT_SPECS[type];
  return spec.baseMaxStamina + Math.max(0, bondLevel - 1) * 6;
}

/**
 * Headless Riding Mounts, Saddlebags, Whistle Summon & Stables System.
 * - Strictly prevents riding inside buildings or inner dungeons (auto-parks safely outside).
 * - Uses Mount Stamina for sprinting instead of player Energy.
 * - Bond Level 1-10 raises speed and max stamina.
 */
export class MountSystem {
  private readonly mounts = new Map<AnimalId, RidingMount>();
  private readonly wildMountTamingProgress = new Map<string, number>();
  private activeMountId: AnimalId | null = null;
  private isMounted = false;
  private nextMountSeq = 1;

  constructor(initialOutdoorPosition: TileCoord, seedStarterHorse = true) {
    if (seedStarterHorse) {
      const horse = this.createMountInternal(
        'FarmHorse',
        'Chestnut',
        false,
        null,
        { x: initialOutdoorPosition.x + 1.5, y: initialOutdoorPosition.y + 0.5 },
        0,
        2
      );
      this.activeMountId = horse.id;
    }
  }

  private createMountInternal(
    type: MountType,
    name: string,
    isRented: boolean,
    rentalExpiresDay: number | null,
    parkedPosition: TileCoord,
    acquiredDay: number,
    bondLevel = 1
  ): RidingMount {
    const id = createAnimalId(`mount:${this.nextMountSeq}`);
    this.nextMountSeq += 1;
    const clampedBond = Math.max(1, Math.min(MAX_MOUNT_BOND, bondLevel));
    const maxStamina = computeMountMaxStamina(type, clampedBond);
    const mount: RidingMount = {
      id,
      name: name.trim() || MOUNT_SPECS[type].displayName,
      type,
      isRented,
      rentalExpiresDay,
      bondLevel: clampedBond,
      bondXp: 0,
      stamina: maxStamina,
      maxStamina,
      stabledAtSettlementId: null,
      parkedPosition: { ...parkedPosition },
      fedToday: false,
      saddlebag: [],
      acquiredDay,
    };
    this.mounts.set(id, mount);
    if (this.activeMountId === null) {
      this.activeMountId = id;
    }
    return mount;
  }

  getAllMounts(): readonly RidingMount[] {
    return Array.from(this.mounts.values());
  }

  getMountById(id: AnimalId): RidingMount | undefined {
    return this.mounts.get(id);
  }

  getActiveMount(): RidingMount | null {
    return this.activeMountId !== null ? (this.mounts.get(this.activeMountId) ?? null) : null;
  }

  getIsMounted(): boolean {
    return this.isMounted && this.getActiveMount() !== null;
  }

  getWildMountTamingProgress(speciesId: WildlifeSpeciesId): number {
    return this.wildMountTamingProgress.get(speciesId) ?? 0;
  }

  setActiveMount(id: AnimalId): MountActionFeedback {
    const mount = this.mounts.get(id);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    if (mount.stabledAtSettlementId !== null) {
      return {
        ok: false,
        message: `${mount.name} is currently boarded at the Stable — retrieve it first.`,
      };
    }
    this.activeMountId = id;
    return { ok: true, message: `Selected ${mount.name} (${MOUNT_SPECS[mount.type].displayName}) as active mount.`, mount };
  }

  buyMount(params: {
    readonly type: MountType;
    readonly name?: string;
    readonly outdoorPosition: TileCoord;
    readonly currentDay: number;
  }): RidingMount {
    const spec = MOUNT_SPECS[params.type];
    const cleanName =
      params.name !== undefined && params.name.trim().length > 0
        ? params.name.trim()
        : `${spec.type} #${this.nextMountSeq}`;
    const created = this.createMountInternal(
      params.type,
      cleanName,
      false,
      null,
      params.outdoorPosition,
      params.currentDay,
      1
    );
    this.activeMountId = created.id;
    return created;
  }

  rentDailyMount(params: {
    readonly type: MountType;
    readonly outdoorPosition: TileCoord;
    readonly currentDay: number;
  }): RidingMount {
    const spec = MOUNT_SPECS[params.type];
    const created = this.createMountInternal(
      params.type,
      `Rented ${spec.displayName}`,
      true,
      params.currentDay + 1,
      params.outdoorPosition,
      params.currentDay,
      1
    );
    this.activeMountId = created.id;
    return created;
  }

  sellMount(id: AnimalId): MountActionFeedback {
    const mount = this.mounts.get(id);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    if (mount.isRented) {
      return { ok: false, message: 'Rented stable horses cannot be sold; they return automatically overnight.' };
    }
    if (mount.saddlebag.length > 0) {
      return { ok: false, message: `Empty ${mount.name}'s saddlebag before selling at the Stable.` };
    }
    const spec = MOUNT_SPECS[mount.type];
    const bondBonus = 1 + (mount.bondLevel - 1) * 0.04;
    const refund = Math.round(spec.buyPriceGold * 0.65 * bondBonus);
    if (this.activeMountId === id) {
      this.isMounted = false;
      this.activeMountId = null;
    }
    this.mounts.delete(id);
    const nextAvail = this.getAllMounts().find((m) => m.stabledAtSettlementId === null);
    if (this.activeMountId === null && nextAvail !== undefined) {
      this.activeMountId = nextAvail.id;
    }
    return {
      ok: true,
      message: `Sold ${mount.name} to the Stablemaster for +${refund}g.`,
      goldRefunded: refund,
    };
  }

  attemptTameWildMount(params: {
    readonly wildSpeciesId: WildlifeSpeciesId;
    readonly offeredItemKey: string;
    readonly natureAffinityBonus?: number;
    readonly customName?: string;
    readonly outdoorPosition: TileCoord;
    readonly currentDay: number;
    readonly rng: SeededRNG;
  }): MountActionFeedback {
    const wildSpec = WILDLIFE_SPECIES[params.wildSpeciesId];
    if (wildSpec.tameableAs === undefined || wildSpec.tameableAs.kind !== 'mount') {
      return { ok: false, message: `${wildSpec.name} cannot be tamed as a riding mount.` };
    }
    const isFav = params.offeredItemKey === wildSpec.favoriteFoodItemKey;
    const baseGain = isFav ? 38 : 14;
    const difficultyScale = 1 / (0.7 + wildSpec.tamingDifficulty * 0.18);
    const gain = Math.max(
      8,
      Math.round((baseGain + (params.natureAffinityBonus ?? 10) + params.rng.nextInt(4, 12)) * difficultyScale)
    );
    const prev = this.wildMountTamingProgress.get(params.wildSpeciesId) ?? 0;
    const next = Math.min(100, prev + gain);

    if (next >= 100) {
      this.wildMountTamingProgress.set(params.wildSpeciesId, 0);
      const mount = this.createMountInternal(
        wildSpec.tameableAs.targetSpecies,
        params.customName ?? wildSpec.name,
        false,
        null,
        params.outdoorPosition,
        params.currentDay,
        2
      );
      this.activeMountId = mount.id;
      return {
        ok: true,
        message: `Tamed legendary wild ${wildSpec.name}! "${mount.name}" is now bonded as your riding mount!`,
        mount,
      };
    }

    this.wildMountTamingProgress.set(params.wildSpeciesId, next);
    return {
      ok: true,
      message: `${wildSpec.name} grows calmer — Mount Taming Progress: ${next}% (+${gain}%).`,
    };
  }

  /**
   * Mounts the active riding steed.
   * Rule: Strictly forbidden inside buildings or inner dungeons (mount waits safely outside).
   */
  mountActive(params: {
    readonly playerPosition: TileCoord;
    readonly isInsideBuildingOrDungeon: boolean;
  }): MountActionFeedback {
    if (params.isInsideBuildingOrDungeon) {
      return {
        ok: false,
        message: 'Cannot ride mounts inside buildings or dungeons — your steed waits safely outside.',
      };
    }
    const mount = this.getActiveMount();
    if (mount === null) {
      return { ok: false, message: 'No active mount available. Buy or rent one at the Stable.' };
    }
    if (mount.stabledAtSettlementId !== null) {
      return {
        ok: false,
        message: `${mount.name} is boarded at the Stable — retrieve it before mounting.`,
      };
    }
    if (this.isMounted) {
      return { ok: false, message: `Already riding ${mount.name}.` };
    }
    const dist = Math.hypot(
      mount.parkedPosition.x - params.playerPosition.x,
      mount.parkedPosition.y - params.playerPosition.y
    );
    if (dist > 6.5) {
      return {
        ok: false,
        message: `${mount.name} is ${Math.round(dist)} tiles away — blow your Whistle to summon it first!`,
      };
    }
    this.isMounted = true;
    mount.parkedPosition = { ...params.playerPosition };
    return {
      ok: true,
      message: `Mounted ${mount.name} (${MOUNT_SPECS[mount.type].displayName}).`,
      mount,
    };
  }

  dismount(playerPosition: TileCoord): MountActionFeedback {
    const mount = this.getActiveMount();
    if (!this.isMounted || mount === null) {
      return { ok: false, message: 'You are already on foot.' };
    }
    this.isMounted = false;
    mount.parkedPosition = { x: playerPosition.x + 1.0, y: playerPosition.y + 0.4 };
    return {
      ok: true,
      message: `Dismounted ${mount.name}. Your mount will wait safely nearby.`,
      mount,
    };
  }

  /**
   * Automatically dismounts and parks the mount safely outside if player enters a building/dungeon.
   */
  enforceIndoorOrDungeonSafety(
    isInsideBuildingOrDungeon: boolean,
    lastOutdoorPosition: TileCoord
  ): boolean {
    if (!isInsideBuildingOrDungeon || !this.isMounted) {
      return false;
    }
    const mount = this.getActiveMount();
    this.isMounted = false;
    if (mount !== null) {
      mount.parkedPosition = { ...lastOutdoorPosition };
    }
    return true;
  }

  /**
   * Whistle Summon: calls bonded active mount immediately to the player's side when outdoors.
   */
  whistleSummon(params: {
    readonly playerPosition: TileCoord;
    readonly isInsideBuildingOrDungeon: boolean;
  }): MountActionFeedback {
    if (params.isInsideBuildingOrDungeon) {
      return {
        ok: false,
        message: 'Whistle echoes off the walls — mounts cannot enter buildings or inner dungeons.',
      };
    }
    const mount = this.getActiveMount();
    if (mount === null) {
      return { ok: false, message: 'You have no bonded mount to summon.' };
    }
    if (mount.stabledAtSettlementId !== null) {
      mount.stabledAtSettlementId = null;
    }
    mount.parkedPosition = {
      x: params.playerPosition.x + 1.1,
      y: params.playerPosition.y + 0.4,
    };
    return {
      ok: true,
      message: `Whistled for ${mount.name}! Your steed trotted right to your side.`,
      mount,
    };
  }

  syncMountedPosition(playerPosition: TileCoord): void {
    if (!this.isMounted) return;
    const mount = this.getActiveMount();
    if (mount !== null) {
      mount.parkedPosition = { ...playerPosition };
    }
  }

  /**
   * Computes live movement speed multiplier factoring mount speed, Mount Bond (1-10),
   * favored terrain bonuses (roads, snow, forest), weather, and Sprint (using Mount Stamina).
   */
  getEffectiveSpeedMultiplier(params: {
    readonly terrain?: TerrainType;
    readonly weather?: WeatherType;
    readonly isSprinting: boolean;
  }): number {
    const weatherMult =
      params.weather !== undefined ? WEATHER_SPECS[params.weather].travelSpeedMultiplier : 1.0;

    if (!this.isMounted) {
      return Number(weatherMult.toFixed(3));
    }
    const mount = this.getActiveMount();
    if (mount === null) return Number(weatherMult.toFixed(3));

    const spec = MOUNT_SPECS[mount.type];
    const bondSpeedBoost = 1 + (mount.bondLevel - 1) * 0.025;
    const terrainBoost =
      params.terrain !== undefined && spec.favoredTerrains.includes(params.terrain)
        ? spec.favoredTerrainBonus
        : 1.0;
    const arcaneBonus =
      spec.isMagical && params.weather === 'ArcaneMist' ? 1.12 : 1.0;
    const canSprint = params.isSprinting && mount.stamina > 1;
    const baseMult = canSprint ? spec.sprintSpeedMultiplier : spec.baseSpeedMultiplier;

    // Cold/mountain mounts ignore snow/blizzard weather slowdown
    const effectiveWeatherMult =
      (mount.type === 'MountainRam' || mount.type === 'FrostBear') &&
      (params.weather === 'Snow' || params.weather === 'Blizzard')
        ? 1.0
        : weatherMult;

    return Number(
      (baseMult * bondSpeedBoost * terrainBoost * arcaneBonus * effectiveWeatherMult).toFixed(3)
    );
  }

  /**
   * Updates Mount Stamina on tick: sprinting drains Mount Stamina (NOT Player Energy),
   * while trotting or resting regenerates Mount Stamina smoothly.
   */
  tickMountStamina(params: {
    readonly deltaRealSeconds: number;
    readonly isMoving: boolean;
    readonly isSprinting: boolean;
    readonly weather?: WeatherType;
  }): { readonly mountStamina: number; readonly maxStamina: number; readonly usedMountStamina: boolean } {
    const mount = this.getActiveMount();
    if (mount === null) {
      return { mountStamina: 0, maxStamina: 0, usedMountStamina: false };
    }

    const spec = MOUNT_SPECS[mount.type];
    const weatherDrain =
      params.weather !== undefined ? WEATHER_SPECS[params.weather].staminaDrainMultiplier : 1.0;
    const bondEfficiency = Math.max(0.75, 1 - (mount.bondLevel - 1) * 0.025);

    let usedMountStamina = false;
    if (this.isMounted && params.isMoving && params.isSprinting && mount.stamina > 0) {
      const drain = spec.staminaDrainPerSec * weatherDrain * bondEfficiency * params.deltaRealSeconds;
      mount.stamina = Math.max(0, mount.stamina - drain);
      usedMountStamina = true;
    } else if (mount.stamina < mount.maxStamina) {
      const regenMult = params.isMoving ? 0.55 : 1.0;
      const regen = spec.staminaRegenPerSec * regenMult * (1 + (mount.bondLevel - 1) * 0.04) * params.deltaRealSeconds;
      mount.stamina = Math.min(mount.maxStamina, mount.stamina + regen);
    }

    return {
      mountStamina: Number(mount.stamina.toFixed(1)),
      maxStamina: mount.maxStamina,
      usedMountStamina,
    };
  }

  // === SADDLEBAG MANAGEMENT ===
  storeInSaddlebag(params: {
    readonly mountId: AnimalId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
  }): MountActionFeedback {
    const mount = this.mounts.get(params.mountId);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    const qty = Math.floor(params.quantity);
    if (qty <= 0 || !ITEM_BY_KEY.has(params.itemKey)) {
      return { ok: false, message: 'Invalid item or quantity.' };
    }
    const spec = MOUNT_SPECS[mount.type];
    const existing = mount.saddlebag.find(
      (s) => s.itemKey === params.itemKey && s.quality === params.quality
    );
    if (existing !== undefined) {
      existing.quantity += qty;
    } else {
      if (mount.saddlebag.length >= spec.saddlebagCapacitySlots) {
        return {
          ok: false,
          message: `${mount.name}'s saddlebag is full (${spec.saddlebagCapacitySlots}/${spec.saddlebagCapacitySlots} slots).`,
        };
      }
      mount.saddlebag.push({ itemKey: params.itemKey, quality: params.quality, quantity: qty });
    }
    const itemName = ITEM_BY_KEY.get(params.itemKey)?.name ?? params.itemKey;
    return {
      ok: true,
      message: `Packed ${qty}x ${itemName} (${params.quality}) into ${mount.name}'s saddlebag.`,
      mount,
    };
  }

  takeFromSaddlebag(params: {
    readonly mountId: AnimalId;
    readonly itemKey: string;
    readonly quality: ItemQuality;
    readonly quantity: number;
  }): MountActionFeedback {
    const mount = this.mounts.get(params.mountId);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    const qty = Math.floor(params.quantity);
    const idx = mount.saddlebag.findIndex(
      (s) => s.itemKey === params.itemKey && s.quality === params.quality
    );
    if (idx === -1) return { ok: false, message: 'Item not found in saddlebag.' };
    const slot = mount.saddlebag[idx]!;
    if (qty <= 0 || slot.quantity < qty) {
      return { ok: false, message: `Only ${slot.quantity}x available in saddlebag.` };
    }
    slot.quantity -= qty;
    if (slot.quantity <= 0) {
      mount.saddlebag.splice(idx, 1);
    }
    const itemName = ITEM_BY_KEY.get(params.itemKey)?.name ?? params.itemKey;
    return {
      ok: true,
      message: `Unpacked ${qty}x ${itemName} (${params.quality}) from ${mount.name}'s saddlebag.`,
      mount,
    };
  }

  // === STABLEMASTER SERVICES & MOUNT BOND ===
  boardMountAtStable(mountId: AnimalId, settlementId: SettlementId): MountActionFeedback {
    const mount = this.mounts.get(mountId);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    if (this.activeMountId === mountId && this.isMounted) {
      this.isMounted = false;
    }
    mount.stabledAtSettlementId = settlementId;
    mount.stamina = mount.maxStamina;
    return {
      ok: true,
      message: `Boarded ${mount.name} at the Stable — stamina restored to ${mount.maxStamina}/${mount.maxStamina}.`,
      mount,
    };
  }

  retrieveMountFromStable(mountId: AnimalId, outdoorPosition: TileCoord): MountActionFeedback {
    const mount = this.mounts.get(mountId);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    mount.stabledAtSettlementId = null;
    mount.parkedPosition = { x: outdoorPosition.x + 1.2, y: outdoorPosition.y + 0.5 };
    mount.stamina = mount.maxStamina;
    this.activeMountId = mount.id;
    return {
      ok: true,
      message: `Retrieved ${mount.name} from the Stable — rested and ready to ride.`,
      mount,
    };
  }

  feedMountForBond(mountId: AnimalId): MountActionFeedback {
    const mount = this.mounts.get(mountId);
    if (mount === undefined) return { ok: false, message: 'Mount not found.' };
    if (mount.fedToday) {
      return { ok: false, message: `${mount.name} has already enjoyed treats & grooming today.` };
    }
    mount.fedToday = true;
    mount.stamina = mount.maxStamina;
    const leveled = this.awardMountBondXp(mount, 50);
    return {
      ok: true,
      message: leveled
        ? `Groomed & fed ${mount.name}! Mount Bond reached Level ${mount.bondLevel}/10 (Max Stamina ${mount.maxStamina})!`
        : `Fed & groomed ${mount.name} (+50 Bond XP · Lv.${mount.bondLevel} · Full Stamina).`,
      mount,
    };
  }

  private awardMountBondXp(mount: RidingMount, amount: number): boolean {
    if (mount.bondLevel >= MAX_MOUNT_BOND) {
      mount.bondXp = MOUNT_BOND_XP_STEP;
      return false;
    }
    mount.bondXp += amount;
    let leveled = false;
    while (mount.bondXp >= MOUNT_BOND_XP_STEP && mount.bondLevel < MAX_MOUNT_BOND) {
      mount.bondXp -= MOUNT_BOND_XP_STEP;
      mount.bondLevel += 1;
      mount.maxStamina = computeMountMaxStamina(mount.type, mount.bondLevel);
      mount.stamina = mount.maxStamina;
      leveled = true;
    }
    if (mount.bondLevel >= MAX_MOUNT_BOND) {
      mount.bondXp = MOUNT_BOND_XP_STEP;
    }
    return leveled;
  }

  onOvernightPass(transition: OvernightPassPayload): {
    readonly expiredRentalIds: readonly AnimalId[];
    readonly restedMounts: number;
  } {
    const expiredRentalIds: AnimalId[] = [];
    let restedMounts = 0;

    for (const mount of Array.from(this.mounts.values())) {
      if (
        mount.isRented &&
        mount.rentalExpiresDay !== null &&
        transition.totalDaysElapsed >= mount.rentalExpiresDay
      ) {
        expiredRentalIds.push(mount.id);
        if (this.activeMountId === mount.id) {
          this.isMounted = false;
          this.activeMountId = null;
        }
        this.mounts.delete(mount.id);
        continue;
      }

      // Full overnight stamina recovery & stable grooming bonus
      mount.stamina = mount.maxStamina;
      if (mount.stabledAtSettlementId !== null) {
        this.awardMountBondXp(mount, 15);
      }
      mount.fedToday = false;
      restedMounts += 1;
    }

    if (this.activeMountId === null) {
      const next = this.getAllMounts().find((m) => m.stabledAtSettlementId === null);
      this.activeMountId = next?.id ?? null;
    }

    return { expiredRentalIds, restedMounts };
  }

  exportSaveState(): {
    readonly activeMountId: string | null;
    readonly isMounted: boolean;
    readonly nextMountSeq: number;
    readonly mounts: readonly RidingMount[];
    readonly wildMountTamingProgress: Readonly<Record<string, number>>;
  } {
    const progress: Record<string, number> = {};
    for (const [k, v] of this.wildMountTamingProgress.entries()) {
      progress[k] = v;
    }
    return {
      activeMountId: this.activeMountId,
      isMounted: this.isMounted,
      nextMountSeq: this.nextMountSeq,
      mounts: Array.from(this.mounts.values()).map((m) => ({
        ...m,
        parkedPosition: { ...m.parkedPosition },
        saddlebag: m.saddlebag.map((s) => ({ ...s })),
      })),
      wildMountTamingProgress: progress,
    };
  }

  applySaveState(saved: {
    readonly activeMountId: string | null;
    readonly isMounted: boolean;
    readonly nextMountSeq: number;
    readonly mounts: readonly {
      readonly id: string;
      readonly name: string;
      readonly type: MountType;
      readonly isRented: boolean;
      readonly rentalExpiresDay: number | null;
      readonly bondLevel: number;
      readonly bondXp: number;
      readonly stamina: number;
      readonly maxStamina: number;
      readonly stabledAtSettlementId: string | null;
      readonly parkedPosition: TileCoord;
      readonly fedToday: boolean;
      readonly saddlebag: readonly SaddlebagSlot[];
      readonly acquiredDay: number;
    }[];
    readonly wildMountTamingProgress: Readonly<Record<string, number>>;
  }): void {
    this.mounts.clear();
    this.nextMountSeq = Math.max(1, Math.round(saved.nextMountSeq));
    for (const m of saved.mounts) {
      const id = createAnimalId(m.id);
      this.mounts.set(id, {
        ...m,
        id,
        stabledAtSettlementId:
          m.stabledAtSettlementId !== null ? (m.stabledAtSettlementId as SettlementId) : null,
        parkedPosition: { ...m.parkedPosition },
        saddlebag: m.saddlebag.map((s) => ({ ...s })),
      });
    }
    this.activeMountId =
      saved.activeMountId !== null && this.mounts.has(createAnimalId(saved.activeMountId))
        ? createAnimalId(saved.activeMountId)
        : (this.getAllMounts()[0]?.id ?? null);
    this.isMounted = saved.isMounted && this.activeMountId !== null;
    this.wildMountTamingProgress.clear();
    for (const [k, v] of Object.entries(saved.wildMountTamingProgress)) {
      this.wildMountTamingProgress.set(k, Math.max(0, Math.min(100, Math.round(v))));
    }
  }
}
