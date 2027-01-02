import { AnimalId, OvernightPassPayload, SeededRNG, createAnimalId } from '@/core';
import { WILDLIFE_SPECIES, WildlifeSpeciesId } from '@/simulation/ecosystem/WildlifeSystem';
import { TileCoord } from '@/world/types';

export const PET_SPECIES = [
  'Dog',
  'Cat',
  'Owl',
  'ForestFox',
  'ArcaneWisp',
  'BabyDrake',
  'MossSprite',
] as const;

export type PetSpecies = (typeof PET_SPECIES)[number];

export const PET_COMMANDS = ['Follow', 'StayAtHome', 'Guard'] as const;
export type PetCommand = (typeof PET_COMMANDS)[number];

export const PET_ABILITY_TAGS = [
  'auto_loot',
  'detect_rare_resources',
  'dungeon_light',
  'mana_regen',
  'combat_assist',
] as const;

export type PetAbilityTag = (typeof PET_ABILITY_TAGS)[number];

export interface PetSpeciesSpec {
  readonly species: PetSpecies;
  readonly displayName: string;
  readonly isMagical: boolean;
  readonly adoptionPriceGold: number | null; // null = wild-tame preferred (or sanctuary)
  readonly favoriteFoodItemKey: string;
  readonly abilities: readonly PetAbilityTag[];
  readonly baseAutoLootRadius: number;
  readonly baseResourceDetectRadius: number;
  readonly baseDungeonLightRadius: number;
  readonly baseManaRegenPerMin: number;
  readonly baseCombatAssistPower: number;
  readonly spriteColorPrimary: string;
  readonly spriteColorAccent: string;
  readonly description: string;
}

export const PET_SPECS: Readonly<Record<PetSpecies, PetSpeciesSpec>> = {
  Dog: {
    species: 'Dog',
    displayName: 'Hearth Hound',
    isMagical: false,
    adoptionPriceGold: 140,
    favoriteFoodItemKey: 'hearth_bread',
    abilities: ['auto_loot', 'combat_assist'],
    baseAutoLootRadius: 3.5,
    baseResourceDetectRadius: 0,
    baseDungeonLightRadius: 0,
    baseManaRegenPerMin: 0,
    baseCombatAssistPower: 14,
    spriteColorPrimary: '#b46934',
    spriteColorAccent: '#fde68a',
    description: 'Loyal farm hound that fetches dropped loot automatically and leaps to your defense in real-time combat.',
  },
  Cat: {
    species: 'Cat',
    displayName: 'Lantern Tabby Cat',
    isMagical: false,
    adoptionPriceGold: 120,
    favoriteFoodItemKey: 'raw_fish',
    abilities: ['auto_loot', 'detect_rare_resources'],
    baseAutoLootRadius: 3.0,
    baseResourceDetectRadius: 4.0,
    baseDungeonLightRadius: 0,
    baseManaRegenPerMin: 0,
    baseCombatAssistPower: 6,
    spriteColorPrimary: '#d97706',
    spriteColorAccent: '#fef3c7',
    description: 'Nimble hearth companion that gathers small drops and noses out hidden meadow forage.',
  },
  Owl: {
    species: 'Owl',
    displayName: 'Moonfeather Owl',
    isMagical: false,
    adoptionPriceGold: 210,
    favoriteFoodItemKey: 'raw_fish',
    abilities: ['detect_rare_resources', 'dungeon_light'],
    baseAutoLootRadius: 0,
    baseResourceDetectRadius: 8.5,
    baseDungeonLightRadius: 3.0,
    baseManaRegenPerMin: 0,
    baseCombatAssistPower: 8,
    spriteColorPrimary: '#cbd5e1',
    spriteColorAccent: '#f59e0b',
    description: 'Sharp-eyed nocturnal scout detecting rare herbs, ore veins, and glinting paths in dim caves.',
  },
  ForestFox: {
    species: 'ForestFox',
    displayName: 'Sylvan Forest Fox',
    isMagical: false,
    adoptionPriceGold: 260,
    favoriteFoodItemKey: 'orchard_apple',
    abilities: ['detect_rare_resources', 'auto_loot'],
    baseAutoLootRadius: 3.2,
    baseResourceDetectRadius: 7.5,
    baseDungeonLightRadius: 0,
    baseManaRegenPerMin: 0,
    baseCombatAssistPower: 9,
    spriteColorPrimary: '#ea580c',
    spriteColorAccent: '#fff7ed',
    description: 'Quick-footed woodland fox renowned for sniffing out rare Silverleaf herbs and scooping drops.',
  },
  ArcaneWisp: {
    species: 'ArcaneWisp',
    displayName: 'Leyline Arcane Wisp',
    isMagical: true,
    adoptionPriceGold: 420,
    favoriteFoodItemKey: 'mana_crystal',
    abilities: ['dungeon_light', 'mana_regen'],
    baseAutoLootRadius: 0,
    baseResourceDetectRadius: 4.0,
    baseDungeonLightRadius: 7.5,
    baseManaRegenPerMin: 4.5,
    baseCombatAssistPower: 10,
    spriteColorPrimary: '#38bdf8',
    spriteColorAccent: '#c084fc',
    description: 'Floating sphere of warm leyline light that illuminates dark dungeons and restores mana continuously.',
  },
  BabyDrake: {
    species: 'BabyDrake',
    displayName: 'Ember Baby Drake',
    isMagical: true,
    adoptionPriceGold: 560,
    favoriteFoodItemKey: 'smoked_fish',
    abilities: ['combat_assist', 'dungeon_light'],
    baseAutoLootRadius: 0,
    baseResourceDetectRadius: 0,
    baseDungeonLightRadius: 5.5,
    baseManaRegenPerMin: 1.2,
    baseCombatAssistPower: 22,
    spriteColorPrimary: '#ef4444',
    spriteColorAccent: '#fbbf24',
    description: 'Devoted winged drakelet supporting real-time fights with ember bursts while lighting dark vaults.',
  },
  MossSprite: {
    species: 'MossSprite',
    displayName: 'Verdant Moss Sprite',
    isMagical: true,
    adoptionPriceGold: 380,
    favoriteFoodItemKey: 'wildflower_honey',
    abilities: ['mana_regen', 'detect_rare_resources', 'auto_loot'],
    baseAutoLootRadius: 2.5,
    baseResourceDetectRadius: 7.0,
    baseDungeonLightRadius: 3.5,
    baseManaRegenPerMin: 3.5,
    baseCombatAssistPower: 7,
    spriteColorPrimary: '#22c55e',
    spriteColorAccent: '#a7f3d0',
    description: 'Gentle sylvan spirit restoring mana, revealing rare botanicals, and gathering dropped herbs.',
  },
};

export interface CompanionPet {
  readonly id: AnimalId;
  name: string;
  readonly species: PetSpecies;
  readonly origin: 'adopted' | 'tamed_wild';
  bondLevel: number; // 1..10
  bondXp: number; // 0..100 per level
  command: PetCommand;
  fedToday: boolean;
  pettedToday: boolean;
  position: TileCoord;
  homePosition: TileCoord;
  acquiredDay: number;
}

export interface ActivePetBonusSnapshot {
  readonly activePetId: AnimalId | null;
  readonly activePetName: string | null;
  readonly activePetSpecies: PetSpecies | null;
  readonly command: PetCommand | null;
  readonly bondLevel: number;
  readonly autoLootRadiusTiles: number;
  readonly rareResourceDetectRadiusTiles: number;
  readonly dungeonLightRadiusTiles: number;
  readonly manaRegenPerMinute: number;
  readonly combatAssistPower: number;
  readonly abilities: readonly PetAbilityTag[];
}

export interface PetActionFeedback {
  readonly ok: boolean;
  readonly message: string;
  readonly pet?: CompanionPet;
  readonly tamingProgress?: number;
  readonly tamedCompleted?: boolean;
}

const BOND_XP_PER_LEVEL = 100;
const MAX_BOND_LEVEL = 10;

/**
 * Headless Companion Pets & Wild Taming System.
 * Supports all 7 mundane & magical companion species, wild taming progress,
 * Bond Level 1-10 progression, Follow/StayAtHome/Guard commands, and live gameplay ability bonuses.
 */
export class PetCompanionSystem {
  private readonly pets = new Map<AnimalId, CompanionPet>();
  private readonly wildTamingProgress = new Map<string, number>();
  private activePetId: AnimalId | null = null;
  private nextPetSeq = 1;

  constructor(homePosition: TileCoord, seedStarterDog = true) {
    if (seedStarterDog) {
      const starter = this.createPetInternal('Dog', 'Bramble', 'adopted', homePosition, 0, 2);
      this.activePetId = starter.id;
    }
  }

  private createPetInternal(
    species: PetSpecies,
    name: string,
    origin: 'adopted' | 'tamed_wild',
    spawnPos: TileCoord,
    acquiredDay: number,
    initialBondLevel = 1
  ): CompanionPet {
    const id = createAnimalId(`pet:${this.nextPetSeq}`);
    this.nextPetSeq += 1;
    const pet: CompanionPet = {
      id,
      name: name.trim() || PET_SPECS[species].displayName,
      species,
      origin,
      bondLevel: Math.max(1, Math.min(MAX_BOND_LEVEL, initialBondLevel)),
      bondXp: 0,
      command: 'Follow',
      fedToday: false,
      pettedToday: false,
      position: { x: spawnPos.x - 1.1, y: spawnPos.y + 0.6 },
      homePosition: { x: spawnPos.x, y: spawnPos.y },
      acquiredDay,
    };
    this.pets.set(id, pet);
    if (this.activePetId === null) {
      this.activePetId = id;
    }
    return pet;
  }

  getAllPets(): readonly CompanionPet[] {
    return Array.from(this.pets.values());
  }

  getPetById(id: AnimalId): CompanionPet | undefined {
    return this.pets.get(id);
  }

  getActivePet(): CompanionPet | null {
    return this.activePetId !== null ? (this.pets.get(this.activePetId) ?? null) : null;
  }

  getTamingProgress(speciesId: WildlifeSpeciesId): number {
    return this.wildTamingProgress.get(speciesId) ?? 0;
  }

  getAllTamingProgress(): Readonly<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.wildTamingProgress.entries()) {
      out[k] = v;
    }
    return out;
  }

  setActivePet(id: AnimalId): PetActionFeedback {
    const pet = this.pets.get(id);
    if (pet === undefined) {
      return { ok: false, message: 'Companion pet not found.' };
    }
    this.activePetId = id;
    return {
      ok: true,
      message: `${pet.name} (${PET_SPECS[pet.species].displayName}) is now your active companion.`,
      pet,
    };
  }

  adoptPet(params: {
    readonly species: PetSpecies;
    readonly name?: string;
    readonly spawnPos: TileCoord;
    readonly currentDay: number;
  }): CompanionPet {
    const spec = PET_SPECS[params.species];
    const cleanName =
      params.name !== undefined && params.name.trim().length > 0
        ? params.name.trim()
        : `${spec.species} #${this.nextPetSeq}`;
    const created = this.createPetInternal(
      params.species,
      cleanName,
      'adopted',
      params.spawnPos,
      params.currentDay,
      1
    );
    this.activePetId = created.id;
    return created;
  }

  /**
   * Deterministic wild taming using favorite food + Nature affinity / patience.
   * Reaches 100% progress to tame wild fauna into a loyal Companion Pet.
   */
  attemptTameWildPet(params: {
    readonly wildSpeciesId: WildlifeSpeciesId;
    readonly offeredItemKey: string;
    readonly natureAffinityBonus?: number; // 0..25
    readonly customName?: string;
    readonly spawnPos: TileCoord;
    readonly currentDay: number;
    readonly rng: SeededRNG;
  }): PetActionFeedback {
    const wildSpec = WILDLIFE_SPECIES[params.wildSpeciesId];
    if (wildSpec.tameableAs === undefined || wildSpec.tameableAs.kind !== 'pet') {
      return { ok: false, message: `${wildSpec.name} cannot be tamed as a companion pet.` };
    }

    const isFavorite = params.offeredItemKey === wildSpec.favoriteFoodItemKey;
    const baseGain = isFavorite ? 42 : 16;
    const difficultyScale = 1 / (0.65 + wildSpec.tamingDifficulty * 0.18);
    const affinityBonus = Math.max(0, Math.min(25, params.natureAffinityBonus ?? 10));
    const rngVariance = params.rng.nextInt(4, 14);

    const prev = this.wildTamingProgress.get(params.wildSpeciesId) ?? 0;
    const gain = Math.max(10, Math.round((baseGain + affinityBonus + rngVariance) * difficultyScale));
    const nextProgress = Math.min(100, prev + gain);

    if (nextProgress >= 100) {
      this.wildTamingProgress.set(params.wildSpeciesId, 0);
      const targetSpecies = wildSpec.tameableAs.targetSpecies;
      const pet = this.createPetInternal(
        targetSpecies,
        params.customName ?? wildSpec.name,
        'tamed_wild',
        params.spawnPos,
        params.currentDay,
        2
      );
      this.activePetId = pet.id;
      return {
        ok: true,
        message: `Tamed wild ${wildSpec.name}! "${pet.name}" joined you as a loyal ${PET_SPECS[targetSpecies].displayName} (Bond Lv.${pet.bondLevel}).`,
        pet,
        tamingProgress: 100,
        tamedCompleted: true,
      };
    }

    this.wildTamingProgress.set(params.wildSpeciesId, nextProgress);
    return {
      ok: true,
      message: `${wildSpec.name} ${isFavorite ? 'loved the treat' : 'cautiously accepted the food'} — Taming Progress: ${nextProgress}% (+${gain}%).`,
      tamingProgress: nextProgress,
      tamedCompleted: false,
    };
  }

  renamePet(id: AnimalId, newName: string): PetActionFeedback {
    const pet = this.pets.get(id);
    if (pet === undefined) return { ok: false, message: 'Companion pet not found.' };
    const clean = newName.trim().slice(0, 28);
    if (clean.length === 0) return { ok: false, message: 'Pet name cannot be empty.' };
    pet.name = clean;
    return { ok: true, message: `Renamed companion to ${clean}.`, pet };
  }

  setPetCommand(id: AnimalId, command: PetCommand): PetActionFeedback {
    const pet = this.pets.get(id);
    if (pet === undefined) return { ok: false, message: 'Companion pet not found.' };
    pet.command = command;
    return {
      ok: true,
      message: `${pet.name} set to ${command === 'StayAtHome' ? 'Stay at Home' : command} mode.`,
      pet,
    };
  }

  feedPet(id: AnimalId, isFavoriteTreat = true): PetActionFeedback {
    const pet = this.pets.get(id);
    if (pet === undefined) return { ok: false, message: 'Companion pet not found.' };
    if (pet.fedToday) {
      return { ok: false, message: `${pet.name} is already full for today.` };
    }
    pet.fedToday = true;
    const xpGain = isFavoriteTreat ? 45 : 25;
    const leveled = this.awardBondXp(pet, xpGain);
    return {
      ok: true,
      message: leveled
        ? `Fed ${pet.name}! Bond rose to Level ${pet.bondLevel}/10!`
        : `Fed ${pet.name} (+${xpGain} Bond XP · Lv.${pet.bondLevel}).`,
      pet,
    };
  }

  petCompanion(id: AnimalId): PetActionFeedback {
    const pet = this.pets.get(id);
    if (pet === undefined) return { ok: false, message: 'Companion pet not found.' };
    if (pet.pettedToday) {
      return { ok: false, message: `${pet.name} already received plenty of affection today.` };
    }
    pet.pettedToday = true;
    const leveled = this.awardBondXp(pet, 30);
    return {
      ok: true,
      message: leveled
        ? `Petted ${pet.name}! Bond reached Level ${pet.bondLevel}/10!`
        : `Petted ${pet.name} (+30 Bond XP · Lv.${pet.bondLevel}).`,
      pet,
    };
  }

  private awardBondXp(pet: CompanionPet, amount: number): boolean {
    if (pet.bondLevel >= MAX_BOND_LEVEL) {
      pet.bondXp = BOND_XP_PER_LEVEL;
      return false;
    }
    pet.bondXp += amount;
    let leveled = false;
    while (pet.bondXp >= BOND_XP_PER_LEVEL && pet.bondLevel < MAX_BOND_LEVEL) {
      pet.bondXp -= BOND_XP_PER_LEVEL;
      pet.bondLevel += 1;
      leveled = true;
    }
    if (pet.bondLevel >= MAX_BOND_LEVEL) {
      pet.bondXp = BOND_XP_PER_LEVEL;
    }
    return leveled;
  }

  /**
   * Computes live passive/active gameplay bonuses granted by the currently active pet
   * (scaled by Bond Level 1-10 and active command).
   */
  getActivePetBonuses(): ActivePetBonusSnapshot {
    const pet = this.getActivePet();
    if (pet === null || pet.command === 'StayAtHome') {
      return {
        activePetId: pet?.id ?? null,
        activePetName: pet?.name ?? null,
        activePetSpecies: pet?.species ?? null,
        command: pet?.command ?? null,
        bondLevel: pet?.bondLevel ?? 0,
        autoLootRadiusTiles: 0,
        rareResourceDetectRadiusTiles: 0,
        dungeonLightRadiusTiles: 0,
        manaRegenPerMinute: 0,
        combatAssistPower: 0,
        abilities: pet !== null ? PET_SPECS[pet.species].abilities : [],
      };
    }

    const spec = PET_SPECS[pet.species];
    const bondScale = 1 + (pet.bondLevel - 1) * 0.08;
    const guardCombatBoost = pet.command === 'Guard' ? 1.25 : 1.0;

    return {
      activePetId: pet.id,
      activePetName: pet.name,
      activePetSpecies: pet.species,
      command: pet.command,
      bondLevel: pet.bondLevel,
      autoLootRadiusTiles: Number((spec.baseAutoLootRadius * bondScale).toFixed(2)),
      rareResourceDetectRadiusTiles: Number((spec.baseResourceDetectRadius * bondScale).toFixed(2)),
      dungeonLightRadiusTiles: Number((spec.baseDungeonLightRadius * bondScale).toFixed(2)),
      manaRegenPerMinute: Number((spec.baseManaRegenPerMin * bondScale).toFixed(2)),
      combatAssistPower: Math.round(spec.baseCombatAssistPower * bondScale * guardCombatBoost),
      abilities: spec.abilities,
    };
  }

  /**
   * Smoothly guides following pets behind the player on tick.
   */
  tickFollowerPosition(deltaRealSeconds: number, playerPosition: TileCoord): void {
    const pet = this.getActivePet();
    if (pet === null) return;
    if (pet.command === 'StayAtHome') {
      pet.position = { ...pet.homePosition };
      return;
    }

    const desiredX = playerPosition.x - 1.15;
    const desiredY = playerPosition.y + 0.65;
    const dx = desiredX - pet.position.x;
    const dy = desiredY - pet.position.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 14) {
      // Snap cleanly after Waystone warp or fast mount sprint
      pet.position = { x: desiredX, y: desiredY };
      return;
    }
    if (dist > 0.25) {
      const followRate = Math.min(1, deltaRealSeconds * 6.5);
      pet.position = {
        x: pet.position.x + dx * followRate,
        y: pet.position.y + dy * followRate,
      };
    }
  }

  onOvernightPass(transition?: OvernightPassPayload): void {
    void transition;
    for (const pet of this.pets.values()) {
      if (pet.fedToday && pet.pettedToday) {
        this.awardBondXp(pet, 15);
      }
      pet.fedToday = false;
      pet.pettedToday = false;
    }
  }

  exportSaveState(): {
    readonly activePetId: string | null;
    readonly nextPetSeq: number;
    readonly pets: readonly CompanionPet[];
    readonly wildTamingProgress: Readonly<Record<string, number>>;
  } {
    return {
      activePetId: this.activePetId,
      nextPetSeq: this.nextPetSeq,
      pets: Array.from(this.pets.values()).map((p) => ({
        ...p,
        position: { ...p.position },
        homePosition: { ...p.homePosition },
      })),
      wildTamingProgress: this.getAllTamingProgress(),
    };
  }

  applySaveState(saved: {
    readonly activePetId: string | null;
    readonly nextPetSeq: number;
    readonly pets: readonly {
      readonly id: string;
      readonly name: string;
      readonly species: PetSpecies;
      readonly origin: 'adopted' | 'tamed_wild';
      readonly bondLevel: number;
      readonly bondXp: number;
      readonly command: PetCommand;
      readonly fedToday: boolean;
      readonly pettedToday: boolean;
      readonly position: TileCoord;
      readonly homePosition: TileCoord;
      readonly acquiredDay: number;
    }[];
    readonly wildTamingProgress: Readonly<Record<string, number>>;
  }): void {
    this.pets.clear();
    this.nextPetSeq = Math.max(1, Math.round(saved.nextPetSeq));
    for (const p of saved.pets) {
      const id = createAnimalId(p.id);
      this.pets.set(id, {
        ...p,
        id,
        position: { ...p.position },
        homePosition: { ...p.homePosition },
      });
    }
    this.activePetId =
      saved.activePetId !== null && this.pets.has(createAnimalId(saved.activePetId))
        ? createAnimalId(saved.activePetId)
        : (this.getAllPets()[0]?.id ?? null);
    this.wildTamingProgress.clear();
    for (const [k, v] of Object.entries(saved.wildTamingProgress)) {
      this.wildTamingProgress.set(k, Math.max(0, Math.min(100, Math.round(v))));
    }
  }
}
