import {
  FamilyId,
  GrimoireId,
  HouseholdId,
  LocationId,
  NpcId,
  Season,
  SettlementId,
} from '@/core';
import { OccupationId } from '@/data/definitions/occupations';
import { LifeStage, NpcAppearance, RaceId } from '@/data/definitions/races';
import { PersonalityDimension } from '@/data/schemas/npcPhase3Schema';

export type SocialClassTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const DYNASTY_SOCIAL_CLASS_TITLES: Readonly<Record<SocialClassTier, string>> = {
  1: 'Vagrant / Fringe',
  2: 'Commoner / Peasant',
  3: 'Artisan / Guildfolk',
  4: 'Merchant / Landowner',
  5: 'Knight / Magus',
  6: 'Noble / Baron',
  7: 'Royalty / Sovereign',
};

export const MAGIC_SCHOOL_IDS = [
  'Pyromancy',
  'Hydromancy',
  'Aeromancy',
  'Geomancy',
  'Luminomancy',
  'Umbramancy',
  'Aethermancy',
] as const;

export type MagicSchoolId = (typeof MAGIC_SCHOOL_IDS)[number];

export const BLOODLINE_TRAIT_IDS = [
  'ancient_ley_resonance',
  'noble_crest',
  'sovereign_crown_blood',
  'master_artisan_lineage',
  'sylvan_starlight',
  'mountain_forge_heart',
  'wild_alpha_instinct',
] as const;

export type BloodlineTraitId = (typeof BLOODLINE_TRAIT_IDS)[number];

export const BLOODLINE_TRAIT_LABELS: Readonly<
  Record<BloodlineTraitId, { readonly title: string; readonly effect: string }>
> = {
  ancient_ley_resonance: {
    title: 'Ancient Ley Resonance',
    effect: '+18 Magic Affinity, extended lifespan, and innate Aethermancy attunement',
  },
  noble_crest: {
    title: 'High Noble Crest',
    effect: 'Heraldic succession right to Baronial estates and courtly prestige',
  },
  sovereign_crown_blood: {
    title: 'Sovereign Crown Bloodline',
    effect: 'Royal succession claim, regal charisma, and crown treasury inheritance',
  },
  master_artisan_lineage: {
    title: 'Master Artisan Lineage',
    effect: '+14 Craftsmanship aptitude and accelerated family trade apprenticeship',
  },
  sylvan_starlight: {
    title: 'Sylvan Starlight Heritage',
    effect: '+12 Dexterity & Verdancy/Luminomancy affinity',
  },
  mountain_forge_heart: {
    title: 'Mountain Forge-Heart',
    effect: '+14 Vitality & Smithing endurance',
  },
  wild_alpha_instinct: {
    title: 'Keen Wild-Alpha Instinct',
    effect: '+14 Agility & wilderness scouting acuity',
  },
};

export type EducationCurriculumId =
  | 'early_childhood'
  | 'scholar_academics'
  | 'family_trade_apprenticeship'
  | 'arcane_tutelage'
  | 'martial_squire';

export interface InheritedAttributes {
  strength: number; // 1..100
  dexterity: number; // 1..100
  intelligence: number; // 1..100
  vitality: number; // 1..100
  charisma: number; // 1..100
  craftsmanship: number; // 1..100
}

export interface MagicAffinityProfile {
  score: number; // 0..100
  readonly primarySchool: MagicSchoolId;
  readonly secondarySchool?: MagicSchoolId;
}

export interface InheritedTraitsProfile {
  readonly attributes: InheritedAttributes;
  readonly magicAffinity: MagicAffinityProfile;
  readonly personalityTendencies: readonly PersonalityDimension[];
  readonly bloodlineTraits: readonly BloodlineTraitId[];
}

export interface EducationProgress {
  curriculum: EducationCurriculumId;
  mentorNpcId: NpcId | null;
  mentorName: string | null;
  targetOccupationId: OccupationId;
  progress01: number; // 0..1
  lessonsCompleted: number;
  graduated: boolean;
}

export interface PregnancyState {
  readonly partnerId: NpcId | 'player';
  readonly conceivedTotalDay: number;
  readonly dueTotalDay: number;
  readonly expectedTermDays: number;
}

export type FamilyChronicleCategory =
  | 'founding'
  | 'marriage'
  | 'birth'
  | 'education'
  | 'graduation'
  | 'death'
  | 'inheritance'
  | 'pioneer_arrival';

export interface FamilyChronicleEntry {
  readonly id: string;
  readonly year: number;
  readonly season: Season;
  readonly day: number;
  readonly totalDayStamp: number;
  readonly category: FamilyChronicleCategory;
  readonly summary: string;
  readonly primaryNpcId?: NpcId;
  readonly secondaryNpcId?: NpcId;
}

export interface LandDeedRecord {
  readonly deedId: string;
  readonly settlementId: SettlementId;
  readonly plotName: string;
  readonly acres: number;
  readonly estimatedValueGold: number;
}

export interface FamilyGrimoireHeirloom {
  readonly grimoireId: GrimoireId;
  readonly title: string;
  readonly school: MagicSchoolId;
  readonly tier: 'Apprentice' | 'Adept' | 'Archmage' | 'Mythic';
  passedDownCount: number;
}

export interface NobleTitleRecord {
  readonly titleId: string;
  readonly titleName: string;
  readonly tier: 5 | 6 | 7;
  readonly seatSettlementId: SettlementId;
  readonly grantedYear: number;
}

/**
 * Dynasty / Lineage record persisting across multiple generations (living & ancestral).
 */
export interface FamilyDynasty {
  readonly familyId: FamilyId;
  surname: string;
  socialClass: SocialClassTier;
  readonly foundedYear: number;
  readonly originSettlementId: SettlementId;
  headOfHouseId: NpcId | 'player' | null;
  familyWealth: number;
  reputation: number; // -100..100
  traditionOccupation: OccupationId;
  generationCount: number;
  readonly memberIds: NpcId[];
  readonly ownedHouseLocationIds: LocationId[];
  readonly ownedBusinessIds: string[];
  readonly landDeeds: LandDeedRecord[];
  readonly familyGrimoires: FamilyGrimoireHeirloom[];
  readonly nobleTitles: NobleTitleRecord[];
  readonly bloodlineTraits: BloodlineTraitId[];
  readonly chronicleEntries: FamilyChronicleEntry[];
}

/**
 * Shared domestic unit binding co-dwelling family members to a physical home & shared resources.
 */
export interface Household {
  readonly householdId: HouseholdId;
  familyId: FamilyId;
  settlementId: SettlementId;
  homeLocationId: LocationId;
  headMemberId: NpcId | 'player';
  readonly memberIds: NpcId[];
  includesPlayer: boolean;
  sharedGold: number;
  pantryFoodUnits: number;
  firewoodUnits: number;
  readonly heirloomItems: string[];
}

export type MemberVitalStatus = 'alive' | 'deceased';

export type CauseOfDeath = 'natural_old_age' | 'illness' | 'calamity';

/**
 * Permanent genealogical record for every NPC (both living residents and deceased ancestors)
 * so multi-generation Family Trees and Incest Guards remain 100% intact across centuries.
 */
export interface FamilyMemberRecord {
  readonly npcId: NpcId;
  readonly givenName: string;
  familyName: string;
  fullName: string;
  readonly raceId: RaceId;
  readonly appearance: NpcAppearance;
  readonly birthFamilyId: FamilyId;
  currentFamilyId: FamilyId;
  householdId: HouseholdId | null;
  readonly generationIndex: number; // 1 = founder generation, 2 = child, 3 = grandchild...
  readonly parentIds: readonly NpcId[];
  readonly hasPlayerParent: boolean;
  spouseId: NpcId | 'player' | null;
  readonly formerSpouseIds: NpcId[];
  readonly childIds: NpcId[];
  status: MemberVitalStatus;
  readonly birthYear: number;
  readonly birthSeason: Season;
  readonly birthDay: number;
  deathYear?: number;
  deathSeason?: Season;
  deathDay?: number;
  causeOfDeath?: CauseOfDeath;
  readonly maxLifespanYears: number;
  ageYears: number;
  lifeStage: LifeStage;
  occupationId: OccupationId;
  socialClass: SocialClassTier;
  homeSettlementId: SettlementId;
  homeLocationId: LocationId;
  personalSavingsGold: number;
  inheritedTraits: InheritedTraitsProfile;
  education: EducationProgress;
  pregnancy: PregnancyState | null;
  inheritedEstateSummary?: string;
}

/**
 * Player courtship & marriage foundation state (ready for Phase 10 romance expansion).
 */
export interface PlayerCourtshipState {
  spouseNpcId: NpcId | null;
  marriedSinceDay: number | null;
  readonly courtingNpcIds: NpcId[];
  familyId: FamilyId | null;
  householdId: HouseholdId | null;
}

export type KinshipRelationLabel =
  | 'Self'
  | 'Spouse'
  | 'Late Spouse'
  | 'Parent'
  | 'Grandparent'
  | 'Great-Grandparent'
  | 'Child'
  | 'Child-in-Law'
  | 'Grandchild'
  | 'Great-Grandchild'
  | 'Sibling'
  | 'Dynasty Kin';

export interface FamilyTreeMemberView {
  readonly record: FamilyMemberRecord;
  readonly relationToSubject: KinshipRelationLabel;
  readonly occupationDisplayName: string;
  readonly homeSettlementName: string;
  readonly homeLocationName: string;
  readonly spouseName: string | null;
  readonly parentNames: readonly string[];
}

export interface FamilyTreeGenerationRow {
  readonly generationIndex: number;
  readonly label: string;
  readonly members: readonly FamilyTreeMemberView[];
}

export interface FamilyAssetView {
  readonly dynastyWealthGold: number;
  readonly householdSharedGold: number;
  readonly pantryFoodUnits: number;
  readonly firewoodUnits: number;
  readonly houses: ReadonlyArray<{
    readonly locationId: LocationId;
    readonly name: string;
    readonly settlementName: string;
  }>;
  readonly businesses: ReadonlyArray<{
    readonly businessId: string;
    readonly name: string;
    readonly kind: string;
    readonly settlementName: string;
    readonly capitalGold: number;
    readonly dailyNetProfitGold: number;
    readonly ownerName: string;
  }>;
  readonly landDeeds: readonly LandDeedRecord[];
  readonly familyGrimoires: readonly FamilyGrimoireHeirloom[];
  readonly nobleTitles: readonly NobleTitleRecord[];
  readonly heirloomItems: readonly string[];
}

/**
 * Read-only UI snapshot consumed by FamilyTreePanel.tsx without mutating simulation internals.
 */
export interface FamilyTreeSnapshot {
  readonly subjectNpcId: NpcId;
  readonly dynasty: FamilyDynasty;
  readonly household: Household | null;
  readonly originSettlementName: string;
  readonly headOfHouseName: string;
  readonly traditionOccupationName: string;
  readonly socialClassTitle: string;
  readonly livingMemberCount: number;
  readonly deceasedMemberCount: number;
  readonly generationRows: readonly FamilyTreeGenerationRow[];
  readonly assets: FamilyAssetView;
  readonly recentChronicles: readonly FamilyChronicleEntry[];
}

export interface OvernightFamilyReport {
  readonly marriagesCelebrated: number;
  readonly pregnanciesStarted: number;
  readonly birthsDelivered: number;
  readonly educationLessonsTaught: number;
  readonly apprenticeshipsEnrolled: number;
  readonly graduationsCompleted: number;
  readonly naturalDeaths: number;
  readonly inheritancesExecuted: number;
  readonly pioneersImmigrated: number;
  readonly activeDynastiesCount: number;
  readonly activeHouseholdsCount: number;
  readonly livingPopulationCount: number;
  readonly dayNumber: number;
  readonly season: Season;
  readonly year: number;
}

export interface OrphanAuditReport {
  readonly clean: boolean;
  readonly violations: readonly string[];
}

export interface IncestCheckResult {
  readonly closelyRelated: boolean;
  readonly relationDegree?: string;
}

export interface PlayerProposalResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly familyId?: FamilyId;
  readonly householdId?: HouseholdId;
}

/**
 * Controlled simulation context passed into MarriageSystem, ReproductionAndGrowth, and InheritanceSystem
 * so all family subsystems remain modular, cycle-free, and 100% decoupled from UI/React.
 */
export interface FamilyMutableContext {
  readonly world: import('@/world/types').MacroWorld;
  readonly population: import('@/simulation/population/types').PopulationWorldState;
  readonly relationships: import('@/simulation/relationships/RelationshipGraph').RelationshipGraph;
  readonly regionalEconomy?: import('@/simulation/economy/RegionalEconomy').RegionalEconomy;
  readonly tradeRoutes?: import('@/simulation/economy/TradeRouteSystem').TradeRouteSystem;
  readonly dynasties: Map<FamilyId, FamilyDynasty>;
  readonly households: Map<HouseholdId, Household>;
  readonly members: Map<NpcId, FamilyMemberRecord>;
  readonly playerCourtship: PlayerCourtshipState;
  readonly onPlayerInheritGold?: (amountGold: number) => void;
  readonly onNpcRetired?: (npcId: NpcId) => void;

  allocateFamilyId(): FamilyId;
  allocateHouseholdId(): HouseholdId;
  allocateNpcId(): NpcId;
  allocateDeedId(): string;
  allocateTitleId(): string;
  allocateGrimoireId(): GrimoireId;
  appendDynastyChronicle(
    familyId: FamilyId,
    entry: Omit<FamilyChronicleEntry, 'id'>
  ): FamilyChronicleEntry | null;
}

