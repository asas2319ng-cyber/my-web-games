import { OvernightPassPayload, RegionId, SeededRNG } from '@/core';
import {
  PHASE_6_GREAT_CALAMITIES_ENABLED,
  PHASE_6_GREAT_CALAMITY_CHANCE,
  WEATHER_SPECS,
  WeatherType,
} from '@/simulation/ecosystem/WeatherSystem';
import { BiomeType, MacroWorld } from '@/world/types';

export const WILDLIFE_ROLES = ['herbivore', 'predator', 'rare_magical'] as const;
export type WildlifeRole = (typeof WILDLIFE_ROLES)[number];

export const WILDLIFE_SPECIES_IDS = [
  'meadow_deer',
  'snow_hare',
  'highland_goat',
  'coastal_boar',
  'ash_tortoise',
  'timber_wolf',
  'frost_lynx',
  'cinder_hound',
  'crag_hawk',
  'wild_forest_fox',
  'wild_silver_owl',
  'wild_arcane_wisp',
  'wild_moss_sprite',
  'wild_baby_drake',
  'wild_dire_wolf',
  'wild_arcane_stag',
] as const;

export type WildlifeSpeciesId = (typeof WILDLIFE_SPECIES_IDS)[number];

export interface WildlifeSpeciesSpec {
  readonly id: WildlifeSpeciesId;
  readonly name: string;
  readonly role: WildlifeRole;
  readonly biomes: readonly BiomeType[];
  readonly baseDensity: number;
  readonly tameableAs?:
    | { readonly kind: 'pet'; readonly targetSpecies: 'ForestFox' | 'Owl' | 'ArcaneWisp' | 'MossSprite' | 'BabyDrake' }
    | { readonly kind: 'mount'; readonly targetSpecies: 'TamedDireWolf' | 'ArcaneStag' };
  readonly favoriteFoodItemKey: string;
  readonly tamingDifficulty: number; // 1 (gentle) .. 5 (legendary)
  readonly description: string;
}

export const WILDLIFE_SPECIES: Readonly<Record<WildlifeSpeciesId, WildlifeSpeciesSpec>> = {
  // === HERBIVORES ===
  meadow_deer: {
    id: 'meadow_deer',
    name: 'Greenvale Stag & Doe',
    role: 'herbivore',
    biomes: ['greenvale_meadow', 'eldoria_forest'],
    baseDensity: 26,
    favoriteFoodItemKey: 'orchard_apple',
    tamingDifficulty: 2,
    description: 'Gentle grazing herds keeping meadow glades pruned and wolves fed.',
  },
  snow_hare: {
    id: 'snow_hare',
    name: 'Frostpeak Snow Hare',
    role: 'herbivore',
    biomes: ['frostpeak_tundra', 'arcane_highlands'],
    baseDensity: 30,
    favoriteFoodItemKey: 'wheat_grain',
    tamingDifficulty: 1,
    description: 'Swift white-furred hares forming the primary prey base of northern mountains.',
  },
  highland_goat: {
    id: 'highland_goat',
    name: 'Crag Highland Goat',
    role: 'herbivore',
    biomes: ['arcane_highlands', 'frostpeak_tundra'],
    baseDensity: 20,
    favoriteFoodItemKey: 'wheat_grain',
    tamingDifficulty: 2,
    description: 'Sure-footed mountain grazers nimble on icy ledges.',
  },
  coastal_boar: {
    id: 'coastal_boar',
    name: 'Silver Coast Tusker',
    role: 'herbivore',
    biomes: ['silver_coast', 'eldoria_forest', 'greenvale_meadow'],
    baseDensity: 22,
    favoriteFoodItemKey: 'orchard_apple',
    tamingDifficulty: 3,
    description: 'Foraging woodland boars rooting for acorns and shoreline tubers.',
  },
  ash_tortoise: {
    id: 'ash_tortoise',
    name: 'Basalt Shell Tortoise',
    role: 'herbivore',
    biomes: ['ashenlands_volcanic'],
    baseDensity: 18,
    favoriteFoodItemKey: 'silverleaf_herb',
    tamingDifficulty: 2,
    description: 'Heat-hardy armored grazers thriving among volcanic scrub.',
  },

  // === PREDATORS ===
  timber_wolf: {
    id: 'timber_wolf',
    name: 'Eldoria Timber Wolf',
    role: 'predator',
    biomes: ['eldoria_forest', 'greenvale_meadow'],
    baseDensity: 8,
    favoriteFoodItemKey: 'raw_fish',
    tamingDifficulty: 3,
    description: 'Pack hunters regulating deer and boar populations across woodlands.',
  },
  frost_lynx: {
    id: 'frost_lynx',
    name: 'Frostpeak Snow Lynx',
    role: 'predator',
    biomes: ['frostpeak_tundra', 'arcane_highlands'],
    baseDensity: 6,
    favoriteFoodItemKey: 'raw_fish',
    tamingDifficulty: 4,
    description: 'Silent tufted-ear predator stalking northern snow hares.',
  },
  cinder_hound: {
    id: 'cinder_hound',
    name: 'Ashen Cinder Hound',
    role: 'predator',
    biomes: ['ashenlands_volcanic'],
    baseDensity: 6,
    favoriteFoodItemKey: 'smoked_fish',
    tamingDifficulty: 4,
    description: 'Fierce volcanic canine roaming cinder ridges.',
  },
  crag_hawk: {
    id: 'crag_hawk',
    name: 'Silver Coast Osprey Hawk',
    role: 'predator',
    biomes: ['silver_coast', 'greenvale_meadow'],
    baseDensity: 7,
    favoriteFoodItemKey: 'raw_fish',
    tamingDifficulty: 3,
    description: 'Keen-eyed raptor nesting on sea cliffs and hunting shoals.',
  },

  // === RARE MAGICAL / TAMEABLE FAUNA ===
  wild_forest_fox: {
    id: 'wild_forest_fox',
    name: 'Sylvan Forest Fox',
    role: 'rare_magical',
    biomes: ['eldoria_forest', 'greenvale_meadow', 'silver_coast'],
    baseDensity: 4,
    tameableAs: { kind: 'pet', targetSpecies: 'ForestFox' },
    favoriteFoodItemKey: 'orchard_apple',
    tamingDifficulty: 2,
    description: 'Clever russet fox capable of sniffing rare wild herbs; can be tamed as a pet.',
  },
  wild_silver_owl: {
    id: 'wild_silver_owl',
    name: 'Moonfeather Owl',
    role: 'rare_magical',
    biomes: ['eldoria_forest', 'frostpeak_tundra', 'greenvale_meadow'],
    baseDensity: 4,
    tameableAs: { kind: 'pet', targetSpecies: 'Owl' },
    favoriteFoodItemKey: 'raw_fish',
    tamingDifficulty: 2,
    description: 'Silent night scout spotting ore seams and herbs from above; tameable companion.',
  },
  wild_arcane_wisp: {
    id: 'wild_arcane_wisp',
    name: 'Leyline Arcane Wisp',
    role: 'rare_magical',
    biomes: ['arcane_highlands', 'eldoria_forest'],
    baseDensity: 3,
    tameableAs: { kind: 'pet', targetSpecies: 'ArcaneWisp' },
    favoriteFoodItemKey: 'mana_crystal',
    tamingDifficulty: 4,
    description: 'Gentle mote of living aether illuminating dark delves and restoring mana.',
  },
  wild_moss_sprite: {
    id: 'wild_moss_sprite',
    name: 'Verdant Moss Sprite',
    role: 'rare_magical',
    biomes: ['greenvale_meadow', 'eldoria_forest', 'silver_coast'],
    baseDensity: 3,
    tameableAs: { kind: 'pet', targetSpecies: 'MossSprite' },
    favoriteFoodItemKey: 'wildflower_honey',
    tamingDifficulty: 3,
    description: 'Shy nature spirit drawn to honeyclover and blooming orchards.',
  },
  wild_baby_drake: {
    id: 'wild_baby_drake',
    name: 'Ember Baby Drake',
    role: 'rare_magical',
    biomes: ['ashenlands_volcanic', 'arcane_highlands'],
    baseDensity: 2,
    tameableAs: { kind: 'pet', targetSpecies: 'BabyDrake' },
    favoriteFoodItemKey: 'smoked_fish',
    tamingDifficulty: 5,
    description: 'Fiery hatchling loyal to patient tamers; assists with ember breath and lantern glow.',
  },
  wild_dire_wolf: {
    id: 'wild_dire_wolf',
    name: 'Alpha Dire Wolf',
    role: 'rare_magical',
    biomes: ['eldoria_forest', 'frostpeak_tundra'],
    baseDensity: 2,
    tameableAs: { kind: 'mount', targetSpecies: 'TamedDireWolf' },
    favoriteFoodItemKey: 'smoked_fish',
    tamingDifficulty: 4,
    description: 'Swift giant woodland wolf; once tamed, sprints rapidly through dense forest trails.',
  },
  wild_arcane_stag: {
    id: 'wild_arcane_stag',
    name: 'Glimmering Arcane Stag',
    role: 'rare_magical',
    biomes: ['arcane_highlands', 'greenvale_meadow', 'eldoria_forest'],
    baseDensity: 2,
    tameableAs: { kind: 'mount', targetSpecies: 'ArcaneStag' },
    favoriteFoodItemKey: 'silverleaf_herb',
    tamingDifficulty: 5,
    description: 'Radiant horned forest sovereign drawn to Arcane Mist; legendary riding mount.',
  },
};

export interface RegionWildlifeState {
  readonly regionId: RegionId;
  readonly regionName: string;
  readonly biome: BiomeType;
  readonly populations: Record<string, number>;
  herbivoreCapacity: number;
  predatorCapacity: number;
  magicalCapacity: number;
  ecologicalBalanceLabel: 'Thriving' | 'Balanced' | 'Strained';
}

export interface WildTameEncounter {
  readonly speciesId: WildlifeSpeciesId;
  readonly spec: WildlifeSpeciesSpec;
  readonly regionId: RegionId;
  readonly populationCount: number;
}

export interface OvernightWildlifeReport {
  readonly totalHerbivores: number;
  readonly totalPredators: number;
  readonly totalRareMagical: number;
  readonly balancedRegionsCount: number;
  readonly greatCalamityTriggered: false;
}

/**
 * Biome-aware Wildlife & Food-Chain Ecosystem with strict Carrying Capacity bounds.
 * Phase 6 Rule: Great Calamities are locked at 0% (deferred to Phase 12 + Year 5+ guard).
 */
export class WildlifeSystem {
  private readonly regions = new Map<RegionId, RegionWildlifeState>();

  constructor(world: MacroWorld) {
    const rng = new SeededRNG(`${world.seed}::wildlife-init`);

    for (const region of world.regions) {
      const regRng = rng.fork(`wild:${region.id}`);
      const populations: Record<string, number> = {};
      let herbCap = 0;
      let predCap = 0;
      let magCap = 0;

      for (const spec of Object.values(WILDLIFE_SPECIES)) {
        if (!spec.biomes.includes(region.primaryBiome)) continue;
        const variance = 0.85 + regRng.nextFloat() * 0.3;
        const count = Math.max(1, Math.round(spec.baseDensity * variance));
        populations[spec.id] = count;
        if (spec.role === 'herbivore') herbCap += Math.round(spec.baseDensity * 1.45);
        else if (spec.role === 'predator') predCap += Math.round(spec.baseDensity * 1.45);
        else magCap += Math.round(spec.baseDensity * 1.6);
      }

      this.regions.set(region.id, {
        regionId: region.id,
        regionName: region.name,
        biome: region.primaryBiome,
        populations,
        herbivoreCapacity: Math.max(20, herbCap),
        predatorCapacity: Math.max(6, predCap),
        magicalCapacity: Math.max(4, magCap),
        ecologicalBalanceLabel: 'Balanced',
      });
    }
  }

  getGreatCalamityStatus(): {
    readonly enabledInPhase6: false;
    readonly probability: 0;
  } {
    return {
      enabledInPhase6: PHASE_6_GREAT_CALAMITIES_ENABLED,
      probability: PHASE_6_GREAT_CALAMITY_CHANCE,
    };
  }

  getRegionWildlife(regionId: RegionId): RegionWildlifeState | undefined {
    return this.regions.get(regionId);
  }

  getAllRegionWildlife(): readonly RegionWildlifeState[] {
    return Array.from(this.regions.values());
  }

  getTameableEncountersInRegion(regionId: RegionId): readonly WildTameEncounter[] {
    const state = this.regions.get(regionId);
    if (state === undefined) return [];
    const results: WildTameEncounter[] = [];
    for (const [idStr, count] of Object.entries(state.populations)) {
      if (count <= 0) continue;
      const spec = WILDLIFE_SPECIES[idStr as WildlifeSpeciesId];
      if (spec !== undefined && spec.tameableAs !== undefined) {
        results.push({
          speciesId: spec.id,
          spec,
          regionId,
          populationCount: count,
        });
      }
    }
    return results;
  }

  /**
   * Decrements wild population by 1 when a rare creature is successfully tamed (preserving minimum 1 wild breeding pair floor when >1).
   */
  recordCreatureTamed(regionId: RegionId, speciesId: WildlifeSpeciesId): void {
    const state = this.regions.get(regionId);
    if (state === undefined) return;
    const current = state.populations[speciesId] ?? 0;
    if (current > 1) {
      state.populations[speciesId] = current - 1;
    }
  }

  /**
   * Runs inside ON_OVERNIGHT_PASS:
   * Evaluates bounded herbivore logistic growth, prey-coupled predator balance,
   * and rare magical wildlife regeneration without ever exceeding Carrying Capacity.
   */
  onOvernightPass(params: {
    readonly transition: OvernightPassPayload;
    readonly floraHealthByRegion: ReadonlyMap<RegionId, number>;
    readonly weatherByRegion: ReadonlyMap<RegionId, WeatherType>;
    readonly rng: SeededRNG;
  }): OvernightWildlifeReport {
    const { transition, floraHealthByRegion, weatherByRegion, rng } = params;
    let totalHerbivores = 0;
    let totalPredators = 0;
    let totalRareMagical = 0;
    let balancedRegionsCount = 0;

    const winterFactor = transition.toSeason === 'Winter' ? 0.85 : 1.0;

    for (const state of this.regions.values()) {
      const regRng = rng.fork(`wild-pass:${transition.totalDaysElapsed}:${state.regionId}`);
      const floraHealth = floraHealthByRegion.get(state.regionId) ?? 0.8;
      const weather = weatherByRegion.get(state.regionId) ?? 'Sunny';
      const arcaneBoost = WEATHER_SPECS[weather].isArcaneWeather ? 1.25 : 1.0;

      const effectiveHerbCap = Math.max(12, Math.round(state.herbivoreCapacity * floraHealth * winterFactor));
      const effectivePredCap = Math.max(4, Math.round(state.predatorCapacity * (0.65 + 0.35 * floraHealth)));
      const effectiveMagCap = Math.max(3, Math.round(state.magicalCapacity * floraHealth * arcaneBoost));

      // Count current totals
      let herbCount = 0;
      let predCount = 0;
      let magCount = 0;
      for (const [idStr, count] of Object.entries(state.populations)) {
        const spec = WILDLIFE_SPECIES[idStr as WildlifeSpeciesId];
        if (spec === undefined) continue;
        if (spec.role === 'herbivore') herbCount += count;
        else if (spec.role === 'predator') predCount += count;
        else magCount += count;
      }

      const preyToPredatorRatio = predCount > 0 ? herbCount / predCount : 4.5;

      // Update each species smoothly within carrying capacities
      let nextHerb = 0;
      let nextPred = 0;
      let nextMag = 0;

      for (const idStr of Object.keys(state.populations)) {
        const spec = WILDLIFE_SPECIES[idStr as WildlifeSpeciesId];
        if (spec === undefined) continue;
        const current = state.populations[idStr] ?? 1;
        let updated = current;

        if (spec.role === 'herbivore') {
          const pressure = herbCount / Math.max(1, effectiveHerbCap);
          const predationLoss = preyToPredatorRatio < 2.5 ? -1 : 0;
          if (pressure < 0.82 && regRng.nextFloat() < 0.45 * floraHealth) {
            updated += 1;
          } else if (pressure > 1.05 && regRng.nextFloat() < 0.55) {
            updated -= 1;
          }
          updated += predationLoss;
          const speciesCap = Math.max(6, Math.round(spec.baseDensity * 1.5));
          updated = Math.max(3, Math.min(speciesCap, updated));
          nextHerb += updated;
        } else if (spec.role === 'predator') {
          const pressure = predCount / Math.max(1, effectivePredCap);
          if (preyToPredatorRatio >= 3.2 && pressure < 0.85 && regRng.nextFloat() < 0.3) {
            updated += 1;
          } else if ((preyToPredatorRatio < 2.2 || pressure > 1.02) && regRng.nextFloat() < 0.5) {
            updated -= 1;
          }
          const speciesCap = Math.max(3, Math.round(spec.baseDensity * 1.45));
          updated = Math.max(1, Math.min(speciesCap, updated));
          nextPred += updated;
        } else {
          const pressure = magCount / Math.max(1, effectiveMagCap);
          if (pressure < 0.9 && regRng.nextFloat() < 0.22 * arcaneBoost) {
            updated += 1;
          } else if (pressure > 1.05 && regRng.nextFloat() < 0.4) {
            updated -= 1;
          }
          const speciesCap = Math.max(2, Math.round(spec.baseDensity * 1.7));
          updated = Math.max(1, Math.min(speciesCap, updated));
          nextMag += updated;
        }

        state.populations[idStr] = updated;
      }

      const herbFill = nextHerb / Math.max(1, effectiveHerbCap);
      state.ecologicalBalanceLabel =
        herbFill >= 0.72 && floraHealth >= 0.7
          ? 'Thriving'
          : herbFill >= 0.45
            ? 'Balanced'
            : 'Strained';

      if (state.ecologicalBalanceLabel !== 'Strained') {
        balancedRegionsCount += 1;
      }

      totalHerbivores += nextHerb;
      totalPredators += nextPred;
      totalRareMagical += nextMag;
    }

    return {
      totalHerbivores,
      totalPredators,
      totalRareMagical,
      balancedRegionsCount,
      greatCalamityTriggered: false,
    };
  }

  exportSaveState(): readonly {
    readonly regionId: string;
    readonly populations: Readonly<Record<string, number>>;
  }[] {
    return Array.from(this.regions.values()).map((r) => ({
      regionId: r.regionId,
      populations: { ...r.populations },
    }));
  }

  applySaveState(
    saved: readonly {
      readonly regionId: string;
      readonly populations: Readonly<Record<string, number>>;
    }[]
  ): void {
    for (const entry of saved) {
      const target = this.regions.get(entry.regionId as RegionId);
      if (target === undefined) continue;
      for (const [speciesId, count] of Object.entries(entry.populations)) {
        if (speciesId in WILDLIFE_SPECIES) {
          target.populations[speciesId] = Math.max(1, Math.round(count));
        }
      }
    }
  }
}
