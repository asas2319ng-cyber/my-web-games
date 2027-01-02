import { GrimoireId, SpellId, createGrimoireId } from '@/core';
import {
  SpellBranchId,
  SpellSubElement,
  getSpellByKeyOrThrow,
} from '@/data/definitions/spells';
import { DungeonRank } from '@/world/types';

export const BOOK_KINDS = ['SpellScroll', 'SpellTome', 'Grimoire'] as const;
export type BookKind = (typeof BOOK_KINDS)[number];

export const ACCESS_GATE_KINDS = [
  'shop_purchase',
  'guild_membership',
  'master_apprenticeship',
  'dungeon_drop',
] as const;
export type AccessGateKind = (typeof ACCESS_GATE_KINDS)[number];

export const GUILD_MEMBERSHIP_IDS = [
  'guild:mage_tower',
  'guild:royal_court',
  'guild:adventurers',
  'guild:artisans',
] as const;
export type GuildMembershipId = (typeof GUILD_MEMBERSHIP_IDS)[number];

export const GUILD_RANK_TITLES: readonly string[] = [
  'Non-Member',
  'Initiate',
  'Apprentice',
  'Journeyman',
  'Adept',
  'Master',
  'Archmage / Grandee',
] as const;

export const MASTER_DISCIPLINE_IDS = [
  'master:elemental',
  'master:arcane',
  'master:nature',
  'master:healing_light',
  'master:shadow_curse',
  'master:spatial_utility',
  'master:ancient_forbidden',
  'master:sword_arts',
  'master:heavy_arms',
  'master:blacksmith',
  'master:alchemist',
] as const;
export type MasterDisciplineId = (typeof MASTER_DISCIPLINE_IDS)[number];

export type ShopVendorVenue = 'arcane_bookshop' | 'auction_house' | 'black_market';

export interface BookAccessGate {
  readonly kind: AccessGateKind;
  readonly vendorVenue?: ShopVendorVenue;
  readonly priceGold: number;
  readonly membershipId?: GuildMembershipId;
  readonly requiredGuildRank?: number; // 1..6
  readonly allowLibraryBorrow?: boolean;
  readonly requiredMasterId?: MasterDisciplineId;
  readonly requiredDiscipleRank?: number; // 1..4
  readonly dungeonRank?: DungeonRank;
  readonly summaryLabel: string;
}

export interface GrimoireChapter {
  readonly chapterNumber: number;
  readonly title: string;
  readonly requiredBranchProficiency: number; // 0..10
  readonly studyEnergyCost: number;
  readonly studyMinutes: number;
  readonly loreText: string;
  readonly arcaneDiagramCaption: string;
  readonly spellIds: readonly SpellId[];
  readonly unlocksWeaponKey?: string;
}

export interface ReadableBookDefinition {
  readonly id: GrimoireId;
  readonly key: string;
  readonly title: string;
  readonly subtitle: string;
  readonly author: string;
  readonly bookKind: BookKind;
  readonly branch: SpellBranchId;
  readonly sigilElement: SpellSubElement;
  readonly coverAccentHex: string;
  readonly isForbiddenVolume: boolean;
  readonly accessGate: BookAccessGate;
  readonly loreSynopsis: string;
  readonly chapters: readonly GrimoireChapter[];
  /** For SpellScroll only: the single spell invoked or dissected for Mastery XP. */
  readonly scrollSpellId?: SpellId;
  readonly scrollDissectMasteryXp?: number;
}

function spellIdsOf(keys: readonly string[]): readonly SpellId[] {
  return keys.map((k) => getSpellByKeyOrThrow(k).id);
}

function defineBook(spec: Omit<ReadableBookDefinition, 'id'>): ReadableBookDefinition {
  return {
    id: createGrimoireId(`grimoire:${spec.key}`),
    ...spec,
  };
}

/**
 * Complete Catalog of 28 Readable Magical Volumes:
 * - 10 Multi-Chapter Illustrated Grimoires (with Lore, Sigils & Mastery-gated deeper chapters)
 * - 10 Single-Spell / Martial Technique Tomes
 * - 8 Single-Use / Dissectable Spell Scrolls
 * Covers all 4 Access Conditions: Shop/Auction/Black Market, Guild Membership & Rank,
 * Master Apprenticeship Private Vaults, and High-Rank Dungeon Drops.
 */
export const READABLE_BOOK_CATALOG: readonly ReadableBookDefinition[] = [
  // =========================================================================
  // MULTI-CHAPTER GRIMOIRES (10)
  // =========================================================================
  defineBook({
    key: 'codex_four_hearths',
    title: 'Codex of the Four Hearths',
    subtitle: 'Foundations of Flame, Frost, Gale, and Living Stone',
    author: 'Magister Rowen Ashbrook',
    bookKind: 'Grimoire',
    branch: 'Elemental',
    sigilElement: 'Fire',
    coverAccentHex: '#f97316',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 140,
      summaryLabel: 'Arcane Bookshop (140g)',
    },
    loreSynopsis:
      'The beloved primer carried by traveling hedge-mages across Greenvale and the Silver Coast. Its margins smell faintly of hearth smoke and cedar wax.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Spark & Shiver',
        requiredBranchProficiency: 0,
        studyEnergyCost: 8,
        studyMinutes: 20,
        loreText:
          'Long before towers rose in the Arcane Highlands, village keepers learned that flame and frost are twin halves of one breath. Draw warmth from the pulse beneath your ribs, and let the wrist turn clean as a bellows.',
        arcaneDiagramCaption: 'Twin-Spiral Thermal Conduit Sigil',
        spellIds: spellIdsOf(['fireball', 'ice_lance']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Voices of the Gale & Granite',
        requiredBranchProficiency: 1,
        studyEnergyCost: 12,
        studyMinutes: 30,
        loreText:
          'When stormheads gather above the mountain passes, reckless novices fight the wind. Seasoned elementalists bow to the draft, anchoring their heels like river boulders while guiding lightning along bronze rings.',
        arcaneDiagramCaption: 'Grounded Lightning & Granite Ward Circle',
        spellIds: spellIdsOf(['spark_arc', 'stone_shield']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: The Wall & The Chain',
        requiredBranchProficiency: 3,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'Only after the hands know restraint may an elementalist weave sustained geometry: a roaring curtain of flame to shield a caravan, or forked thunder leaping between armored raiders.',
        arcaneDiagramCaption: 'Tri-Vector Elemental Lattice',
        spellIds: spellIdsOf(['flame_wall', 'chain_lightning']),
      },
    ],
  }),

  defineBook({
    key: 'almanac_verdant_seasons',
    title: 'Almanac of the Twenty-Eight Moons',
    subtitle: 'Agrarian Verdancy, Rainfall Rites & Wild Kinship',
    author: 'Elder Sylvanis Meadowlark',
    bookKind: 'Grimoire',
    branch: 'Nature',
    sigilElement: 'Nature',
    coverAccentHex: '#22c55e',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 130,
      summaryLabel: 'Arcane Bookshop (130g)',
    },
    loreSynopsis:
      'Bound in pressed silverleaf leather, this cherished homestead grimoire blends seasonal agronomy with protective woodland spellcraft.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Listening to Loam & Beast',
        requiredBranchProficiency: 0,
        studyEnergyCost: 8,
        studyMinutes: 20,
        loreText:
          'Each season lasts twenty-eight days, and every root counts the mornings between thaw and frost. Speak softly before you cast; a startled fox remembers fear, but a calm heart remembers song.',
        arcaneDiagramCaption: 'Root-Spiral & Beast Calm Seal',
        spellIds: spellIdsOf(['calm_wild_beast', 'verdant_sprout']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Canopy of Monsoon & Briar',
        requiredBranchProficiency: 2,
        studyEnergyCost: 12,
        studyMinutes: 30,
        loreText:
          'A single pitcher waters a garden bed; a woven monsoon canopy nourishes twenty-five plots in one breath. Yet the forest also keeps thorns for wolves that ignore its borders.',
        arcaneDiagramCaption: '5×5 Raincloud Mandala',
        spellIds: spellIdsOf(['monsoon_canopy_5x5', 'root_snare']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Spirits of the Deep Grove',
        requiredBranchProficiency: 4,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'When soil and caster beat in unison, woodland sprites answer willingly and golden solstice light brings autumn orchards to full bloom.',
        arcaneDiagramCaption: 'Worldleaf Invocation Crown',
        spellIds: spellIdsOf(['summon_forest_sprite', 'harvest_blessing_5x5']),
      },
    ],
  }),

  defineBook({
    key: 'tower_geometries_vol_ii',
    title: 'Treatise of the Octagram Tower',
    subtitle: 'Restricted Guild Compendium of Pure Arcane Geometry',
    author: 'Archmage Thaddeus Vael',
    bookKind: 'Grimoire',
    branch: 'Arcane',
    sigilElement: 'Arcane',
    coverAccentHex: '#8b5cf6',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:mage_tower',
      requiredGuildRank: 2,
      allowLibraryBorrow: true,
      priceGold: 220,
      summaryLabel: 'Mage Tower Guild (Rank 2: Apprentice+)',
    },
    loreSynopsis:
      'Stamped with the violet wax seal of the Arcane Tower. Restricted exclusively to sworn Apprentice-rank members of the Mage Guild.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Refracted Wards & Coated Steel',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 25,
        loreText:
          'Pure arcane craft requires neither flint nor seed—only clean geometric intent. Shape eight equidistant vertices to hold a barrier, or run the formula down the fuller of a blade.',
        arcaneDiagramCaption: 'Octagonal Barrier & Blade Channel',
        spellIds: spellIdsOf(['aether_barrier', 'arcane_weapon_infusion']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Mirrors Against Hostile Casters',
        requiredBranchProficiency: 2,
        studyEnergyCost: 14,
        studyMinutes: 35,
        loreText:
          'A duel between tower mages rarely hinges on brute output. Angle your mirror-ward forty-five degrees to the incoming ley-vector and return their own thunderbolt untouched.',
        arcaneDiagramCaption: 'Reflective Prism Geometry',
        spellIds: spellIdsOf(['spell_reflect', 'astral_missiles']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Focused Convergence Beam',
        requiredBranchProficiency: 4,
        studyEnergyCost: 18,
        studyMinutes: 45,
        loreText:
          'Collapse three starlight lenses along one axis to draw an uninterrupted ray of pure magenta ether across a dozen paces.',
        arcaneDiagramCaption: 'Three-Lens Collimator Sigil',
        spellIds: spellIdsOf(['arcane_beam', 'prismatic_nova']),
      },
    ],
  }),

  defineBook({
    key: 'royal_dawnstar_psalter',
    title: 'The Royal Dawnstar Psalter',
    subtitle: 'Authorized Liturgies of Restoration & Undead Banishment',
    author: 'High Prelate Seraphina of Hearthcrown',
    bookKind: 'Grimoire',
    branch: 'HealingLight',
    sigilElement: 'Light',
    coverAccentHex: '#facc15',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:royal_court',
      requiredGuildRank: 1,
      allowLibraryBorrow: true,
      priceGold: 240,
      summaryLabel: 'Royal Court Charter (Rank 1: Initiate+)',
    },
    loreSynopsis:
      'Gilded parchment preserved inside the Royal Court Archive, lent only to charter-holders sworn to defend the realm’s villages and crypt frontiers.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Silver Wash & Brave Hearts',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 25,
        loreText:
          'Before lifting a blade into barrow-mists, learn to wash poison from the blood and steady the trembling hand of your fellow traveler.',
        arcaneDiagramCaption: 'Purification Chalice Emblem',
        spellIds: spellIdsOf(['cleanse_toxin_curse', 'valor_blessing']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Bells Against the Barrow',
        requiredBranchProficiency: 2,
        studyEnergyCost: 14,
        studyMinutes: 35,
        loreText:
          'The restless dead fear neither rust nor winter, yet they unravel like cobwebs before a clean chorus of dawnlight.',
        arcaneDiagramCaption: 'Consecrated Sanctuary Halo',
        spellIds: spellIdsOf(['turn_undead', 'sanctuary_circle']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Pillars of High Noon',
        requiredBranchProficiency: 4,
        studyEnergyCost: 18,
        studyMinutes: 45,
        loreText:
          'At mastery’s summit, light no longer merely heals—it stands as an impregnable golden shield and pierces dungeon gloom with noon spears.',
        arcaneDiagramCaption: 'Solstice Crown Mandala',
        spellIds: spellIdsOf(['greater_restoration', 'solar_lance', 'radiant_aegis']),
      },
    ],
  }),

  defineBook({
    key: 'nocturne_grimoire_shadows',
    title: 'Ledger of the Eclipsed Crescent',
    subtitle: 'Contraband Treatise on Hexes, Stealth & Life Siphons',
    author: 'Anonymous (Ink-Smudged Seal)',
    bookKind: 'Grimoire',
    branch: 'ShadowCurse',
    sigilElement: 'Shadow',
    coverAccentHex: '#a855f7',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'black_market',
      priceGold: 260,
      summaryLabel: 'Black Market (260g · Contraband)',
    },
    loreSynopsis:
      'Stitched in matte night-leather with no title on the spine. Lawful city watchmen confiscate this volume on sight; whisper-brokers trade it after dusk.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Cracks in the Plate',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 25,
        loreText:
          'Every cuirass has a seam where iron forgets its temper. Lay a quiet crescent curse along that seam, and the heaviest knight fights in paper.',
        arcaneDiagramCaption: 'Inverted Crescent Fracture Seal',
        spellIds: spellIdsOf(['armor_rend_hex', 'shadowstep']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Walking Unseen & Crimson Debt',
        requiredBranchProficiency: 2,
        studyEnergyCost: 14,
        studyMinutes: 35,
        loreText:
          'Borrow silence from the alleyways and warmth from your enemies. Never cast these arts inside a walled capital unless you welcome a bounty.',
        arcaneDiagramCaption: 'Twilight Veil & Siphon Conduit',
        spellIds: spellIdsOf(['veil_of_shadows', 'siphon_life']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Chains of the New Moon',
        requiredBranchProficiency: 4,
        studyEnergyCost: 18,
        studyMinutes: 45,
        loreText:
          'When shadows lengthen past midnight, tether your adversary’s silhouette to stone and let creeping violet mist finish the work.',
        arcaneDiagramCaption: 'Lunar Shackle Diagram',
        spellIds: spellIdsOf(['umbral_chains', 'cursed_miasma']),
      },
    ],
  }),

  defineBook({
    key: 'wayfarer_atlas_folds',
    title: 'Wayfarer’s Atlas of Folded Miles',
    subtitle: 'Spatial Rifts, Dimensional Satchels & Waystone Resonance',
    author: 'Grand Cartographer Orin Starcompass',
    bookKind: 'Grimoire',
    branch: 'SpatialUtility',
    sigilElement: 'Spatial',
    coverAccentHex: '#06b6d4',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:adventurers',
      requiredGuildRank: 1,
      allowLibraryBorrow: true,
      priceGold: 195,
      summaryLabel: 'Adventurer Guild (Rank 1: Initiate+)',
    },
    loreSynopsis:
      'Filed inside every regional Adventurer Hall. Teaches veteran rangers how to fold miles, mend chipped blades in the wilds, and open astral vaults.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Mending Steel & Folding Paces',
        requiredBranchProficiency: 0,
        studyEnergyCost: 8,
        studyMinutes: 20,
        loreText:
          'A dull sword far from a smithy has ended more expeditions than dragons. Align the spatial memory of forged metal, and step softly over mud and thorn.',
        arcaneDiagramCaption: 'Spatial Seam & Feather Compass',
        spellIds: spellIdsOf(['mending_cantrip', 'featherstride']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Pocket Vaults & Waystone Anchors',
        requiredBranchProficiency: 1,
        studyEnergyCost: 12,
        studyMinutes: 30,
        loreText:
          'The ancient Waystones hum along a single unbroken lattice. Hum back in the fourth harmonic to pull open a pocket vault—or return straight to the nearest monolith.',
        arcaneDiagramCaption: 'Waystone Harmonic Tesseract',
        spellIds: spellIdsOf(['pocket_dimension_vault', 'waystone_recall']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Gravity Wells & Rift Blades',
        requiredBranchProficiency: 3,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'Space is not empty air; it is taut loom-cloth. Pinch it tight to form a gravity well, or slice across the warp to split fortress shields.',
        arcaneDiagramCaption: 'Folded Horizon Singularity',
        spellIds: spellIdsOf(['phase_blink', 'gravity_well', 'spatial_blade_rift']),
      },
    ],
  }),

  // --- MASTER PRIVATE GRIMOIRES (Require Apprenticeship!) ---
  defineBook({
    key: 'master_elemental_folio',
    title: 'Private Folio: Tempest & Caldera',
    subtitle: 'Grandmaster’s Secret Notebooks on High-Tier Elements',
    author: 'Grandmaster of the Quad-Elements',
    bookKind: 'Grimoire',
    branch: 'Elemental',
    sigilElement: 'WindLightning',
    coverAccentHex: '#f59e0b',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:elemental',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Elemental Grandmaster (Rank 1+)',
    },
    loreSynopsis:
      'Hand-inked personal research folio kept in the Elemental Grandmaster’s private study. Never sold; entrusted exclusively to sworn disciples.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Breath of Wyrm & Frost Nova',
        requiredBranchProficiency: 1,
        studyEnergyCost: 12,
        studyMinutes: 30,
        loreText:
          'My personal field measurements from Ashenlands calderas and Frostpeak blizzards. Observe how sudden thermal contrast triples elemental resonance.',
        arcaneDiagramCaption: 'Caldera-Glacier Convergence Matrix',
        spellIds: spellIdsOf(['cinder_cone', 'frost_nova']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Cyclone Blades & Magma Spires',
        requiredBranchProficiency: 3,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'Do not rush this rite, apprentice. Anchor your center before drawing magma upward, lest the recoil scorch your boots.',
        arcaneDiagramCaption: 'Tectonic Storm Spiral',
        spellIds: spellIdsOf(['blade_tempest', 'magma_pillar', 'thunderstrike_call']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Solar Inferno & Stormlord Peak',
        requiredBranchProficiency: 5,
        studyEnergyCost: 20,
        studyMinutes: 50,
        loreText:
          'The crowning secret of our lineage: calling the solstice fire of the upper sky into mortal palms.',
        arcaneDiagramCaption: 'Sovereign Quad-Element Crown',
        spellIds: spellIdsOf(['stormlord_maelstrom', 'solar_inferno']),
      },
    ],
  }),

  defineBook({
    key: 'master_nature_chronicle',
    title: 'Private Chronicle: Song of the First Seed',
    subtitle: 'Secret Druidic Rites of the Verdant Keeper',
    author: 'Grandmaster Verdant Keeper',
    bookKind: 'Grimoire',
    branch: 'Nature',
    sigilElement: 'Nature',
    coverAccentHex: '#10b981',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:nature',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Nature Grandmaster (Rank 1+)',
    },
    loreSynopsis:
      'Grown rather than bound, its bark pages open only to recognized disciples of the Verdant Keeper.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chapter I: Ironbark & Kindred Wildcall',
        requiredBranchProficiency: 1,
        studyEnergyCost: 10,
        studyMinutes: 25,
        loreText:
          'Every creature of meadow and crag recognizes patience. Carry the scent of pine resin and speak the Kindred cadence.',
        arcaneDiagramCaption: 'Oakheart Kinship Ring',
        spellIds: spellIdsOf(['barkskin_ward', 'beast_kinship_bond']),
      },
      {
        chapterNumber: 2,
        title: 'Chapter II: Awakening the Elder Treant',
        requiredBranchProficiency: 3,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'To wake an Elder Treant is not to command a servant, but to ask an old neighbor to stand watch beside your homestead.',
        arcaneDiagramCaption: 'Elder Guardian Root-Glyph',
        spellIds: spellIdsOf(['ancient_treant_guard', 'emerald_tempest']),
      },
      {
        chapterNumber: 3,
        title: 'Chapter III: Worldtree Canopy (7×7)',
        requiredBranchProficiency: 5,
        studyEnergyCost: 20,
        studyMinutes: 50,
        loreText:
          'Cast beneath open skies to bathe forty-nine plots in timeless spring, bringing even winter orchards to luminous bloom.',
        arcaneDiagramCaption: 'Sevenfold Worldtree Mandala',
        spellIds: spellIdsOf(['worldtree_sanctuary', 'gaia_sovereign_bloom']),
      },
    ],
  }),

  defineBook({
    key: 'master_ancient_tablets',
    title: 'The Seven Star-Sovereign Tablets',
    subtitle: 'Private Lost-Era Grimoire of the First Hermit Sage',
    author: 'Hermit Sage of the First Era',
    bookKind: 'Grimoire',
    branch: 'AncientForbidden',
    sigilElement: 'Ancient',
    coverAccentHex: '#f43f5e',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:ancient_forbidden',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Ancient Sage (Rank 1+)',
    },
    loreSynopsis:
      'Thin obsidian-gold plates hinged with starlight wire. Impossible to purchase in any mortal market; shared solely with a worthy heir of the First Era.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Tablet I: Starfall & World-Mender Hymn',
        requiredBranchProficiency: 0,
        studyEnergyCost: 14,
        studyMinutes: 35,
        loreText:
          'Before kingdoms split the continents, First-Era archons mended valleys and summoned falling stars with the same serene meter.',
        arcaneDiagramCaption: 'First-Era Celestial Astrolabe',
        spellIds: spellIdsOf(['starfall_barrage', 'world_menders_hymn']),
      },
      {
        chapterNumber: 2,
        title: 'Tablet II: Chronostasis & Phoenix Rebirth',
        requiredBranchProficiency: 2,
        studyEnergyCost: 18,
        studyMinutes: 45,
        loreText:
          'Do not confuse Chronostasis with rushing the sun. Time belongs to the world; we merely cup one quiet heartbeat between our palms.',
        arcaneDiagramCaption: 'Frozen Hourglass & Phoenix Seal',
        spellIds: spellIdsOf(['chronostasis_veil', 'phoenix_rebirth']),
      },
      {
        chapterNumber: 3,
        title: 'Tablet III: Aetherial Ascension & Genesis Seed',
        requiredBranchProficiency: 4,
        studyEnergyCost: 22,
        studyMinutes: 55,
        loreText:
          'Only one who respects life and balance may invoke the First Worldseed or ascend into luminous aether.',
        arcaneDiagramCaption: 'Sovereign Ascension Compass',
        spellIds: spellIdsOf(['genesis_worldseed', 'aetherial_ascension']),
      },
    ],
  }),

  // --- DUNGEON DROP GRIMOIRE (Cannot be bought in shops!) ---
  defineBook({
    key: 'abyssal_cataclysm_grimoire',
    title: 'Grimoire of the Shattered Horizon',
    subtitle: 'Recovered S-Rank Dungeon Relic of Forbidden High-Magic',
    author: 'Unknown Archon of the Sunken Citadel',
    bookKind: 'Grimoire',
    branch: 'AncientForbidden',
    sigilElement: 'Ancient',
    coverAccentHex: '#e11d48',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'dungeon_drop',
      dungeonRank: 'S',
      priceGold: 0,
      summaryLabel: 'High-Rank Dungeon Vault Drop (Rank A–S Only)',
    },
    loreSynopsis:
      'Recovered only from sealed obsidian vaults beneath S-Rank ruins. Contains catastrophic Tier 6–7 incantations absent from every mortal library.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Seal I: Leyline Rupture & Dragonfire',
        requiredBranchProficiency: 0,
        studyEnergyCost: 16,
        studyMinutes: 40,
        loreText:
          'The margins are blistered by ancient wyrm-heat. Even reading these glyphs aloud makes nearby lanterns flicker violet.',
        arcaneDiagramCaption: 'Ruptured Ley-Vein Fractal',
        spellIds: spellIdsOf(['leyline_rupture', 'dragonfire_covenant']),
      },
      {
        chapterNumber: 2,
        title: 'Seal II: Sevenfold Archon Seal',
        requiredBranchProficiency: 2,
        studyEnergyCost: 18,
        studyMinutes: 45,
        loreText:
          'Seven concentric rings silence dungeon sovereigns and turn abyssal hexes back upon their makers.',
        arcaneDiagramCaption: 'Heptagram of Silence',
        spellIds: spellIdsOf(['sovereign_seal', 'eternal_eclipse']),
      },
      {
        chapterNumber: 3,
        title: 'Seal III: Void Singularity & Astral Cataclysm',
        requiredBranchProficiency: 4,
        studyEnergyCost: 22,
        studyMinutes: 60,
        loreText:
          'The final seal warns: never invoke Singularity or Astral Cataclysm where innocent roof-tiles stand.',
        arcaneDiagramCaption: 'Collapsed Star Sovereign Sigil',
        spellIds: spellIdsOf(['void_singularity', 'astral_cataclysm']),
      },
    ],
  }),

  // =========================================================================
  // SPELL TOMES (10 Single-Spell / Martial Technique Books)
  // =========================================================================
  defineBook({
    key: 'tome_tidal_surge',
    title: 'Tome of the Silver Tide',
    subtitle: 'Single-Spell Maritime Elemental Tome',
    author: 'Captain-Mage Maren Tidemark',
    bookKind: 'SpellTome',
    branch: 'Elemental',
    sigilElement: 'WaterIce',
    coverAccentHex: '#0ea5e9',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 95,
      summaryLabel: 'Arcane Bookshop (95g)',
    },
    loreSynopsis:
      'Waterproof parchment used by coastal navigators to douse ship fires and sweep decks clean.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Rite of Tidal Surge',
        requiredBranchProficiency: 0,
        studyEnergyCost: 8,
        studyMinutes: 15,
        loreText:
          'Draw the crest inward with both palms, then release along the seaward horizon to unleash a drenching wave.',
        arcaneDiagramCaption: 'Tidal Crest Arc',
        spellIds: spellIdsOf(['tidal_wave']),
      },
    ],
  }),
  defineBook({
    key: 'tome_flame_blade',
    title: 'Tome of the Elemental Edge',
    subtitle: 'Arcane Spellblade Infusion Manual',
    author: 'Vanguard Enchanter Kael',
    bookKind: 'SpellTome',
    branch: 'Arcane',
    sigilElement: 'Fire',
    coverAccentHex: '#fb7185',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'auction_house',
      priceGold: 150,
      summaryLabel: 'Auction House (150g)',
    },
    loreSynopsis:
      'Sought after by mercenaries and spellblades at city auctions; binds elemental flame safely along tempered steel.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Elemental Edge Coating',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 20,
        loreText:
          'Trace three hearth-sigils from pommel to point so the steel drinks mana without losing its temper.',
        arcaneDiagramCaption: 'Runed Fuller Channel',
        spellIds: spellIdsOf(['flame_blade_infusion']),
      },
    ],
  }),
  defineBook({
    key: 'tome_thorn_volley',
    title: 'Tome of the Bramble Warden',
    subtitle: 'Sylvan Defense Primer',
    author: 'Ranger-Druid Fern',
    bookKind: 'SpellTome',
    branch: 'Nature',
    sigilElement: 'Nature',
    coverAccentHex: '#15803d',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 120,
      summaryLabel: 'Arcane Bookshop (120g)',
    },
    loreSynopsis:
      'Practical woodland defense manual teaching rapid thorn volleys against dungeon stalkers.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Bramble Volley',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 20,
        loreText:
          'Snap dry hawthorn twigs between thumb and finger while channeling emerald mana forward.',
        arcaneDiagramCaption: 'Fan of Briars',
        spellIds: spellIdsOf(['thorn_barrage']),
      },
    ],
  }),
  defineBook({
    key: 'tome_consecrated_blade',
    title: 'Tome of the Sunforged Rite',
    subtitle: 'Paladin & Royal Guard Illumination Tome',
    author: 'Knight-Chaplain Aldric',
    bookKind: 'SpellTome',
    branch: 'HealingLight',
    sigilElement: 'Light',
    coverAccentHex: '#fbbf24',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:royal_court',
      requiredGuildRank: 2,
      allowLibraryBorrow: true,
      priceGold: 180,
      summaryLabel: 'Royal Court Charter (Rank 2: Apprentice+)',
    },
    loreSynopsis:
      'Issued to sworn Royal Court blades tasked with clearing haunted frontier ruins.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Sunforged Weapon Rite',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 20,
        loreText:
          'Hold the crossguard upright at sunrise and invoke the Dawnstar name to coat steel in consecrated radiance.',
        arcaneDiagramCaption: 'Crossguard Sunburst Seal',
        spellIds: spellIdsOf(['consecrated_blade']),
      },
    ],
  }),
  defineBook({
    key: 'tome_phantom_cloak',
    title: 'Tome of the Wraithwalk Cloak',
    subtitle: 'Forbidden Shadow Stealth Monograph',
    author: 'The Dusk Broker',
    bookKind: 'SpellTome',
    branch: 'ShadowCurse',
    sigilElement: 'Shadow',
    coverAccentHex: '#6b21a8',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'black_market',
      priceGold: 210,
      summaryLabel: 'Black Market (210g · Contraband)',
    },
    loreSynopsis:
      'Whisper-ink treatise teaching prolonged shadow concealment; strictly forbidden inside walled towns.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Wraithwalk Cloak',
        requiredBranchProficiency: 0,
        studyEnergyCost: 12,
        studyMinutes: 25,
        loreText:
          'Breathe out until your shadow thins like smoke, then step cleanly out of lantern sight.',
        arcaneDiagramCaption: 'Hollow Silhouette Glyph',
        spellIds: spellIdsOf(['phantom_cloak']),
      },
    ],
  }),
  defineBook({
    key: 'tome_master_reforge',
    title: 'Tome of Temporal Reforging',
    subtitle: 'Artisan Guild Masterwork Mending Rite',
    author: 'Guildmaster Torin Anvilborn',
    bookKind: 'SpellTome',
    branch: 'SpatialUtility',
    sigilElement: 'Spatial',
    coverAccentHex: '#22d3ee',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:artisans',
      requiredGuildRank: 1,
      allowLibraryBorrow: true,
      priceGold: 160,
      summaryLabel: 'Artisan Guild (Rank 1: Initiate+)',
    },
    loreSynopsis:
      'Kept in the Artisan Guild hall to teach master smiths and enchanters how to rewind structural wear on fine tools and weapons.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Masterwork Restoration',
        requiredBranchProficiency: 0,
        studyEnergyCost: 10,
        studyMinutes: 20,
        loreText:
          'Every forged blade remembers the hour it left the quench trough. Call that crisp edge back into the present.',
        arcaneDiagramCaption: 'Rewound Anvil Loop',
        spellIds: spellIdsOf(['master_reforge_mend']),
      },
    ],
  }),
  defineBook({
    key: 'tome_swordmaster_lineage',
    title: 'Secret Scroll-Tome: Astral Spellblade Form',
    subtitle: 'Grand Blademaster’s Private Martial Lineage Manual',
    author: 'Grand Blademaster of the Realm',
    bookKind: 'SpellTome',
    branch: 'Arcane',
    sigilElement: 'Spatial',
    coverAccentHex: '#38bdf8',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:sword_arts',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Grand Blademaster (Rank 1+)',
    },
    loreSynopsis:
      'Hand-drawn footwork diagrams pairing arcane overdrive with the secret forging blueprint of the Astral Conduit Spellblade.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Aether Overdrive & Spellblade Form',
        requiredBranchProficiency: 0,
        studyEnergyCost: 12,
        studyMinutes: 25,
        loreText:
          'Steel and spell are not rivals. Let your stride carry the incantation, and the blade will slice faster than thunder.',
        arcaneDiagramCaption: 'Twin-Arc Footwork Mandala',
        spellIds: spellIdsOf(['aether_overdrive']),
        unlocksWeaponKey: 'aether_spellblade',
      },
    ],
  }),
  defineBook({
    key: 'tome_runesmith_hammer',
    title: 'Codex of the Runic Anvil',
    subtitle: 'Grand Runesmith’s Secret Forge-Heart Blueprint',
    author: 'Master Runesmith of the Anvil',
    bookKind: 'SpellTome',
    branch: 'Elemental',
    sigilElement: 'Earth',
    coverAccentHex: '#f59e0b',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:blacksmith',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Master Runesmith (Rank 1+)',
    },
    loreSynopsis:
      'Heavy iron-bound pages teaching Obsidian Bastion and granting the ancestral Forgeheart Runic Warhammer.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Obsidian Bastion & Forgeheart Rite',
        requiredBranchProficiency: 0,
        studyEnergyCost: 12,
        studyMinutes: 25,
        loreText:
          'Strike the anvil in threes so the mana crystal settles deep within the alloy grain.',
        arcaneDiagramCaption: 'Dwarven Tri-Hammer Seal',
        spellIds: spellIdsOf(['obsidian_aegis']),
        unlocksWeaponKey: 'forgeheart_runic_hammer',
      },
    ],
  }),
  defineBook({
    key: 'tome_shadow_master_reap',
    title: 'Private Tome: Crimson Soul Reap',
    subtitle: 'Hidden Master’s Dusk Scythe Rite',
    author: 'Veiled Whisperer of Dusk',
    bookKind: 'SpellTome',
    branch: 'ShadowCurse',
    sigilElement: 'Shadow',
    coverAccentHex: '#be123c',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'master_apprenticeship',
      requiredMasterId: 'master:shadow_curse',
      requiredDiscipleRank: 1,
      priceGold: 0,
      summaryLabel: 'Disciple of Shadow Grandmaster (Rank 1+)',
    },
    loreSynopsis:
      'Entrusted only to sworn disciples who have proven calm judgment with dusk magic.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Crimson Soul Reap',
        requiredBranchProficiency: 0,
        studyEnergyCost: 14,
        studyMinutes: 30,
        loreText:
          'Shape the arc from twilight mist and reclaim vigor from foes who strike first.',
        arcaneDiagramCaption: 'Scarlet Scythe Arc',
        spellIds: spellIdsOf(['soul_harvest_scythe']),
      },
    ],
  }),
  defineBook({
    key: 'tome_dungeon_horizon_gate',
    title: 'Relic Tome: Sovereign Horizon Gate',
    subtitle: 'Ancient Vault Spatial Relic',
    author: 'Arch-Navigator Lyra (Lost Era)',
    bookKind: 'SpellTome',
    branch: 'SpatialUtility',
    sigilElement: 'Spatial',
    coverAccentHex: '#06b6d4',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'dungeon_drop',
      dungeonRank: 'B',
      priceGold: 0,
      summaryLabel: 'Dungeon Vault Drop (Rank B–S)',
    },
    loreSynopsis:
      'Found locked inside crystalline dungeon chests; unveils the Sovereign Horizon Gate and Chrono Acceleration.',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Horizon Gate & Chrono Haste',
        requiredBranchProficiency: 0,
        studyEnergyCost: 14,
        studyMinutes: 30,
        loreText:
          'Draw two nested horizons in silver chalk to call your astral treasury and step directly to any attuned Waystone.',
        arcaneDiagramCaption: 'Nested Horizon Portal',
        spellIds: spellIdsOf(['chrono_haste', 'horizon_gate']),
      },
    ],
  }),

  // =========================================================================
  // SPELL SCROLLS (8 Single-Use Cast OR Dissect for Spell Mastery XP)
  // =========================================================================
  defineBook({
    key: 'scroll_fireball',
    title: 'Scroll of Fireball',
    subtitle: 'Single-Use Cast or Dissect (+32 Mastery XP)',
    author: 'Arcane Scribe Guild',
    bookKind: 'SpellScroll',
    branch: 'Elemental',
    sigilElement: 'Fire',
    coverAccentHex: '#f97316',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 45,
      summaryLabel: 'Arcane Bookshop (45g)',
    },
    loreSynopsis:
      'Wax-sealed parchment pre-charged with a Tier 2 Fireball matrix. Invoke instantly for 0 Mana, or study its runes to deepen your mastery.',
    scrollSpellId: getSpellByKeyOrThrow('fireball').id,
    scrollDissectMasteryXp: 32,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Fireball',
        requiredBranchProficiency: 0,
        studyEnergyCost: 5,
        studyMinutes: 10,
        loreText:
          'Breaking the crimson wax seal releases stored ember-mana immediately, or peeling the ink layer teaches finer thermal control.',
        arcaneDiagramCaption: 'Pressed Flame Seal',
        spellIds: spellIdsOf(['fireball']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_monsoon_5x5',
    title: 'Scroll of Monsoon Canopy (5×5)',
    subtitle: 'Single-Use Farm Irrigation or Dissect (+35 Mastery XP)',
    author: 'Greenvale Hedge-Scribes',
    bookKind: 'SpellScroll',
    branch: 'Nature',
    sigilElement: 'Nature',
    coverAccentHex: '#0ea5e9',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 52,
      summaryLabel: 'Arcane Bookshop (52g)',
    },
    loreSynopsis:
      'Beloved by busy farmers during dry summers; drenches an entire 5×5 crop patch in one breath.',
    scrollSpellId: getSpellByKeyOrThrow('monsoon_canopy_5x5').id,
    scrollDissectMasteryXp: 35,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Monsoon Canopy',
        requiredBranchProficiency: 0,
        studyEnergyCost: 5,
        studyMinutes: 10,
        loreText:
          'Unroll skyward over tilled furrows to summon an immediate nourishing raincloud.',
        arcaneDiagramCaption: '5×5 Dewdrop Lattice',
        spellIds: spellIdsOf(['monsoon_canopy_5x5']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_chain_lightning',
    title: 'Scroll of Chain Lightning',
    subtitle: 'Single-Use Cast or Dissect (+40 Mastery XP)',
    author: 'Stormpeak Scribes',
    bookKind: 'SpellScroll',
    branch: 'Elemental',
    sigilElement: 'WindLightning',
    coverAccentHex: '#facc15',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'auction_house',
      priceGold: 70,
      summaryLabel: 'Auction House (70g)',
    },
    loreSynopsis:
      'Copper-threaded scroll humming with captured mountain static.',
    scrollSpellId: getSpellByKeyOrThrow('chain_lightning').id,
    scrollDissectMasteryXp: 40,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Chain Lightning',
        requiredBranchProficiency: 0,
        studyEnergyCost: 6,
        studyMinutes: 10,
        loreText:
          'Hold by the wooden dowels so the five-target fork leaps forward cleanly.',
        arcaneDiagramCaption: 'Copper Arc Glyph',
        spellIds: spellIdsOf(['chain_lightning']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_cleanse',
    title: 'Scroll of Purify Poison & Curse',
    subtitle: 'Single-Use Cleanse or Dissect (+30 Mastery XP)',
    author: 'Temple Apothecary Scribes',
    bookKind: 'SpellScroll',
    branch: 'HealingLight',
    sigilElement: 'Light',
    coverAccentHex: '#fef08a',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 42,
      summaryLabel: 'Arcane Bookshop (42g)',
    },
    loreSynopsis:
      'Essential dungeoneer emergency scroll removing toxins and dark hexes instantaneously.',
    scrollSpellId: getSpellByKeyOrThrow('cleanse_toxin_curse').id,
    scrollDissectMasteryXp: 30,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Purification',
        requiredBranchProficiency: 0,
        studyEnergyCost: 5,
        studyMinutes: 10,
        loreText:
          'Silver ink dissolves into gentle warmth, washing venom cleanly away.',
        arcaneDiagramCaption: 'Silver Drop Seal',
        spellIds: spellIdsOf(['cleanse_toxin_curse']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_waystone_recall',
    title: 'Scroll of Waystone Recall',
    subtitle: 'Single-Use Emergency Warp or Dissect (+34 Mastery XP)',
    author: 'Wayfinder Cartographers',
    bookKind: 'SpellScroll',
    branch: 'SpatialUtility',
    sigilElement: 'Spatial',
    coverAccentHex: '#22d3ee',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'arcane_bookshop',
      priceGold: 60,
      summaryLabel: 'Arcane Bookshop (60g)',
    },
    loreSynopsis:
      'Emergency return scroll that pulls the traveler safely back to the nearest unlocked Waystone.',
    scrollSpellId: getSpellByKeyOrThrow('waystone_recall').id,
    scrollDissectMasteryXp: 34,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Waystone Recall',
        requiredBranchProficiency: 0,
        studyEnergyCost: 5,
        studyMinutes: 10,
        loreText:
          'Tear cleanly across the blue leyline seam to step instantaneously home.',
        arcaneDiagramCaption: 'Waystone Echo Glyph',
        spellIds: spellIdsOf(['waystone_recall']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_siphon_life',
    title: 'Scroll of Siphon Life',
    subtitle: 'Contraband Scroll or Dissect (+36 Mastery XP)',
    author: 'Black Market Inscriber',
    bookKind: 'SpellScroll',
    branch: 'ShadowCurse',
    sigilElement: 'Shadow',
    coverAccentHex: '#be123c',
    isForbiddenVolume: true,
    accessGate: {
      kind: 'shop_purchase',
      vendorVenue: 'black_market',
      priceGold: 75,
      summaryLabel: 'Black Market (75g · Contraband)',
    },
    loreSynopsis:
      'Crimson-inked parchment traded discreetly after 21:00; forbidden inside lawful towns.',
    scrollSpellId: getSpellByKeyOrThrow('siphon_life').id,
    scrollDissectMasteryXp: 36,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Siphon Life',
        requiredBranchProficiency: 0,
        studyEnergyCost: 6,
        studyMinutes: 10,
        loreText:
          'Draws life-force along a scarlet thread; guard patrols arrest anyone caught invoking it within city walls.',
        arcaneDiagramCaption: 'Crimson Drain Sigil',
        spellIds: spellIdsOf(['siphon_life']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_spell_reflect',
    title: 'Scroll of Spell Reflect',
    subtitle: 'Mage Guild Scroll or Dissect (+38 Mastery XP)',
    author: 'Tower Scribes',
    bookKind: 'SpellScroll',
    branch: 'Arcane',
    sigilElement: 'Arcane',
    coverAccentHex: '#c084fc',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'guild_membership',
      membershipId: 'guild:mage_tower',
      requiredGuildRank: 1,
      priceGold: 64,
      summaryLabel: 'Mage Tower Guild (Rank 1+ · 64g)',
    },
    loreSynopsis:
      'Issued to Mage Guild initiates before frontier expeditions against hostile spellcasters.',
    scrollSpellId: getSpellByKeyOrThrow('spell_reflect').id,
    scrollDissectMasteryXp: 38,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Inscribed Matrix: Spell Reflect',
        requiredBranchProficiency: 0,
        studyEnergyCost: 6,
        studyMinutes: 10,
        loreText:
          'Raises an instant mirrored ward capable of turning two incoming spells back.',
        arcaneDiagramCaption: 'Mirror Ward Prism',
        spellIds: spellIdsOf(['spell_reflect']),
      },
    ],
  }),
  defineBook({
    key: 'scroll_starfall',
    title: 'Ancient Scroll of Astral Starfall',
    subtitle: 'Dungeon Relic Scroll or Dissect (+60 Mastery XP)',
    author: 'First-Era Astromancers',
    bookKind: 'SpellScroll',
    branch: 'AncientForbidden',
    sigilElement: 'Ancient',
    coverAccentHex: '#f43f5e',
    isForbiddenVolume: false,
    accessGate: {
      kind: 'dungeon_drop',
      dungeonRank: 'A',
      priceGold: 0,
      summaryLabel: 'High-Rank Dungeon Drop (Rank A–S)',
    },
    loreSynopsis:
      'Golden vellum sealed inside ancient star-vaults; calls down falling stars once or imparts profound arcane mastery.',
    scrollSpellId: getSpellByKeyOrThrow('starfall_barrage').id,
    scrollDissectMasteryXp: 60,
    chapters: [
      {
        chapterNumber: 1,
        title: 'Ancient Matrix: Astral Starfall',
        requiredBranchProficiency: 0,
        studyEnergyCost: 8,
        studyMinutes: 15,
        loreText:
          'Invoke outdoors beneath open skies—or study its star-coordinates to accelerate Ancient mastery.',
        arcaneDiagramCaption: 'Falling Meteor Astrolabe',
        spellIds: spellIdsOf(['starfall_barrage']),
      },
    ],
  }),
];

export const BOOK_BY_ID: ReadonlyMap<GrimoireId, ReadableBookDefinition> = new Map(
  READABLE_BOOK_CATALOG.map((b) => [b.id, b])
);

export const BOOK_BY_KEY: ReadonlyMap<string, ReadableBookDefinition> = new Map(
  READABLE_BOOK_CATALOG.map((b) => [b.key, b])
);
