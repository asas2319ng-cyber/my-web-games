import { GrimoireId, NpcId, SeededRNG, SettlementId, SpellId } from '@/core';
import { OccupationId } from '@/data/definitions/occupations';
import {
  BOOK_BY_KEY,
  MasterDisciplineId,
} from '@/data/definitions/grimoires';
import { SpellBranchId, getSpellByKeyOrThrow } from '@/data/definitions/spells';
import { PopulationWorldState } from '@/simulation/population/types';
import { RelationshipGraph } from '@/simulation/relationships/RelationshipGraph';
import { MacroWorld, TileCoord } from '@/world/types';

export type MasterCategory = 'arcane_branch' | 'martial_arms' | 'grand_craft';

export const DISCIPLE_RANK_LABELS: readonly string[] = [
  'Uninitiated',
  'Accepted Disciple',
  'Sworn Disciple',
  'Senior Disciple',
  'Lineage Heir',
] as const;

export interface MasterSuccessionTask {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly rewardGold: number;
  readonly rewardRespect: number;
  readonly targetDiscipleRank: number;
  readonly requirementHint: string;
}

export interface GrandMasterTemplate {
  readonly masterId: MasterDisciplineId;
  readonly titlePrefix: string;
  readonly disciplineName: string;
  readonly category: MasterCategory;
  readonly branch?: SpellBranchId;
  readonly preferredOccupations: readonly OccupationId[];
  readonly preferredBiomeHint: string;
  readonly dwellingLabel: string;
  readonly requiredTrust: number;
  readonly requiredRespect: number;
  readonly trialTitle: string;
  readonly trialDescription: string;
  readonly trialGoldFee: number;
  readonly trialMinSpellsInBranch: number;
  readonly baseTrainingDiscountRatio: number; // e.g., 0.25 = 25% off
  readonly signatureSpellKey: string;
  readonly signatureWeaponKey?: string;
  readonly privateBookKeys: readonly string[];
  readonly successionTasks: readonly MasterSuccessionTask[];
}

export interface WorldGrandMaster {
  readonly masterId: MasterDisciplineId;
  readonly npcId: NpcId;
  readonly npcName: string;
  readonly title: string;
  readonly disciplineName: string;
  readonly category: MasterCategory;
  readonly branch?: SpellBranchId;
  readonly settlementId: SettlementId;
  readonly settlementName: string;
  readonly regionName: string;
  readonly dwellingLabel: string;
  readonly position: TileCoord;
  readonly requiredTrust: number;
  readonly requiredRespect: number;
  readonly trialTitle: string;
  readonly trialDescription: string;
  readonly trialGoldFee: number;
  readonly trialMinSpellsInBranch: number;
  readonly baseTrainingDiscountRatio: number;
  readonly signatureSpellId: SpellId;
  readonly signatureWeaponKey?: string;
  readonly privateBookIds: readonly GrimoireId[];
  readonly successionTasks: readonly MasterSuccessionTask[];
}

export interface ActiveApprenticeship {
  readonly masterId: MasterDisciplineId;
  readonly npcId: NpcId;
  readonly acceptedDay: number;
  discipleRank: number; // 1..4
  lessonsCompleted: number;
  completedTaskIds: string[];
}

export interface ApprenticeshipActionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly master?: WorldGrandMaster;
  readonly unlockedSpellId?: SpellId;
  readonly unlockedWeaponKey?: string;
  readonly goldSpent?: number;
}

export interface ApprenticeshipSaveState {
  readonly passedTrialMasterIds: string[];
  readonly apprenticeships: ActiveApprenticeship[];
}

const GRAND_MASTER_TEMPLATES: readonly GrandMasterTemplate[] = [
  {
    masterId: 'master:elemental',
    titlePrefix: 'Grandmaster of the Quad-Elements',
    disciplineName: 'Elemental Arts (Fire · Ice · Storm · Earth)',
    category: 'arcane_branch',
    branch: 'Elemental',
    preferredOccupations: ['TowerMage', 'Enchanter', 'Scholar'],
    preferredBiomeHint: 'ashenlands_volcanic',
    dwellingLabel: 'Caldera Elemental Spire',
    requiredTrust: 35,
    requiredRespect: 30,
    trialTitle: 'Trial of the Four Brazier Sparks',
    trialDescription:
      'Channel steady elemental control (know at least 1 Elemental spell or prove your discipline).',
    trialGoldFee: 40,
    trialMinSpellsInBranch: 1,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'magma_pillar',
    privateBookKeys: ['master_elemental_folio'],
    successionTasks: [
      {
        id: 'task:elem_1',
        title: 'Temper the Elemental Lattice',
        description: 'Demonstrate sustained casting discipline and complete 2 tutoring sessions.',
        rewardGold: 120,
        rewardRespect: 15,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — deepens Elemental Mastery & discount to 35%',
      },
      {
        id: 'task:elem_2',
        title: 'Harmonize Caldera & Glacier',
        description: 'Study the Grandmaster’s private Tempest & Caldera folio.',
        rewardGold: 220,
        rewardRespect: 25,
        targetDiscipleRank: 3,
        requirementHint: 'Optional Lineage Task — unlocks Senior Disciple (45% discount)',
      },
    ],
  },
  {
    masterId: 'master:arcane',
    titlePrefix: 'Arch-Geometer of the Ley Tower',
    disciplineName: 'Pure Arcane Geometry',
    category: 'arcane_branch',
    branch: 'Arcane',
    preferredOccupations: ['TowerMage', 'Scholar', 'Scribe'],
    preferredBiomeHint: 'arcane_highlands',
    dwellingLabel: 'Octagram Observatory Tower',
    requiredTrust: 35,
    requiredRespect: 35,
    trialTitle: 'Trial of the Eight-Pointed Ley',
    trialDescription:
      'Trace a clean geometric ward without spilling mana (know at least 1 Arcane spell).',
    trialGoldFee: 45,
    trialMinSpellsInBranch: 1,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'runic_fortress',
    privateBookKeys: ['tower_geometries_vol_ii'],
    successionTasks: [
      {
        id: 'task:arc_1',
        title: 'Calibrate the Starlight Prism',
        description: 'Assist the Arch-Geometer in aligning the tower’s leyline mirrors.',
        rewardGold: 130,
        rewardRespect: 18,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — advances Arcane Disciple Rank',
      },
    ],
  },
  {
    masterId: 'master:nature',
    titlePrefix: 'Verdant Keeper of the Wilds',
    disciplineName: 'Nature, Harvest & Wild Kinship',
    category: 'arcane_branch',
    branch: 'Nature',
    preferredOccupations: ['Herbalist', 'Farmer', 'Healer'],
    preferredBiomeHint: 'eldoria_forest',
    dwellingLabel: 'Moss-Roofed Grove Cottage',
    requiredTrust: 28,
    requiredRespect: 25,
    trialTitle: 'Trial of the Dew & Sprout',
    trialDescription:
      'Show gentle harmony toward loam and wild beasts (know at least 1 Nature spell).',
    trialGoldFee: 30,
    trialMinSpellsInBranch: 1,
    baseTrainingDiscountRatio: 0.3,
    signatureSpellKey: 'worldtree_sanctuary',
    signatureWeaponKey: 'sylvan_starbow',
    privateBookKeys: ['master_nature_chronicle'],
    successionTasks: [
      {
        id: 'task:nat_1',
        title: 'Bless the Seasonal Furrows',
        description: 'Practice Verdancy irrigation across local homesteads and tend companions.',
        rewardGold: 110,
        rewardRespect: 20,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — grants Sylvan Starlight Bow blessing',
      },
    ],
  },
  {
    masterId: 'master:healing_light',
    titlePrefix: 'High Prelate of the Dawnstar',
    disciplineName: 'Healing, Wards & Radiant Light',
    category: 'arcane_branch',
    branch: 'HealingLight',
    preferredOccupations: ['Healer', 'Apothecary', 'Scholar'],
    preferredBiomeHint: 'greenvale_meadow',
    dwellingLabel: 'Dawnstar Sanctuary Chapel',
    requiredTrust: 30,
    requiredRespect: 30,
    trialTitle: 'Trial of the Lantern & Chalice',
    trialDescription:
      'Demonstrate restorative compassion (know at least 1 Healing & Light spell).',
    trialGoldFee: 30,
    trialMinSpellsInBranch: 1,
    baseTrainingDiscountRatio: 0.28,
    signatureSpellKey: 'seraphic_benediction',
    privateBookKeys: ['royal_dawnstar_psalter'],
    successionTasks: [
      {
        id: 'task:light_1',
        title: 'Vigil of the Lantern',
        description: 'Carry consecrated light into dark frontiers and mend wounded travelers.',
        rewardGold: 135,
        rewardRespect: 20,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — deepens Radiant healing potency',
      },
    ],
  },
  {
    masterId: 'master:shadow_curse',
    titlePrefix: 'Veiled Whisperer of Dusk',
    disciplineName: 'Shadowcraft & Forbidden Hexes',
    category: 'arcane_branch',
    branch: 'ShadowCurse',
    preferredOccupations: ['BlackMarketBroker', 'Scout', 'Alchemist'],
    preferredBiomeHint: 'silver_coast',
    dwellingLabel: 'Fog-Shrouded Tide Cellar',
    requiredTrust: 40,
    requiredRespect: 35,
    trialTitle: 'Trial of the Quiet Silhouette',
    trialDescription:
      'Prove discretion and nerve in the nocturnal district without alerting city watchmen.',
    trialGoldFee: 55,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'eclipse_coffin',
    privateBookKeys: ['tome_shadow_master_reap'],
    successionTasks: [
      {
        id: 'task:shd_1',
        title: 'Master the Unseen Stride',
        description: 'Study shadow geometry strictly outside lawful city walls.',
        rewardGold: 150,
        rewardRespect: 20,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — unlocks Senior Dusk privileges',
      },
    ],
  },
  {
    masterId: 'master:spatial_utility',
    titlePrefix: 'Horizon Weaver of the Waystones',
    disciplineName: 'Spatial Rifts & Waystone Craft',
    category: 'arcane_branch',
    branch: 'SpatialUtility',
    preferredOccupations: ['Cartographer', 'TowerMage', 'Scribe'],
    preferredBiomeHint: 'greenvale_meadow',
    dwellingLabel: 'Waystone Meridian Cabin',
    requiredTrust: 30,
    requiredRespect: 28,
    trialTitle: 'Trial of the Folded Pace',
    trialDescription:
      'Perform a crisp Blink fold and demonstrate attunement to the Waystone lattice.',
    trialGoldFee: 35,
    trialMinSpellsInBranch: 1,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'grand_dimensional_chest',
    privateBookKeys: ['wayfarer_atlas_folds'],
    successionTasks: [
      {
        id: 'task:spa_1',
        title: 'Chart the Ley Meridians',
        description: 'Map attuned Waystones and practice astral vault summoning.',
        rewardGold: 125,
        rewardRespect: 18,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — boosts Spatial apprenticeship standing',
      },
    ],
  },
  {
    masterId: 'master:ancient_forbidden',
    titlePrefix: 'Hermit Sage of the First Era',
    disciplineName: 'Lost Ancient & Forbidden High-Magic',
    category: 'arcane_branch',
    branch: 'AncientForbidden',
    preferredOccupations: ['TowerMage', 'Scholar', 'VillageElder'],
    preferredBiomeHint: 'arcane_highlands',
    dwellingLabel: 'Secluded Star-Ruins Hermitage',
    requiredTrust: 55,
    requiredRespect: 50,
    trialTitle: 'Trial of the Seven Echoes',
    trialDescription:
      'Prove broad wisdom across arcane studies (requires 8+ total spells learned or deep trust).',
    trialGoldFee: 90,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.3,
    signatureSpellKey: 'aetherial_ascension',
    privateBookKeys: ['master_ancient_tablets'],
    successionTasks: [
      {
        id: 'task:anc_1',
        title: 'Echoes of the First Archons',
        description: 'Study the Star-Sovereign Tablets and preserve balance across the realm.',
        rewardGold: 300,
        rewardRespect: 30,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — opens Heir of the First Era title',
      },
    ],
  },
  {
    masterId: 'master:sword_arts',
    titlePrefix: 'Grand Blademaster of the Realm',
    disciplineName: 'Swordsmanship & Spellblade Weapon Arts',
    category: 'martial_arms',
    preferredOccupations: ['Knight', 'FreelanceAdventurer', 'RoadPatrol'],
    preferredBiomeHint: 'greenvale_meadow',
    dwellingLabel: 'Riverside Blade Pavilion',
    requiredTrust: 32,
    requiredRespect: 32,
    trialTitle: 'Trial of the Twin-Arc Stance',
    trialDescription:
      'Hold steady footing through a sparring salute and demonstrate Weapon Art discipline.',
    trialGoldFee: 40,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'arcane_weapon_infusion',
    signatureWeaponKey: 'sunfire_longsword',
    privateBookKeys: ['tome_swordmaster_lineage'],
    successionTasks: [
      {
        id: 'task:swd_1',
        title: 'Hone the Solstice Edge',
        description: 'Practice Weapon Arts and forge a socketed blade worthy of the pavilion.',
        rewardGold: 160,
        rewardRespect: 22,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — grants Sunfire Covenant Blade access',
      },
    ],
  },
  {
    masterId: 'master:heavy_arms',
    titlePrefix: 'Runic Warlord of the Peaks',
    disciplineName: 'Greatsword, Spear, Axe & Hammer Arts',
    category: 'martial_arms',
    preferredOccupations: ['Knight', 'TownGuard', 'Armorsmith'],
    preferredBiomeHint: 'frostpeak_tundra',
    dwellingLabel: 'Frostpeak Watch Redoubt',
    requiredTrust: 34,
    requiredRespect: 34,
    trialTitle: 'Trial of the Mountain Stance',
    trialDescription:
      'Endure the highland chill and swing a balanced heavy-arms form without wavering.',
    trialGoldFee: 40,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.25,
    signatureSpellKey: 'quake_stomp',
    signatureWeaponKey: 'frostpeak_battleaxe',
    privateBookKeys: [],
    successionTasks: [
      {
        id: 'task:hvy_1',
        title: 'Shatter the Glacial Boulder',
        description: 'Imbue a heavy weapon with an Earth or Frost rune and execute its Weapon Art.',
        rewardGold: 155,
        rewardRespect: 22,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — deepens Heavy Arms mastery',
      },
    ],
  },
  {
    masterId: 'master:blacksmith',
    titlePrefix: 'Master Runesmith of the Anvil',
    disciplineName: 'Runic Blacksmithing & Weapon Enchanting',
    category: 'grand_craft',
    preferredOccupations: ['Blacksmith', 'Enchanter', 'Armorsmith'],
    preferredBiomeHint: 'ashenlands_volcanic',
    dwellingLabel: 'Ember-Forge Grand Smithy',
    requiredTrust: 30,
    requiredRespect: 30,
    trialTitle: 'Trial of the Singing Quench',
    trialDescription:
      'Inspect forge-heat and socket or temper a magical weapon with crisp precision.',
    trialGoldFee: 35,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.35,
    signatureSpellKey: 'master_reforge_mend',
    signatureWeaponKey: 'forgeheart_runic_hammer',
    privateBookKeys: ['tome_runesmith_hammer'],
    successionTasks: [
      {
        id: 'task:smth_1',
        title: 'Forge a Resonant Runeblade',
        description: 'Enhance a magic weapon and channel a rune crystal cleanly into its socket.',
        rewardGold: 170,
        rewardRespect: 24,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — raises Enchanting & Forge discount to 45%',
      },
    ],
  },
  {
    masterId: 'master:alchemist',
    titlePrefix: 'Grand Alchemist of the Alembic',
    disciplineName: 'High Alchemy, Arcane Inks & Elixirs',
    category: 'grand_craft',
    preferredOccupations: ['Alchemist', 'Apothecary', 'Enchanter'],
    preferredBiomeHint: 'silver_coast',
    dwellingLabel: 'Starlight Glasshouse Conservatory',
    requiredTrust: 30,
    requiredRespect: 28,
    trialTitle: 'Trial of the Azure Distillate',
    trialDescription:
      'Balance herb, mana dew, and crystal powder without scorching the alembic.',
    trialGoldFee: 35,
    trialMinSpellsInBranch: 0,
    baseTrainingDiscountRatio: 0.3,
    signatureSpellKey: 'mana_siphon',
    signatureWeaponKey: 'silverleaf_wand',
    privateBookKeys: [],
    successionTasks: [
      {
        id: 'task:alch_1',
        title: 'Distill Starlight Elixir',
        description: 'Study arcane inks and prepare restorative elixirs for travelers.',
        rewardGold: 140,
        rewardRespect: 20,
        targetDiscipleRank: 2,
        requirementHint: 'Optional Lineage Task — expands Alchemy tutoring benefits',
      },
    ],
  },
];

/**
 * Pure headless Phase 7 Master-Disciple Apprenticeship System.
 * Deterministically assigns 11 Grand Masters across real world NPCs & settlements
 * (7 Arcane Branches + 2 Martial Weapon Masters + 2 Grand Craft Masters).
 * Zero React/DOM/Canvas imports, zero Math.random().
 */
export class ApprenticeshipSystem {
  private readonly masters: WorldGrandMaster[] = [];
  private readonly masterById = new Map<MasterDisciplineId, WorldGrandMaster>();
  private readonly masterByNpcId = new Map<NpcId, WorldGrandMaster>();

  private readonly passedTrialMasterIds = new Set<MasterDisciplineId>();
  private readonly apprenticeships = new Map<MasterDisciplineId, ActiveApprenticeship>();

  constructor(world: MacroWorld, population: PopulationWorldState) {
    this.seedGrandMasters(world, population);
  }

  private seedGrandMasters(world: MacroWorld, population: PopulationWorldState): void {
    const rng = new SeededRNG(`${world.seed}::phase7-grand-masters-v3`);
    const usedNpcIds = new Set<NpcId>();
    const regionBiomeById = new Map(world.regions.map((r) => [r.id, r.primaryBiome]));

    // Ensure at least 2 approachable masters reside in/near the starter settlement so players can immediately meet one!
    const starterSettlement = world.settlementById.get(world.starterSettlementId);

    for (let idx = 0; idx < GRAND_MASTER_TEMPLATES.length; idx += 1) {
      const tpl = GRAND_MASTER_TEMPLATES[idx]!;
      const candidates = population.allNpcs.filter(
        (npc) =>
          !usedNpcIds.has(npc.id) &&
          (npc.lifeStage === 'Adult' || npc.lifeStage === 'Elder')
      );

      // Score candidates deterministically by occupation match, biome match, and age/wisdom
      let bestNpc = candidates[0];
      let bestScore = Number.NEGATIVE_INFINITY;
      const preferStarter = idx === 0 || idx === 7; // Elemental & Sword Masters near starter hub for cozy discovery

      for (const npc of candidates) {
        let score = 0;
        const occIdx = tpl.preferredOccupations.indexOf(npc.occupationId);
        if (occIdx !== -1) score += 60 - occIdx * 12;
        if (npc.lifeStage === 'Elder') score += 16;
        score += npc.socialTier * 4;

        const settlement = world.settlementById.get(npc.homeSettlementId);
        if (settlement !== undefined) {
          const biome = regionBiomeById.get(settlement.regionId);
          if (preferStarter && starterSettlement !== undefined) {
            if (settlement.id === starterSettlement.id) score += 75;
          } else if (biome === tpl.preferredBiomeHint) {
            score += 34;
          }
        }
        // Small deterministic tie-breaker
        score += rng.nextFloat() * 4;

        if (score > bestScore) {
          bestScore = score;
          bestNpc = npc;
        }
      }

      if (bestNpc === undefined) continue;
      usedNpcIds.add(bestNpc.id);

      const settlement = world.settlementById.get(bestNpc.homeSettlementId) ?? world.settlements[0]!;
      const region = world.regionById.get(settlement.regionId) ?? world.regions[0]!;
      const privateBookIds: GrimoireId[] = [];
      for (const key of tpl.privateBookKeys) {
        const book = BOOK_BY_KEY.get(key);
        if (book !== undefined) privateBookIds.push(book.id);
      }

      const master: WorldGrandMaster = {
        masterId: tpl.masterId,
        npcId: bestNpc.id,
        npcName: bestNpc.fullName,
        title: `${tpl.titlePrefix} ${bestNpc.fullName}`,
        disciplineName: tpl.disciplineName,
        category: tpl.category,
        ...(tpl.branch !== undefined ? { branch: tpl.branch } : {}),
        settlementId: settlement.id,
        settlementName: settlement.name,
        regionName: region.name,
        dwellingLabel: `${tpl.dwellingLabel} · ${settlement.name}`,
        position: { ...bestNpc.tilePosition },
        requiredTrust: tpl.requiredTrust,
        requiredRespect: tpl.requiredRespect,
        trialTitle: tpl.trialTitle,
        trialDescription: tpl.trialDescription,
        trialGoldFee: tpl.trialGoldFee,
        trialMinSpellsInBranch: tpl.trialMinSpellsInBranch,
        baseTrainingDiscountRatio: tpl.baseTrainingDiscountRatio,
        signatureSpellId: getSpellByKeyOrThrow(tpl.signatureSpellKey).id,
        ...(tpl.signatureWeaponKey !== undefined
          ? { signatureWeaponKey: tpl.signatureWeaponKey }
          : {}),
        privateBookIds,
        successionTasks: tpl.successionTasks,
      };

      this.masters.push(master);
      this.masterById.set(master.masterId, master);
      this.masterByNpcId.set(master.npcId, master);
    }
  }

  getAllMasters(): readonly WorldGrandMaster[] {
    return this.masters;
  }

  getMasterById(masterId: MasterDisciplineId): WorldGrandMaster | undefined {
    return this.masterById.get(masterId);
  }

  getMasterByNpcId(npcId: NpcId): WorldGrandMaster | undefined {
    return this.masterByNpcId.get(npcId);
  }

  hasPassedTrial(masterId: MasterDisciplineId): boolean {
    return this.passedTrialMasterIds.has(masterId);
  }

  getApprenticeship(masterId: MasterDisciplineId): ActiveApprenticeship | undefined {
    return this.apprenticeships.get(masterId);
  }

  getAllApprenticeships(): readonly ActiveApprenticeship[] {
    return Array.from(this.apprenticeships.values());
  }

  isDiscipleOf(masterId: MasterDisciplineId, minRank = 1): boolean {
    const app = this.apprenticeships.get(masterId);
    return app !== undefined && app.discipleRank >= minRank;
  }

  /**
   * Computes best active training/enchanting fee discount across the player's current apprenticeships.
   */
  getBestDiscountRatio(preferredMasterId?: MasterDisciplineId): number {
    if (preferredMasterId !== undefined) {
      const app = this.apprenticeships.get(preferredMasterId);
      const master = this.masterById.get(preferredMasterId);
      if (app !== undefined && master !== undefined) {
        return Math.min(0.5, master.baseTrainingDiscountRatio + (app.discipleRank - 1) * 0.08);
      }
    }
    let best = 0;
    for (const app of this.apprenticeships.values()) {
      const master = this.masterById.get(app.masterId);
      if (master === undefined) continue;
      const ratio = Math.min(0.5, master.baseTrainingDiscountRatio + (app.discipleRank - 1) * 0.08);
      if (ratio > best) best = ratio;
    }
    return Number(best.toFixed(2));
  }

  /**
   * Checks whether the player currently meets Trust/Respect OR passed the Master's Initiation Trial.
   */
  evaluateEligibility(params: {
    readonly masterId: MasterDisciplineId;
    readonly relationships: RelationshipGraph;
  }): {
    readonly eligible: boolean;
    readonly viaTrustRespect: boolean;
    readonly viaTrial: boolean;
    readonly currentTrust: number;
    readonly currentRespect: number;
    readonly reason: string;
  } {
    const master = this.masterById.get(params.masterId);
    if (master === undefined) {
      return {
        eligible: false,
        viaTrustRespect: false,
        viaTrial: false,
        currentTrust: 0,
        currentRespect: 0,
        reason: 'Grand Master not found.',
      };
    }

    const edge = params.relationships.getPlayerRelationship(master.npcId);
    const viaTrustRespect =
      edge.trust >= master.requiredTrust && edge.respect >= master.requiredRespect;
    const viaTrial = this.passedTrialMasterIds.has(master.masterId);

    if (viaTrustRespect || viaTrial) {
      return {
        eligible: true,
        viaTrustRespect,
        viaTrial,
        currentTrust: edge.trust,
        currentRespect: edge.respect,
        reason: viaTrustRespect
          ? `Qualified via Trust (${edge.trust}/${master.requiredTrust}) & Respect (${edge.respect}/${master.requiredRespect}).`
          : `Qualified by passing "${master.trialTitle}".`,
      };
    }

    return {
      eligible: false,
      viaTrustRespect: false,
      viaTrial: false,
      currentTrust: edge.trust,
      currentRespect: edge.respect,
      reason: `Requires Trust >= ${master.requiredTrust} & Respect >= ${master.requiredRespect} (currently ${edge.trust}/${edge.respect}), OR pass "${master.trialTitle}".`,
    };
  }

  /**
   * Attempts the Master's Initiation Trial (practical test of learned branch magic / craft aptitude + exam fee).
   */
  attemptInitiationTrial(params: {
    readonly masterId: MasterDisciplineId;
    readonly learnedSpellsCountInBranch: number;
    readonly totalLearnedSpellsCount: number;
    readonly availableGold: number;
    readonly spendGold: (amount: number) => boolean;
    readonly relationships: RelationshipGraph;
    readonly currentDay: number;
  }): ApprenticeshipActionResult {
    const master = this.masterById.get(params.masterId);
    if (master === undefined) {
      return { ok: false, message: 'Grand Master not found.' };
    }
    if (this.passedTrialMasterIds.has(master.masterId)) {
      return {
        ok: true,
        master,
        message: `You have already passed "${master.trialTitle}" for ${master.npcName}.`,
      };
    }

    if (
      master.masterId === 'master:ancient_forbidden' &&
      params.totalLearnedSpellsCount < 8
    ) {
      return {
        ok: false,
        master,
        message: `The Hermit Sage’s trial requires studying at least 8 spells first (you know ${params.totalLearnedSpellsCount}/8).`,
      };
    }

    if (params.learnedSpellsCountInBranch < master.trialMinSpellsInBranch) {
      return {
        ok: false,
        master,
        message: `Requires at least ${master.trialMinSpellsInBranch} learned ${master.branch ?? 'arcane'} spell to attempt "${master.trialTitle}".`,
      };
    }

    if (params.availableGold < master.trialGoldFee) {
      return {
        ok: false,
        master,
        message: `Trial offering costs ${master.trialGoldFee}g (you have ${params.availableGold}g).`,
      };
    }

    if (master.trialGoldFee > 0 && !params.spendGold(master.trialGoldFee)) {
      return { ok: false, message: 'Could not deduct trial offering.' };
    }

    this.passedTrialMasterIds.add(master.masterId);
    params.relationships.applyPlayerInteraction(
      master.npcId,
      { trust: 10, respect: 14, friendship: 6 },
      params.currentDay
    );

    return {
      ok: true,
      master,
      goldSpent: master.trialGoldFee,
      message: `Passed "${master.trialTitle}"! ${master.npcName} now recognizes you as eligible for apprenticeship.`,
    };
  }

  /**
   * Formally petitions a Grand Master to become their Disciple (requires Trust/Respect OR passed Trial).
   * Sets Master/Disciple tags in RelationshipGraph and unlocks private Grimoires, discounts & succession tasks.
   */
  requestApprenticeship(params: {
    readonly masterId: MasterDisciplineId;
    readonly relationships: RelationshipGraph;
    readonly currentDay: number;
  }): ApprenticeshipActionResult {
    const master = this.masterById.get(params.masterId);
    if (master === undefined) {
      return { ok: false, message: 'Grand Master not found.' };
    }

    const existing = this.apprenticeships.get(master.masterId);
    if (existing !== undefined) {
      return {
        ok: true,
        master,
        message: `You are already a ${DISCIPLE_RANK_LABELS[existing.discipleRank] ?? 'Disciple'} of ${master.npcName}.`,
      };
    }

    const eligibility = this.evaluateEligibility({
      masterId: master.masterId,
      relationships: params.relationships,
    });
    if (!eligibility.eligible) {
      return {
        ok: false,
        master,
        message: `${master.npcName} declines for now. ${eligibility.reason}`,
      };
    }

    const created: ActiveApprenticeship = {
      masterId: master.masterId,
      npcId: master.npcId,
      acceptedDay: params.currentDay,
      discipleRank: 1,
      lessonsCompleted: 0,
      completedTaskIds: [],
    };
    this.apprenticeships.set(master.masterId, created);

    // Record Master structural tag in RelationshipGraph
    params.relationships.applyPlayerInteraction(
      master.npcId,
      {
        trust: 12,
        respect: 12,
        friendship: 8,
        addTags: ['Master'],
      },
      params.currentDay
    );

    const discountPct = Math.round(master.baseTrainingDiscountRatio * 100);
    return {
      ok: true,
      master,
      message: `Accepted as Disciple of ${master.title}! Unlocked private Grimoires, ${discountPct}% training/enchanting discount, and optional lineage tasks.`,
    };
  }

  /**
   * Trains under your Master to learn their school signature spell / weapon art (with automatic Disciple discount).
   */
  trainWithMaster(params: {
    readonly masterId: MasterDisciplineId;
    readonly availableGold: number;
    readonly spendGold: (amount: number) => boolean;
    readonly spendEnergy: (amount: number) => boolean;
    readonly learnSpell: (spellId: SpellId) => { readonly ok: boolean; readonly alreadyKnown: boolean };
    readonly grantWeapon?: (weaponKey: string) => void;
    readonly relationships: RelationshipGraph;
    readonly currentDay: number;
  }): ApprenticeshipActionResult {
    const master = this.masterById.get(params.masterId);
    if (master === undefined) {
      return { ok: false, message: 'Grand Master not found.' };
    }
    const app = this.apprenticeships.get(master.masterId);
    if (app === undefined) {
      return {
        ok: false,
        master,
        message: `You must first be accepted as a Disciple of ${master.npcName} before private tutoring.`,
      };
    }

    const discount = this.getBestDiscountRatio(master.masterId);
    const rawTuition = 120;
    const tuitionGold = Math.round(rawTuition * (1 - discount));
    const energyCost = 12;

    if (params.availableGold < tuitionGold) {
      return {
        ok: false,
        master,
        message: `Private tutoring costs ${tuitionGold}g (${Math.round(discount * 100)}% Disciple discount).`,
      };
    }
    if (!params.spendEnergy(energyCost)) {
      return {
        ok: false,
        master,
        message: `Need ${energyCost} Energy to train with ${master.npcName}. Rest or drink a tonic first.`,
      };
    }
    if (!params.spendGold(tuitionGold)) {
      return { ok: false, message: 'Could not pay tuition fee.' };
    }

    app.lessonsCompleted += 1;
    const spellRes = params.learnSpell(master.signatureSpellId);
    let unlockedWeaponKey: string | undefined;
    if (master.signatureWeaponKey !== undefined && app.lessonsCompleted === 1) {
      params.grantWeapon?.(master.signatureWeaponKey);
      unlockedWeaponKey = master.signatureWeaponKey;
    }

    params.relationships.applyPlayerInteraction(
      master.npcId,
      { trust: 6, respect: 8, friendship: 5 },
      params.currentDay
    );

    const bonusMsg =
      !spellRes.alreadyKnown
        ? ' Learned signature school spell!'
        : ' Deepened practical mastery under your Master.';
    const wpnMsg = unlockedWeaponKey !== undefined ? ' Received school lineage weapon!' : '';

    return {
      ok: true,
      master,
      unlockedSpellId: master.signatureSpellId,
      ...(unlockedWeaponKey !== undefined ? { unlockedWeaponKey } : {}),
      goldSpent: tuitionGold,
      message: `Completed Lesson #${app.lessonsCompleted} with ${master.npcName} (${tuitionGold}g after ${Math.round(discount * 100)}% Disciple discount).${bonusMsg}${wpnMsg}`,
    };
  }

  /**
   * Completes an Optional Master Lineage Succession Task, advancing Disciple Rank & awarding gold/respect.
   */
  completeSuccessionTask(params: {
    readonly masterId: MasterDisciplineId;
    readonly taskId: string;
    readonly creditGold: (amount: number) => void;
    readonly relationships: RelationshipGraph;
    readonly currentDay: number;
  }): ApprenticeshipActionResult {
    const master = this.masterById.get(params.masterId);
    const app = this.apprenticeships.get(params.masterId);
    if (master === undefined || app === undefined) {
      return { ok: false, message: 'Must be an active Disciple of this Grand Master first.' };
    }
    const task = master.successionTasks.find((t) => t.id === params.taskId);
    if (task === undefined) {
      return { ok: false, message: 'Succession task not found.' };
    }
    if (app.completedTaskIds.includes(task.id)) {
      return { ok: false, message: `Already completed "${task.title}".` };
    }

    app.completedTaskIds = [...app.completedTaskIds, task.id];
    app.discipleRank = Math.min(4, Math.max(app.discipleRank, task.targetDiscipleRank));
    params.creditGold(task.rewardGold);
    params.relationships.applyPlayerInteraction(
      master.npcId,
      { trust: 10, respect: task.rewardRespect, friendship: 8 },
      params.currentDay
    );

    return {
      ok: true,
      master,
      message: `Completed Lineage Task "${task.title}"! Promoted to ${DISCIPLE_RANK_LABELS[app.discipleRank] ?? 'Disciple'} (+${task.rewardGold}g, +${task.rewardRespect} Respect).`,
    };
  }

  exportSaveState(): ApprenticeshipSaveState {
    return {
      passedTrialMasterIds: Array.from(this.passedTrialMasterIds),
      apprenticeships: Array.from(this.apprenticeships.values()).map((a) => ({
        ...a,
        completedTaskIds: [...a.completedTaskIds],
      })),
    };
  }

  restoreSaveState(saved?: ApprenticeshipSaveState): void {
    this.passedTrialMasterIds.clear();
    this.apprenticeships.clear();
    if (saved === undefined) return;
    for (const rawId of saved.passedTrialMasterIds) {
      const id = rawId as MasterDisciplineId;
      if (this.masterById.has(id)) {
        this.passedTrialMasterIds.add(id);
      }
    }
    for (const app of saved.apprenticeships) {
      if (this.masterById.has(app.masterId)) {
        this.apprenticeships.set(app.masterId, {
          ...app,
          completedTaskIds: [...app.completedTaskIds],
        });
      }
    }
  }
}
