import {
  ClockSnapshot,
  FamilyId,
  HouseholdId,
  LocationId,
  NpcId,
  OvernightPassPayload,
  SeededRNG,
  createFamilyId,
  createGrimoireId,
  createHouseholdId,
  createLocationId,
  createNpcId,
  createSettlementId,
} from '@/core';
import { OCCUPATION_DEFINITIONS, OccupationId } from '@/data/definitions/occupations';
import { RACE_DEFINITIONS } from '@/data/definitions/races';
import { FamilySaveDelta } from '@/data/schemas/familySchema';
import { RegionalEconomy } from '@/simulation/economy/RegionalEconomy';
import { TradeRouteSystem } from '@/simulation/economy/TradeRouteSystem';
import {
  createLifecycleNpcDescriptor,
  registerNpcInPopulation,
  unregisterNpcFromPopulation,
} from '@/simulation/population/PopulationGenerator';
import { NpcRosterDescriptor, PopulationWorldState } from '@/simulation/population/types';
import { RelationshipGraph } from '@/simulation/relationships/RelationshipGraph';
import {
  DYNASTY_SOCIAL_CLASS_TITLES,
  FamilyAssetView,
  FamilyChronicleEntry,
  FamilyDynasty,
  FamilyGrimoireHeirloom,
  FamilyMemberRecord,
  FamilyMutableContext,
  FamilyTreeGenerationRow,
  FamilyTreeMemberView,
  FamilyTreeSnapshot,
  Household,
  KinshipRelationLabel,
  LandDeedRecord,
  MagicSchoolId,
  NobleTitleRecord,
  OrphanAuditReport,
  OvernightFamilyReport,
  PlayerCourtshipState,
  PlayerProposalResult,
  SocialClassTier,
} from '@/simulation/family/FamilyTypes';
import {
  rollMaxLifespanForMember,
  runDemographicBalancePass,
  runOvernightMortalityAndInheritancePass,
} from '@/simulation/family/InheritanceSystem';
import {
  proposePlayerMarriage,
  runOvernightCourtshipAndMarriagePass,
  startPlayerCourtship,
} from '@/simulation/family/MarriageSystem';
import {
  createInitialEducationForStage,
  deriveBaselineInheritedTraits,
  runOvernightEducationAndGrowthPass,
  runOvernightReproductionPass,
} from '@/simulation/family/ReproductionAndGrowth';
import { MacroWorld, SettlementNode } from '@/world/types';

const MAX_CHRONICLE_ENTRIES_PER_DYNASTY = 32;

const GRIMOIRE_TITLES_BY_SCHOOL: Readonly<Record<MagicSchoolId, readonly string[]>> = {
  Pyromancy: ['Codex of Hearth & Cinder', 'Emberforged Sutras', 'Tome of Solar Anvils'],
  Hydromancy: ['Tideweaver Folio', 'Frostmere Canticle', 'Grimoire of Silver Rains'],
  Aeromancy: ['Gale-Scribe Compendium', 'Stormcrest Manual', 'Whispering Zephyr Scroll'],
  Geomancy: ['Verdant Root Ledger', 'Stoneheart Annals', 'Harvest Blessing Tome'],
  Luminomancy: ['Dawnward Litany', 'Radiant Hearth Codex', 'Book of Starlight Wards'],
  Umbramancy: ['Twilight Veil Treatise', 'Duskbound Cipher', 'Lantern-in-Shadow Folio'],
  Aethermancy: ['Ley-Resonance Principia', 'Waystone Astrolabe Tome', 'Chronospace Monograph'],
};

function parseNumericNpcIndex(id: NpcId): number {
  const match = /^npc:(\d+)$/.exec(id);
  return match !== null ? Number(match[1]) : 0;
}

/**
 * Central Phase 5 Family, Dynasty, Household & Multi-Generational Lifecycle Manager.
 * Coordinates Marriage, Reproduction, Inherited Traits, Education/Apprenticeship,
 * Racial Mortality, Asset/Title Inheritance, Demographic Balance, and Family Tree Snapshots.
 */
export class FamilyManager {
  readonly world: MacroWorld;
  readonly population: PopulationWorldState;
  readonly relationships: RelationshipGraph;
  private regionalEconomy?: RegionalEconomy;
  private tradeRoutes?: TradeRouteSystem;
  private onPlayerInheritGold?: (amountGold: number) => void;
  private onNpcRetired?: (npcId: NpcId) => void;

  private readonly dynasties = new Map<FamilyId, FamilyDynasty>();
  private readonly households = new Map<HouseholdId, Household>();
  private readonly members = new Map<NpcId, FamilyMemberRecord>();
  private readonly seededNpcIdSet = new Set<NpcId>();
  private readonly deceasedSeededNpcIds = new Set<NpcId>();

  private readonly playerCourtship: PlayerCourtshipState = {
    spouseNpcId: null,
    marriedSinceDay: null,
    courtingNpcIds: [],
    familyId: null,
    householdId: null,
  };

  private nextFamilySeq = 1;
  private nextHouseholdSeq = 1;
  private nextDynamicNpcSeq = 1;
  private nextChronicleSeq = 1;
  private nextDeedSeq = 1;
  private nextTitleSeq = 1;
  private nextGrimoireSeq = 1;
  private hasGenerationalDivergence = false;
  private lastOvernightReport: OvernightFamilyReport | null = null;

  private readonly ctx: FamilyMutableContext;

  constructor(params: {
    readonly world: MacroWorld;
    readonly population: PopulationWorldState;
    readonly relationships: RelationshipGraph;
    readonly regionalEconomy?: RegionalEconomy;
    readonly tradeRoutes?: TradeRouteSystem;
    readonly onPlayerInheritGold?: (amountGold: number) => void;
    readonly onNpcRetired?: (npcId: NpcId) => void;
  }) {
    this.world = params.world;
    this.population = params.population;
    this.relationships = params.relationships;
    this.regionalEconomy = params.regionalEconomy;
    this.tradeRoutes = params.tradeRoutes;
    this.onPlayerInheritGold = params.onPlayerInheritGold;
    this.onNpcRetired = params.onNpcRetired;

    let maxNpcIndex = 0;
    for (const npc of this.population.allNpcs) {
      this.seededNpcIdSet.add(npc.id);
      const idx = parseNumericNpcIndex(npc.id);
      if (idx > maxNpcIndex) maxNpcIndex = idx;
    }
    this.nextDynamicNpcSeq = maxNpcIndex + 1;

    const getRegionalEconomy = () => this.regionalEconomy;
    const getTradeRoutes = () => this.tradeRoutes;
    const getOnPlayerInheritGold = () => this.onPlayerInheritGold;

    this.ctx = {
      world: this.world,
      population: this.population,
      relationships: this.relationships,
      get regionalEconomy() {
        return getRegionalEconomy();
      },
      get tradeRoutes() {
        return getTradeRoutes();
      },
      dynasties: this.dynasties,
      households: this.households,
      members: this.members,
      playerCourtship: this.playerCourtship,
      get onPlayerInheritGold() {
        return getOnPlayerInheritGold();
      },
      onNpcRetired: (npcId) => {
        if (this.seededNpcIdSet.has(npcId)) {
          this.deceasedSeededNpcIds.add(npcId);
        }
        this.onNpcRetired?.(npcId);
      },
      allocateFamilyId: () => {
        const id = createFamilyId(`fam:${this.nextFamilySeq}`);
        this.nextFamilySeq += 1;
        return id;
      },
      allocateHouseholdId: () => {
        const id = createHouseholdId(`house:${this.nextHouseholdSeq}`);
        this.nextHouseholdSeq += 1;
        return id;
      },
      allocateNpcId: () => {
        const id = createNpcId(`npc:${this.nextDynamicNpcSeq}`);
        this.nextDynamicNpcSeq += 1;
        return id;
      },
      allocateDeedId: () => {
        const id = `deed:${this.nextDeedSeq}`;
        this.nextDeedSeq += 1;
        return id;
      },
      allocateTitleId: () => {
        const id = `title:${this.nextTitleSeq}`;
        this.nextTitleSeq += 1;
        return id;
      },
      allocateGrimoireId: () => {
        const id = createGrimoireId(`grim:${this.nextGrimoireSeq}`);
        this.nextGrimoireSeq += 1;
        return id;
      },
      appendDynastyChronicle: (familyId, entry) => {
        const dynasty = this.dynasties.get(familyId);
        if (dynasty === undefined) return null;
        const created: FamilyChronicleEntry = {
          id: `fchron:${this.nextChronicleSeq}`,
          ...entry,
        };
        this.nextChronicleSeq += 1;
        dynasty.chronicleEntries.unshift(created);
        if (dynasty.chronicleEntries.length > MAX_CHRONICLE_ENTRIES_PER_DYNASTY) {
          dynasty.chronicleEntries.length = MAX_CHRONICLE_ENTRIES_PER_DYNASTY;
        }
        return created;
      },
    };

    this.initializeFromPopulation();
  }

  attachEconomyAdapters(params: {
    readonly regionalEconomy?: RegionalEconomy;
    readonly tradeRoutes?: TradeRouteSystem;
    readonly onPlayerInheritGold?: (amountGold: number) => void;
    readonly onNpcRetired?: (npcId: NpcId) => void;
  }): void {
    if (params.regionalEconomy !== undefined) this.regionalEconomy = params.regionalEconomy;
    if (params.tradeRoutes !== undefined) this.tradeRoutes = params.tradeRoutes;
    if (params.onPlayerInheritGold !== undefined) {
      this.onPlayerInheritGold = params.onPlayerInheritGold;
    }
    if (params.onNpcRetired !== undefined) this.onNpcRetired = params.onNpcRetired;
    this.syncInitialBusinessesIntoDynasties();
  }

  getContext(): FamilyMutableContext {
    return this.ctx;
  }

  getDynasty(familyId: FamilyId): FamilyDynasty | undefined {
    return this.dynasties.get(familyId);
  }

  getAllDynasties(): readonly FamilyDynasty[] {
    return Array.from(this.dynasties.values());
  }

  getHousehold(householdId: HouseholdId): Household | undefined {
    return this.households.get(householdId);
  }

  getAllHouseholds(): readonly Household[] {
    return Array.from(this.households.values());
  }

  getMemberRecord(npcId: NpcId): FamilyMemberRecord | undefined {
    return this.members.get(npcId);
  }

  getAllMembers(): readonly FamilyMemberRecord[] {
    return Array.from(this.members.values());
  }

  getPlayerCourtshipState(): Readonly<PlayerCourtshipState> {
    return this.playerCourtship;
  }

  getLastOvernightReport(): OvernightFamilyReport | null {
    return this.lastOvernightReport;
  }

  /**
   * Phase 10 Foundation: Begins romantic courtship with an eligible NPC.
   */
  beginCourtshipWithNpc(npcId: NpcId, clock: ClockSnapshot): PlayerProposalResult {
    const res = startPlayerCourtship(this.ctx, npcId, clock);
    if (res.ok) {
      this.hasGenerationalDivergence = true;
    }
    return res;
  }

  /**
   * Phase 10 Foundation: Proposes marriage to an eligible NPC.
   */
  proposeMarriageToNpc(
    npcId: NpcId,
    clock: ClockSnapshot,
    playerSurname = 'Wayfarer'
  ): PlayerProposalResult {
    const res = proposePlayerMarriage(this.ctx, npcId, clock, playerSurname);
    if (res.ok) {
      this.hasGenerationalDivergence = true;
    }
    return res;
  }

  /**
   * Runs the daily Overnight Generational Pass across all 28-day seasonal cycles:
   * household upkeep -> education & 112-day growth -> racial mortality & inheritance ->
   * courtship & marriage -> pregnancy & childbirth -> demographic balance.
   */
  onOvernightPass(transition: OvernightPassPayload, rng: SeededRNG): OvernightFamilyReport {
    this.hasGenerationalDivergence = true;

    // 1. Light daily household resource & savings accrual from working adults
    for (const house of this.households.values()) {
      let workingAdults = 0;
      for (const mId of house.memberIds) {
        const rec = this.members.get(mId);
        if (rec !== undefined && rec.status === 'alive' && rec.lifeStage === 'Adult') {
          workingAdults += 1;
          rec.personalSavingsGold += 2 + rec.socialClass;
        }
      }
      if (workingAdults > 0) {
        house.sharedGold += workingAdults * 2;
        house.pantryFoodUnits = Math.max(8, Math.min(90, house.pantryFoodUnits + workingAdults - 1));
        house.firewoodUnits = Math.max(6, Math.min(80, house.firewoodUnits + (transition.toSeason === 'Winter' ? -1 : 1)));
        const dynasty = this.dynasties.get(house.familyId);
        if (dynasty !== undefined) {
          dynasty.familyWealth += workingAdults;
        }
      }
    }

    // 2. Education lessons, apprenticeships, and Infant -> Child -> Youth -> Adult transitions
    const eduReport = runOvernightEducationAndGrowthPass(
      this.ctx,
      transition,
      rng.fork('family-edu-growth')
    );

    // 3. Racial lifespan mortality & estate/title/grimoire/business inheritance
    const mortalityReport = runOvernightMortalityAndInheritancePass(
      this.ctx,
      transition,
      rng.fork('family-mortality-inherit')
    );

    // 4. Courtship & NPC-NPC weddings (with Incest Guard)
    const marriageReport = runOvernightCourtshipAndMarriagePass(
      this.ctx,
      transition,
      rng.fork('family-marriage')
    );

    // 5. Conception & childbirths (with Inherited Traits & Bloodlines)
    const reproReport = runOvernightReproductionPass(
      this.ctx,
      transition,
      rng.fork('family-reproduction')
    );

    // 6. Demographic balance & essential civic role continuity
    const demogReport = runDemographicBalancePass(
      this.ctx,
      transition,
      rng.fork('family-demographics')
    );

    const activeDynastiesCount = Array.from(this.dynasties.values()).filter(
      (d) => d.headOfHouseId !== null
    ).length;

    const report: OvernightFamilyReport = {
      marriagesCelebrated: marriageReport.marriagesCelebrated,
      pregnanciesStarted: reproReport.pregnanciesStarted,
      birthsDelivered: reproReport.birthsDelivered,
      educationLessonsTaught: eduReport.educationLessonsTaught,
      apprenticeshipsEnrolled: eduReport.apprenticeshipsEnrolled,
      graduationsCompleted: eduReport.graduationsCompleted,
      naturalDeaths: mortalityReport.naturalDeaths,
      inheritancesExecuted: mortalityReport.inheritancesExecuted,
      pioneersImmigrated: demogReport.pioneersImmigrated,
      activeDynastiesCount,
      activeHouseholdsCount: this.households.size,
      livingPopulationCount: this.population.allNpcs.length,
      dayNumber: transition.toDay,
      season: transition.toSeason,
      year: transition.toYear,
    };

    this.lastOvernightReport = report;
    return report;
  }

  /**
   * Builds a rich, read-only multi-generation FamilyTreeSnapshot for FamilyTreePanel.tsx.
   */
  getFamilyTreeSnapshot(subjectNpcId: NpcId): FamilyTreeSnapshot | null {
    const subject = this.members.get(subjectNpcId);
    if (subject === undefined) return null;

    const dynasty = this.dynasties.get(subject.currentFamilyId);
    if (dynasty === undefined) return null;

    const household =
      subject.householdId !== null ? this.households.get(subject.householdId) ?? null : null;

    // Collect all dynasty members PLUS immediate blood ancestors, spouse, children, and grandchildren
    const includedIds = new Set<NpcId>(dynasty.memberIds);
    includedIds.add(subject.npcId);

    const addKinNeighborhood = (id: NpcId, depth: number): void => {
      if (depth <= 0) return;
      const rec = this.members.get(id);
      if (rec === undefined) return;
      includedIds.add(rec.npcId);
      if (rec.spouseId !== null && rec.spouseId !== 'player') {
        includedIds.add(rec.spouseId);
      }
      for (const fs of rec.formerSpouseIds) {
        includedIds.add(fs);
      }
      for (const pid of rec.parentIds) {
        includedIds.add(pid);
        addKinNeighborhood(pid, depth - 1);
      }
      for (const cid of rec.childIds) {
        includedIds.add(cid);
        addKinNeighborhood(cid, depth - 1);
      }
    };
    addKinNeighborhood(subject.npcId, 2);

    const memberRecords: FamilyMemberRecord[] = [];
    for (const id of includedIds) {
      const rec = this.members.get(id);
      if (rec !== undefined) {
        memberRecords.push(rec);
      }
    }

    let livingMemberCount = 0;
    let deceasedMemberCount = 0;
    for (const rec of memberRecords) {
      if (rec.status === 'alive') livingMemberCount += 1;
      else deceasedMemberCount += 1;
    }

    const byGeneration = new Map<number, FamilyTreeMemberView[]>();
    for (const rec of memberRecords) {
      const homeSettlement = this.world.settlementById.get(rec.homeSettlementId);
      const homeLoc = homeSettlement?.locations.find((l) => l.id === rec.homeLocationId);
      const spouseName =
        rec.spouseId === 'player'
          ? 'Player Spouse'
          : rec.spouseId !== null
            ? this.members.get(rec.spouseId)?.fullName ?? null
            : rec.formerSpouseIds[0] !== undefined
              ? `${this.members.get(rec.formerSpouseIds[0])?.fullName ?? 'Late Partner'} (Late)`
              : null;

      const parentNames = rec.parentIds
        .map((pid) => this.members.get(pid)?.fullName)
        .filter((n): n is string => n !== undefined);

      const view: FamilyTreeMemberView = {
        record: rec,
        relationToSubject: this.describeKinshipRelation(subject, rec),
        occupationDisplayName:
          rec.lifeStage === 'Infant'
            ? 'Infant'
            : rec.lifeStage === 'Child'
              ? 'Scholar Pupil'
              : rec.lifeStage === 'Youth' && !rec.education.graduated
                ? `Apprentice ${OCCUPATION_DEFINITIONS[rec.education.targetOccupationId].displayName}`
                : OCCUPATION_DEFINITIONS[rec.occupationId].displayName,
        homeSettlementName: homeSettlement?.name ?? 'Realm',
        homeLocationName: homeLoc?.name ?? 'Homestead',
        spouseName,
        parentNames,
      };

      let list = byGeneration.get(rec.generationIndex);
      if (list === undefined) {
        list = [];
        byGeneration.set(rec.generationIndex, list);
      }
      list.push(view);
    }

    const sortedGenIndices = Array.from(byGeneration.keys()).sort((a, b) => a - b);
    const generationRows: FamilyTreeGenerationRow[] = sortedGenIndices.map((genIdx) => {
      const rowMembers = byGeneration.get(genIdx) ?? [];
      rowMembers.sort((a, b) => b.record.ageYears - a.record.ageYears);
      const label =
        genIdx === 1
          ? 'Generation 1 · Founders & Elders'
          : `Generation ${genIdx} · ${genIdx === 2 ? 'Heirs & Householders' : 'Descendants'}`;
      return {
        generationIndex: genIdx,
        label,
        members: rowMembers,
      };
    });

    const originSettlementName =
      this.world.settlementById.get(dynasty.originSettlementId)?.name ?? 'Heartland';
    const headOfHouseName =
      dynasty.headOfHouseId === 'player'
        ? 'Player Founder'
        : dynasty.headOfHouseId !== null
          ? this.members.get(dynasty.headOfHouseId)?.fullName ?? 'Vacant'
          : 'Lineage Memorial';

    const houses = dynasty.ownedHouseLocationIds.map((locId) => {
      for (const s of this.world.settlements) {
        const found = s.locations.find((l) => l.id === locId);
        if (found !== undefined) {
          return { locationId: locId, name: found.name, settlementName: s.name };
        }
      }
      return { locationId: locId, name: 'Family Cottage', settlementName: originSettlementName };
    });

    const businesses: FamilyAssetView['businesses'][number][] = [];
    if (this.regionalEconomy !== undefined) {
      const seenBizIds = new Set<string>();
      for (const bizId of dynasty.ownedBusinessIds) {
        const biz = this.regionalEconomy.getBusinessById(bizId);
        if (biz !== undefined && !seenBizIds.has(biz.id)) {
          seenBizIds.add(biz.id);
          businesses.push({
            businessId: biz.id,
            name: biz.name,
            kind: biz.kind,
            settlementName: biz.settlementName,
            capitalGold: biz.capitalGold,
            dailyNetProfitGold: biz.dailyNetProfitGold,
            ownerName: biz.ownerName,
          });
        }
      }
      // Also include any business owned directly by a living dynasty member
      for (const mId of dynasty.memberIds) {
        for (const biz of this.regionalEconomy.getBusinessesOwnedByNpc(mId)) {
          if (!seenBizIds.has(biz.id)) {
            seenBizIds.add(biz.id);
            businesses.push({
              businessId: biz.id,
              name: biz.name,
              kind: biz.kind,
              settlementName: biz.settlementName,
              capitalGold: biz.capitalGold,
              dailyNetProfitGold: biz.dailyNetProfitGold,
              ownerName: biz.ownerName,
            });
          }
        }
      }
    }

    const assets: FamilyAssetView = {
      dynastyWealthGold: dynasty.familyWealth,
      householdSharedGold: household?.sharedGold ?? 0,
      pantryFoodUnits: household?.pantryFoodUnits ?? 0,
      firewoodUnits: household?.firewoodUnits ?? 0,
      houses,
      businesses,
      landDeeds: [...dynasty.landDeeds],
      familyGrimoires: dynasty.familyGrimoires.map((g) => ({ ...g })),
      nobleTitles: [...dynasty.nobleTitles],
      heirloomItems: household !== null ? [...household.heirloomItems] : [],
    };

    return {
      subjectNpcId,
      dynasty,
      household,
      originSettlementName,
      headOfHouseName,
      traditionOccupationName: OCCUPATION_DEFINITIONS[dynasty.traditionOccupation].displayName,
      socialClassTitle: DYNASTY_SOCIAL_CLASS_TITLES[dynasty.socialClass],
      livingMemberCount,
      deceasedMemberCount,
      generationRows,
      assets,
      recentChronicles: dynasty.chronicleEntries.slice(0, 14),
    };
  }

  /**
   * Exhaustive cross-system Orphan Reference Audit verifying zero dangling NpcId, FamilyId,
   * or HouseholdId pointers across Population, Relationships, Economy, Caravans, and Families.
   */
  auditZeroOrphanReferences(): OrphanAuditReport {
    const violations: string[] = [];
    const activeIds = new Set<NpcId>(this.population.allNpcs.map((n) => n.id));

    if (activeIds.size !== this.population.npcById.size) {
      violations.push(
        `population.allNpcs (${activeIds.size}) !== population.npcById (${this.population.npcById.size})`
      );
    }

    // 1. Settlement rosters & travelers must only contain living active NPCs
    for (const [sId, roster] of this.population.rosterBySettlement.entries()) {
      for (const npcId of roster.npcIds) {
        if (!activeIds.has(npcId)) {
          violations.push(`Settlement ${sId} roster references missing/deceased NPC ${npcId}`);
        }
      }
      if (roster.elderNpcId !== undefined && !activeIds.has(roster.elderNpcId)) {
        violations.push(`Settlement ${sId} elderNpcId references missing NPC ${roster.elderNpcId}`);
      }
      if (roster.innkeeperNpcId !== undefined && !activeIds.has(roster.innkeeperNpcId)) {
        violations.push(
          `Settlement ${sId} innkeeperNpcId references missing NPC ${roster.innkeeperNpcId}`
        );
      }
      if (
        roster.guildReceptionistNpcId !== undefined &&
        !activeIds.has(roster.guildReceptionistNpcId)
      ) {
        violations.push(
          `Settlement ${sId} guildReceptionistNpcId references missing NPC ${roster.guildReceptionistNpcId}`
        );
      }
    }

    for (const travId of this.population.travelerNpcIds) {
      if (!activeIds.has(travId)) {
        violations.push(`travelerNpcIds references missing/deceased NPC ${travId}`);
      }
    }

    // 2. RelationshipGraph social circles must never point to deceased/missing NPCs
    for (const npcId of activeIds) {
      const edges = this.relationships.getNpcSocialCircle(npcId);
      for (const edge of edges) {
        if (!activeIds.has(edge.targetId as NpcId)) {
          violations.push(
            `Relationship edge from ${npcId} points to missing/deceased NPC ${edge.targetId}`
          );
        }
      }
    }

    // 3. Businesses & Caravans must never point to deceased/missing NPCs
    if (this.regionalEconomy !== undefined) {
      for (const biz of this.regionalEconomy.getAllBusinesses()) {
        if (biz.ownerKind === 'npc') {
          if (biz.ownerNpcId === undefined || !activeIds.has(biz.ownerNpcId)) {
            violations.push(
              `Business ${biz.id} (${biz.name}) references missing/deceased owner ${biz.ownerNpcId ?? 'undefined'}`
            );
          }
        }
        for (const empId of biz.employeeNpcIds) {
          if (!activeIds.has(empId)) {
            violations.push(
              `Business ${biz.id} employeeNpcIds references missing/deceased NPC ${empId}`
            );
          }
        }
      }
    }

    if (this.tradeRoutes !== undefined) {
      for (const caravan of this.tradeRoutes.getCaravans()) {
        if (!activeIds.has(caravan.merchantNpcId)) {
          violations.push(
            `Caravan ${caravan.caravanId} references missing/deceased merchant ${caravan.merchantNpcId}`
          );
        }
      }
    }

    // 4. Dynasties, Households & Genealogical Member Records
    for (const [famId, dynasty] of this.dynasties.entries()) {
      if (
        dynasty.headOfHouseId !== null &&
        dynasty.headOfHouseId !== 'player' &&
        !activeIds.has(dynasty.headOfHouseId)
      ) {
        violations.push(
          `Dynasty ${famId} headOfHouseId points to missing/deceased NPC ${dynasty.headOfHouseId}`
        );
      }
      for (const mId of dynasty.memberIds) {
        if (!this.members.has(mId)) {
          violations.push(`Dynasty ${famId} memberIds references unknown genealogical ID ${mId}`);
        }
      }
    }

    for (const [houseId, house] of this.households.entries()) {
      if (!this.dynasties.has(house.familyId)) {
        violations.push(`Household ${houseId} references missing dynasty ${house.familyId}`);
      }
      if (house.memberIds.length === 0 && !house.includesPlayer) {
        violations.push(`Household ${houseId} is an empty orphan household`);
      }
      if (house.headMemberId !== 'player' && !activeIds.has(house.headMemberId)) {
        violations.push(
          `Household ${houseId} headMemberId points to missing/deceased NPC ${house.headMemberId}`
        );
      }
      for (const mId of house.memberIds) {
        if (!activeIds.has(mId)) {
          violations.push(`Household ${houseId} memberIds contains missing/deceased NPC ${mId}`);
        }
      }
    }

    for (const [npcId, member] of this.members.entries()) {
      if (!this.dynasties.has(member.birthFamilyId)) {
        violations.push(`Member ${npcId} references missing birthFamilyId ${member.birthFamilyId}`);
      }
      if (!this.dynasties.has(member.currentFamilyId)) {
        violations.push(
          `Member ${npcId} references missing currentFamilyId ${member.currentFamilyId}`
        );
      }
      for (const pid of member.parentIds) {
        if (!this.members.has(pid)) {
          violations.push(`Member ${npcId} parentIds references unknown record ${pid}`);
        }
      }
      for (const cid of member.childIds) {
        if (!this.members.has(cid)) {
          violations.push(`Member ${npcId} childIds references unknown record ${cid}`);
        }
      }
      for (const fid of member.formerSpouseIds) {
        if (!this.members.has(fid)) {
          violations.push(`Member ${npcId} formerSpouseIds references unknown record ${fid}`);
        }
      }

      if (member.status === 'alive') {
        if (!activeIds.has(npcId)) {
          violations.push(`Member ${npcId} marked alive in FamilyManager but missing from Population`);
        }
        if (member.householdId !== null && !this.households.has(member.householdId)) {
          violations.push(
            `Living member ${npcId} references non-existent household ${member.householdId}`
          );
        }
        if (member.spouseId !== null && member.spouseId !== 'player') {
          const spouse = this.members.get(member.spouseId);
          if (spouse === undefined || spouse.status !== 'alive' || !activeIds.has(member.spouseId)) {
            violations.push(
              `Living member ${npcId} has deceased/missing active spouseId ${member.spouseId}`
            );
          } else if (spouse.spouseId !== npcId) {
            violations.push(
              `Asymmetric spouse link between ${npcId} and ${member.spouseId}`
            );
          }
        }
        if (
          member.education.mentorNpcId !== null &&
          !activeIds.has(member.education.mentorNpcId)
        ) {
          violations.push(
            `Living member ${npcId} education.mentorNpcId points to missing/deceased NPC ${member.education.mentorNpcId}`
          );
        }
      } else {
        if (activeIds.has(npcId)) {
          violations.push(`Deceased member ${npcId} still present in active PopulationWorldState`);
        }
        if (member.spouseId !== null) {
          violations.push(`Deceased member ${npcId} still has non-null active spouseId`);
        }
      }
    }

    return {
      clean: violations.length === 0,
      violations,
    };
  }

  /**
   * Exports compact FamilySaveDelta when generational state has diverged from Day-1 baseline.
   */
  exportFamilyDelta(): FamilySaveDelta | undefined {
    if (!this.hasGenerationalDivergence) {
      return undefined;
    }

    const dynamicSpawnedNpcs: FamilySaveDelta['dynamicSpawnedNpcs'] = [];
    for (const npc of this.population.allNpcs) {
      if (this.seededNpcIdSet.has(npc.id)) continue;
      dynamicSpawnedNpcs.push({
        npcId: npc.id,
        givenName: npc.givenName,
        familyName: npc.familyName,
        fullName: npc.fullName,
        raceId: npc.raceId,
        ageYears: npc.ageYears,
        birthday: { ...npc.birthday },
        occupationId: npc.occupationId,
        socialTier: npc.socialTier,
        homeSettlementId: npc.homeSettlementId,
        homeLocationId: npc.homeLocationId,
        workplaceLocationId: npc.workplaceLocationId,
        personality: {
          ...npc.personality,
          traitTags: [...npc.personality.traitTags],
        },
      });
    }

    return {
      hasGenerationalDivergence: true,
      nextFamilySeq: this.nextFamilySeq,
      nextHouseholdSeq: this.nextHouseholdSeq,
      nextDynamicNpcSeq: this.nextDynamicNpcSeq,
      nextChronicleSeq: this.nextChronicleSeq,
      nextDeedSeq: this.nextDeedSeq,
      nextTitleSeq: this.nextTitleSeq,
      nextGrimoireSeq: this.nextGrimoireSeq,
      playerCourtship: {
        spouseNpcId: this.playerCourtship.spouseNpcId,
        marriedSinceDay: this.playerCourtship.marriedSinceDay,
        courtingNpcIds: [...this.playerCourtship.courtingNpcIds],
        familyId: this.playerCourtship.familyId,
        householdId: this.playerCourtship.householdId,
      },
      deceasedSeededNpcIds: Array.from(this.deceasedSeededNpcIds),
      dynamicSpawnedNpcs,
      dynasties: Array.from(this.dynasties.values()).map((d) => ({
        ...d,
        memberIds: [...d.memberIds],
        ownedHouseLocationIds: [...d.ownedHouseLocationIds],
        ownedBusinessIds: [...d.ownedBusinessIds],
        landDeeds: d.landDeeds.map((l) => ({ ...l })),
        familyGrimoires: d.familyGrimoires.map((g) => ({ ...g })),
        nobleTitles: d.nobleTitles.map((t) => ({ ...t })),
        bloodlineTraits: [...d.bloodlineTraits],
        chronicleEntries: d.chronicleEntries.map((c) => ({ ...c })),
      })),
      households: Array.from(this.households.values()).map((h) => ({
        ...h,
        memberIds: [...h.memberIds],
        heirloomItems: [...h.heirloomItems],
      })),
      members: Array.from(this.members.values()).map((m) => ({
        ...m,
        parentIds: [...m.parentIds],
        formerSpouseIds: [...m.formerSpouseIds],
        childIds: [...m.childIds],
        inheritedTraits: {
          attributes: { ...m.inheritedTraits.attributes },
          magicAffinity: { ...m.inheritedTraits.magicAffinity },
          personalityTendencies: [...m.inheritedTraits.personalityTendencies],
          bloodlineTraits: [...m.inheritedTraits.bloodlineTraits],
        },
        education: { ...m.education },
        pregnancy: m.pregnancy !== null ? { ...m.pregnancy } : null,
      })),
    };
  }

  /**
   * Restores saved multi-generational family state, newborn/pioneer NPCs, and deceased removals.
   */
  applyFamilyDelta(delta?: FamilySaveDelta): void {
    if (delta === undefined || !delta.hasGenerationalDivergence) {
      return;
    }

    this.hasGenerationalDivergence = true;
    this.nextFamilySeq = delta.nextFamilySeq;
    this.nextHouseholdSeq = delta.nextHouseholdSeq;
    this.nextDynamicNpcSeq = delta.nextDynamicNpcSeq;
    this.nextChronicleSeq = delta.nextChronicleSeq;
    this.nextDeedSeq = delta.nextDeedSeq;
    this.nextTitleSeq = delta.nextTitleSeq;
    this.nextGrimoireSeq = delta.nextGrimoireSeq;

    this.playerCourtship.spouseNpcId =
      delta.playerCourtship.spouseNpcId !== null
        ? createNpcId(delta.playerCourtship.spouseNpcId)
        : null;
    this.playerCourtship.marriedSinceDay = delta.playerCourtship.marriedSinceDay;
    this.playerCourtship.courtingNpcIds.length = 0;
    for (const cid of delta.playerCourtship.courtingNpcIds) {
      this.playerCourtship.courtingNpcIds.push(createNpcId(cid));
    }
    this.playerCourtship.familyId =
      delta.playerCourtship.familyId !== null
        ? createFamilyId(delta.playerCourtship.familyId)
        : null;
    this.playerCourtship.householdId =
      delta.playerCourtship.householdId !== null
        ? createHouseholdId(delta.playerCourtship.householdId)
        : null;

    // 1. Remove seeded NPCs who passed away in the saved timeline
    this.deceasedSeededNpcIds.clear();
    for (const rawDeadId of delta.deceasedSeededNpcIds) {
      const deadId = createNpcId(rawDeadId);
      this.deceasedSeededNpcIds.add(deadId);
      unregisterNpcFromPopulation(this.population, deadId);
      this.relationships.removeDeceasedNpcReferences(deadId);
      this.tradeRoutes?.handleMerchantDeathOrReplacement(deadId, null);
      this.onNpcRetired?.(deadId);
    }

    // 2. Re-register dynamically born children & pioneer settlers
    const restoreRng = new SeededRNG(`${this.world.seed}::family-restore`);
    for (const dyn of delta.dynamicSpawnedNpcs) {
      const npcId = createNpcId(dyn.npcId);
      if (this.population.npcById.has(npcId)) continue;
      const settlement =
        this.world.settlementById.get(createSettlementId(dyn.homeSettlementId)) ??
        this.world.settlements[0];
      if (settlement === undefined) continue;

      const descriptor = createLifecycleNpcDescriptor({
        npcId,
        givenName: dyn.givenName,
        familyName: dyn.familyName,
        fullName: dyn.fullName,
        raceId: dyn.raceId,
        ageYears: dyn.ageYears,
        birthday: dyn.birthday,
        occupationId: dyn.occupationId,
        socialTierOverride: dyn.socialTier,
        settlement,
        world: this.world,
        homeLocationId: createLocationId(dyn.homeLocationId),
        workplaceLocationId: createLocationId(dyn.workplaceLocationId),
        personalityOverride: dyn.personality,
        rng: restoreRng.fork(`restore-npc:${dyn.npcId}`),
      });
      registerNpcInPopulation(this.population, descriptor);
    }

    // 3. Restore Dynasties, Households, and Member Records
    this.dynasties.clear();
    for (const d of delta.dynasties) {
      const familyId = createFamilyId(d.familyId);
      this.dynasties.set(familyId, {
        familyId,
        surname: d.surname,
        socialClass: d.socialClass,
        foundedYear: d.foundedYear,
        originSettlementId: createSettlementId(d.originSettlementId),
        headOfHouseId:
          d.headOfHouseId === null
            ? null
            : d.headOfHouseId === 'player'
              ? 'player'
              : createNpcId(d.headOfHouseId),
        familyWealth: d.familyWealth,
        reputation: d.reputation,
        traditionOccupation: d.traditionOccupation,
        generationCount: d.generationCount,
        memberIds: d.memberIds.map((id) => createNpcId(id)),
        ownedHouseLocationIds: d.ownedHouseLocationIds.map((id) => createLocationId(id)),
        ownedBusinessIds: [...d.ownedBusinessIds],
        landDeeds: d.landDeeds.map((l) => ({
          ...l,
          settlementId: createSettlementId(l.settlementId),
        })),
        familyGrimoires: d.familyGrimoires.map((g) => ({
          ...g,
          grimoireId: createGrimoireId(g.grimoireId),
        })),
        nobleTitles: d.nobleTitles.map((t) => ({
          ...t,
          seatSettlementId: createSettlementId(t.seatSettlementId),
        })),
        bloodlineTraits: [...d.bloodlineTraits],
        chronicleEntries: d.chronicleEntries.map((c) => ({
          id: c.id,
          year: c.year,
          season: c.season,
          day: c.day,
          totalDayStamp: c.totalDayStamp,
          category: c.category,
          summary: c.summary,
          ...(c.primaryNpcId !== undefined ? { primaryNpcId: createNpcId(c.primaryNpcId) } : {}),
          ...(c.secondaryNpcId !== undefined
            ? { secondaryNpcId: createNpcId(c.secondaryNpcId) }
            : {}),
        })),
      });
    }

    this.households.clear();
    for (const h of delta.households) {
      const householdId = createHouseholdId(h.householdId);
      this.households.set(householdId, {
        householdId,
        familyId: createFamilyId(h.familyId),
        settlementId: createSettlementId(h.settlementId),
        homeLocationId: createLocationId(h.homeLocationId),
        headMemberId: h.headMemberId === 'player' ? 'player' : createNpcId(h.headMemberId),
        memberIds: h.memberIds.map((id) => createNpcId(id)),
        includesPlayer: h.includesPlayer,
        sharedGold: h.sharedGold,
        pantryFoodUnits: h.pantryFoodUnits,
        firewoodUnits: h.firewoodUnits,
        heirloomItems: [...h.heirloomItems],
      });
    }

    this.members.clear();
    for (const m of delta.members) {
      const npcId = createNpcId(m.npcId);
      const record: FamilyMemberRecord = {
        npcId,
        givenName: m.givenName,
        familyName: m.familyName,
        fullName: m.fullName,
        raceId: m.raceId,
        appearance: m.appearance,
        birthFamilyId: createFamilyId(m.birthFamilyId),
        currentFamilyId: createFamilyId(m.currentFamilyId),
        householdId: m.householdId !== null ? createHouseholdId(m.householdId) : null,
        generationIndex: m.generationIndex,
        parentIds: m.parentIds.map((id) => createNpcId(id)),
        hasPlayerParent: m.hasPlayerParent,
        spouseId:
          m.spouseId === null
            ? null
            : m.spouseId === 'player'
              ? 'player'
              : createNpcId(m.spouseId),
        formerSpouseIds: m.formerSpouseIds.map((id) => createNpcId(id)),
        childIds: m.childIds.map((id) => createNpcId(id)),
        status: m.status,
        birthYear: m.birthYear,
        birthSeason: m.birthSeason,
        birthDay: m.birthDay,
        ...(m.deathYear !== undefined ? { deathYear: m.deathYear } : {}),
        ...(m.deathSeason !== undefined ? { deathSeason: m.deathSeason } : {}),
        ...(m.deathDay !== undefined ? { deathDay: m.deathDay } : {}),
        ...(m.causeOfDeath !== undefined ? { causeOfDeath: m.causeOfDeath } : {}),
        maxLifespanYears: m.maxLifespanYears,
        ageYears: m.ageYears,
        lifeStage: m.lifeStage,
        occupationId: m.occupationId,
        socialClass: m.socialClass,
        homeSettlementId: createSettlementId(m.homeSettlementId),
        homeLocationId: createLocationId(m.homeLocationId),
        personalSavingsGold: m.personalSavingsGold,
        inheritedTraits: {
          attributes: { ...m.inheritedTraits.attributes },
          magicAffinity: { ...m.inheritedTraits.magicAffinity },
          personalityTendencies: [...m.inheritedTraits.personalityTendencies],
          bloodlineTraits: [...m.inheritedTraits.bloodlineTraits],
        },
        education: {
          ...m.education,
          mentorNpcId:
            m.education.mentorNpcId !== null ? createNpcId(m.education.mentorNpcId) : null,
        },
        pregnancy:
          m.pregnancy !== null
            ? {
                ...m.pregnancy,
                partnerId:
                  m.pregnancy.partnerId === 'player'
                    ? 'player'
                    : createNpcId(m.pregnancy.partnerId),
              }
            : null,
        ...(m.inheritedEstateSummary !== undefined
          ? { inheritedEstateSummary: m.inheritedEstateSummary }
          : {}),
      };
      this.members.set(npcId, record);

      const liveNpc = this.population.npcById.get(npcId);
      if (liveNpc !== undefined && record.status === 'alive') {
        liveNpc.familyName = record.familyName;
        liveNpc.fullName = record.fullName;
        liveNpc.ageYears = record.ageYears;
        liveNpc.lifeStage = record.lifeStage;
        liveNpc.occupationId = record.occupationId;
        liveNpc.socialTier = record.socialClass;
        liveNpc.homeLocationId = record.homeLocationId;
        liveNpc.familyId = record.currentFamilyId;
        if (record.householdId !== null) {
          liveNpc.householdId = record.householdId;
        }
      }
    }
  }

  private describeKinshipRelation(
    subject: FamilyMemberRecord,
    other: FamilyMemberRecord
  ): KinshipRelationLabel {
    if (subject.npcId === other.npcId) return 'Self';
    if (subject.spouseId === other.npcId) return 'Spouse';
    if (subject.formerSpouseIds.includes(other.npcId)) return 'Late Spouse';
    if (subject.parentIds.includes(other.npcId)) return 'Parent';
    if (subject.childIds.includes(other.npcId)) return 'Child';

    for (const pid of subject.parentIds) {
      const pRec = this.members.get(pid);
      if (pRec?.parentIds.includes(other.npcId)) return 'Grandparent';
      if (pRec !== undefined) {
        for (const gpid of pRec.parentIds) {
          if (this.members.get(gpid)?.parentIds.includes(other.npcId)) {
            return 'Great-Grandparent';
          }
        }
      }
    }

    for (const cid of subject.childIds) {
      const cRec = this.members.get(cid);
      if (cRec?.spouseId === other.npcId) return 'Child-in-Law';
      if (cRec?.childIds.includes(other.npcId)) return 'Grandchild';
      if (cRec !== undefined) {
        for (const gcid of cRec.childIds) {
          if (this.members.get(gcid)?.childIds.includes(other.npcId)) {
            return 'Great-Grandchild';
          }
        }
      }
    }

    const sharesParent =
      subject.parentIds.length > 0 &&
      other.parentIds.some((pid) => subject.parentIds.includes(pid));
    if (
      sharesParent ||
      (subject.parentIds.length === 0 &&
        subject.birthFamilyId === other.birthFamilyId &&
        subject.generationIndex === other.generationIndex)
    ) {
      return 'Sibling';
    }

    return 'Dynasty Kin';
  }

  /**
   * Deterministically constructs Year-1 multi-generation dynasties, households,
   * married couples, parent-child lineages, family assets (houses, businesses, land deeds,
   * grimoires, noble titles), and child/youth apprenticeships across all 78 settlements.
   */
  private initializeFromPopulation(): void {
    const rootRng = new SeededRNG(`${this.world.seed}::family-manager-init-v3`);

    for (const settlement of this.world.settlements) {
      const roster = this.population.rosterBySettlement.get(settlement.id);
      if (roster === undefined) continue;

      const sRng = rootRng.fork(`fam-init:${settlement.id}`);
      const npcs = roster.npcIds
        .map((id) => this.population.npcById.get(id))
        .filter((n): n is NpcRosterDescriptor => n !== undefined);

      // Group by surname within settlement
      const bySurname = new Map<string, NpcRosterDescriptor[]>();
      for (const npc of npcs) {
        const key = `${npc.familyName}::${npc.raceId}`;
        let group = bySurname.get(key);
        if (group === undefined) {
          group = [];
          bySurname.set(key, group);
        }
        group.push(npc);
      }

      for (const group of bySurname.values()) {
        this.seedDynastyGroup(settlement, group, sRng);
      }
    }

    this.syncInitialBusinessesIntoDynasties();
  }

  private seedDynastyGroup(
    settlement: SettlementNode,
    group: readonly NpcRosterDescriptor[],
    rng: SeededRNG
  ): void {
    const sorted = [...group].sort((a, b) => b.ageYears - a.ageYears);
    const patriarch = sorted[0];
    if (patriarch === undefined) return;

    const familyId = this.ctx.allocateFamilyId();
    const maxTier = sorted.reduce<SocialClassTier>(
      (acc, n) => (n.socialTier > acc ? (n.socialTier as SocialClassTier) : acc),
      patriarch.socialTier as SocialClassTier
    );

    const adultWorkers = sorted.filter(
      (n) => n.lifeStage === 'Adult' || n.lifeStage === 'Elder'
    );
    const traditionOccupation: OccupationId =
      (adultWorkers.find(
        (n) => n.occupationId !== 'VillageElder'
      ) ?? patriarch).occupationId;

    const foundedYearsAgo = Math.max(4, Math.min(180, patriarch.ageYears + rng.nextInt(5, 45)));
    const foundedYear = 1 - foundedYearsAgo;

    const ownedHouses: LocationId[] = [];
    for (const n of sorted) {
      if (!ownedHouses.includes(n.homeLocationId)) {
        ownedHouses.push(n.homeLocationId);
      }
    }

    const landDeeds: LandDeedRecord[] = [];
    if (
      maxTier >= 4 ||
      traditionOccupation === 'Farmer' ||
      traditionOccupation === 'Rancher' ||
      traditionOccupation === 'Herbalist' ||
      traditionOccupation === 'Lumberjack'
    ) {
      const acres = maxTier >= 6 ? rng.nextInt(24, 80) : rng.nextInt(4, 18);
      landDeeds.push({
        deedId: this.ctx.allocateDeedId(),
        settlementId: settlement.id,
        plotName: `${patriarch.familyName} ${maxTier >= 6 ? 'Demesne' : 'Homestead Acreage'}`,
        acres,
        estimatedValueGold: acres * (maxTier >= 6 ? 65 : 28),
      });
    }

    const nobleTitles: NobleTitleRecord[] = [];
    if (maxTier === 7) {
      nobleTitles.push({
        titleId: this.ctx.allocateTitleId(),
        titleName: `Sovereign House of ${settlement.name}`,
        tier: 7,
        seatSettlementId: settlement.id,
        grantedYear: foundedYear,
      });
    } else if (maxTier === 6) {
      nobleTitles.push({
        titleId: this.ctx.allocateTitleId(),
        titleName: `Baron of ${settlement.name}`,
        tier: 6,
        seatSettlementId: settlement.id,
        grantedYear: foundedYear,
      });
    } else if (maxTier === 5 && (traditionOccupation === 'Knight' || traditionOccupation === 'TowerMage')) {
      nobleTitles.push({
        titleId: this.ctx.allocateTitleId(),
        titleName:
          traditionOccupation === 'Knight'
            ? `Chevalier of ${settlement.name}`
            : `High Magus of ${settlement.name}`,
        tier: 5,
        seatSettlementId: settlement.id,
        grantedYear: foundedYear,
      });
    }

    const dynasty: FamilyDynasty = {
      familyId,
      surname: patriarch.familyName,
      socialClass: maxTier,
      foundedYear,
      originSettlementId: settlement.id,
      headOfHouseId: patriarch.id,
      familyWealth: maxTier * 110 + sorted.length * 45 + rng.nextInt(20, 140),
      reputation: Math.min(95, 10 + maxTier * 8 + rng.nextInt(-5, 12)),
      traditionOccupation,
      generationCount: 1,
      memberIds: sorted.map((n) => n.id),
      ownedHouseLocationIds: ownedHouses,
      ownedBusinessIds: [],
      landDeeds,
      familyGrimoires: [],
      nobleTitles,
      bloodlineTraits: [],
      chronicleEntries: [],
    };
    this.dynasties.set(familyId, dynasty);

    // Organize lineage generations inside this house:
    // Elders -> Gen 1; Adults (if Elder old enough to be parent) -> Gen 2 (else Gen 1); Youth/Child/Infant -> child of Adult (or Elder)
    const adultThreshold = RACE_DEFINITIONS[patriarch.raceId].stageThresholds.adult;
    const elders = sorted.filter((n) => n.lifeStage === 'Elder');
    const adults = sorted.filter((n) => n.lifeStage === 'Adult');
    const youthsAndKids = sorted.filter(
      (n) => n.lifeStage === 'Youth' || n.lifeStage === 'Child' || n.lifeStage === 'Infant'
    );

    const householdId = this.ctx.allocateHouseholdId();
    const primaryHomeId = patriarch.homeLocationId;
    const heirloomItems: string[] = [];
    if (maxTier >= 5) heirloomItems.push(`Crest Signet of House ${dynasty.surname}`);
    if (OCCUPATION_DEFINITIONS[traditionOccupation].category === 'craft_processing') {
      heirloomItems.push(`Ancestral ${OCCUPATION_DEFINITIONS[traditionOccupation].displayName}'s Tools`);
    }

    const household: Household = {
      householdId,
      familyId,
      settlementId: settlement.id,
      homeLocationId: primaryHomeId,
      headMemberId: patriarch.id,
      memberIds: sorted.map((n) => n.id),
      includesPlayer: false,
      sharedGold: 60 + maxTier * 35 + rng.nextInt(10, 60),
      pantryFoodUnits: 14 + sorted.length * 4,
      firewoodUnits: 12 + sorted.length * 3,
      heirloomItems,
    };
    this.households.set(householdId, household);

    const genMap = new Map<NpcId, number>();
    const parentsMap = new Map<NpcId, NpcId[]>();
    const spouseMap = new Map<NpcId, NpcId>();

    // Pair married Elders if 2+
    if (elders.length >= 2) {
      const e0 = elders[0]!;
      const e1 = elders[1]!;
      if (Math.abs(e0.ageYears - e1.ageYears) <= adultThreshold) {
        spouseMap.set(e0.id, e1.id);
        spouseMap.set(e1.id, e0.id);
      }
    }
    for (const e of elders) {
      genMap.set(e.id, 1);
    }

    // Assign Adults to Gen 2 if an Elder is old enough to be their parent, else Gen 1; pair co-dwelling Adults
    const gen1Parents: NpcId[] =
      elders.length > 0
        ? spouseMap.has(elders[0]!.id)
          ? [elders[0]!.id, spouseMap.get(elders[0]!.id)!]
          : [elders[0]!.id]
        : [];

    for (const a of adults) {
      if (elders[0] !== undefined && elders[0].ageYears - a.ageYears >= adultThreshold) {
        genMap.set(a.id, 2);
        parentsMap.set(a.id, [...gen1Parents]);
      } else {
        genMap.set(a.id, 1);
      }
    }

    // Pair unmarried Gen-1 Adults if 2+ without shared parents
    const singleGen1Adults = adults.filter((a) => genMap.get(a.id) === 1);
    if (singleGen1Adults.length >= 2) {
      const a0 = singleGen1Adults[0]!;
      const a1 = singleGen1Adults[1]!;
      if (Math.abs(a0.ageYears - a1.ageYears) <= adultThreshold) {
        spouseMap.set(a0.id, a1.id);
        spouseMap.set(a1.id, a0.id);
      }
    }

    const parentPoolForKids: NpcId[] =
      adults[0] !== undefined
        ? spouseMap.has(adults[0].id)
          ? [adults[0].id, spouseMap.get(adults[0].id)!]
          : [adults[0].id]
        : gen1Parents;

    const parentGenForKids =
      parentPoolForKids[0] !== undefined ? (genMap.get(parentPoolForKids[0]) ?? 1) : 1;

    for (const kid of youthsAndKids) {
      if (parentPoolForKids.length > 0) {
        genMap.set(kid.id, parentGenForKids + 1);
        parentsMap.set(kid.id, [...parentPoolForKids]);
      } else {
        genMap.set(kid.id, 1);
      }
    }

    let maxGen = 1;
    for (const npc of sorted) {
      const memberRng = rng.fork(`member:${npc.id}`);
      const genIdx = genMap.get(npc.id) ?? 1;
      if (genIdx > maxGen) maxGen = genIdx;

      const socialClass = Math.max(npc.socialTier, maxTier >= 6 ? maxTier - 1 : npc.socialTier) as SocialClassTier;
      const traits = deriveBaselineInheritedTraits({
        npc,
        socialClass,
        rng: memberRng,
      });
      for (const b of traits.bloodlineTraits) {
        if (!dynasty.bloodlineTraits.includes(b)) {
          dynasty.bloodlineTraits.push(b);
        }
      }

      const maxLifespan = Math.max(
        npc.ageYears + rng.nextInt(3, 14),
        rollMaxLifespanForMember(npc.raceId, traits, memberRng)
      );

      const parentIds = parentsMap.get(npc.id) ?? [];
      const spouseId = spouseMap.get(npc.id) ?? null;

      const record: FamilyMemberRecord = {
        npcId: npc.id,
        givenName: npc.givenName,
        familyName: npc.familyName,
        fullName: npc.fullName,
        raceId: npc.raceId,
        appearance: npc.appearance,
        birthFamilyId: familyId,
        currentFamilyId: familyId,
        householdId,
        generationIndex: genIdx,
        parentIds,
        hasPlayerParent: false,
        spouseId,
        formerSpouseIds: [],
        childIds: [],
        status: 'alive',
        birthYear: 1 - npc.ageYears,
        birthSeason: npc.birthday.season,
        birthDay: npc.birthday.day,
        maxLifespanYears: maxLifespan,
        ageYears: npc.ageYears,
        lifeStage: npc.lifeStage,
        occupationId: npc.occupationId,
        socialClass,
        homeSettlementId: settlement.id,
        homeLocationId: primaryHomeId,
        personalSavingsGold: 25 + socialClass * 24 + memberRng.nextInt(5, 45),
        inheritedTraits: traits,
        education: {
          curriculum: 'family_trade_apprenticeship',
          mentorNpcId: null,
          mentorName: null,
          targetOccupationId: npc.occupationId,
          progress01: 1,
          lessonsCompleted: 40,
          graduated: npc.lifeStage === 'Adult' || npc.lifeStage === 'Elder',
        },
        pregnancy: null,
      };

      this.members.set(npc.id, record);
      npc.familyId = familyId;
      npc.householdId = householdId;
      // Align co-dwelling family homeLocationId without dirtying Day-1 delta flag
      npc.homeLocationId = primaryHomeId;
    }

    dynasty.generationCount = maxGen;

    // Populate childIds from parentIds and assign initial education/apprenticeship for Child/Youth
    for (const npc of sorted) {
      const rec = this.members.get(npc.id);
      if (rec === undefined) continue;
      for (const pid of rec.parentIds) {
        const pRec = this.members.get(pid);
        if (pRec !== undefined && !pRec.childIds.includes(rec.npcId)) {
          pRec.childIds.push(rec.npcId);
        }
      }
      if (rec.spouseId !== null && rec.spouseId !== 'player' && rec.npcId < rec.spouseId) {
        this.relationships.applyNpcToNpcInteraction({
          npcAId: rec.npcId,
          npcBId: rec.spouseId,
          delta: { friendship: 30, trust: 30, respect: 24, romance: 82 },
          tagsForA: ['Partner', 'Family'],
          tagsForB: ['Partner', 'Family'],
          currentTotalDay: 0,
        });
      }
      rec.education = createInitialEducationForStage({
        ctx: this.ctx,
        member: rec,
        dynasty,
        settlement,
        rng: rng.fork(`init-edu:${rec.npcId}`),
      });
    }

    // Seed Family Grimoire Heirlooms for arcane, scholarly, or AncientBloodline houses
    const hasArcaneHeritage =
      dynasty.bloodlineTraits.includes('ancient_ley_resonance') ||
      OCCUPATION_DEFINITIONS[traditionOccupation].category === 'magic_scholarship';
    if (hasArcaneHeritage) {
      const patriarchRec = this.members.get(patriarch.id)!;
      const school = patriarchRec.inheritedTraits.magicAffinity.primarySchool;
      const titles = GRIMOIRE_TITLES_BY_SCHOOL[school];
      const grimoire: FamilyGrimoireHeirloom = {
        grimoireId: this.ctx.allocateGrimoireId(),
        title: `${dynasty.surname}'s ${rng.pick(titles)}`,
        school,
        tier: maxTier >= 6 ? 'Archmage' : maxTier >= 4 ? 'Adept' : 'Apprentice',
        passedDownCount: Math.max(0, maxGen - 1),
      };
      dynasty.familyGrimoires.push(grimoire);
    }

    this.ctx.appendDynastyChronicle(familyId, {
      year: 1,
      season: 'Spring',
      day: 1,
      totalDayStamp: 0,
      category: 'founding',
      summary: `House ${dynasty.surname} stands in ${settlement.name} (${DYNASTY_SOCIAL_CLASS_TITLES[dynasty.socialClass]} · Tradition: ${OCCUPATION_DEFINITIONS[traditionOccupation].displayName}).`,
      primaryNpcId: patriarch.id,
    });
  }

  private syncInitialBusinessesIntoDynasties(): void {
    if (this.regionalEconomy === undefined) return;
    for (const biz of this.regionalEconomy.getAllBusinesses()) {
      if (biz.ownerKind !== 'npc' || biz.ownerNpcId === undefined) continue;
      const ownerRec = this.members.get(biz.ownerNpcId);
      if (ownerRec === undefined) continue;
      const dynasty = this.dynasties.get(ownerRec.currentFamilyId);
      if (dynasty !== undefined && !dynasty.ownedBusinessIds.includes(biz.id)) {
        dynasty.ownedBusinessIds.push(biz.id);
      }
    }
  }
}
