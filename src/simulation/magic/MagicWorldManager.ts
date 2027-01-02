import { GrimoireId, NpcId, OvernightPassPayload, SpellId } from '@/core';
import {
  GuildMembershipId,
  MasterDisciplineId,
} from '@/data/definitions/grimoires';
import { MAGIC_WEAPON_BY_KEY, RUNE_BY_ID } from '@/data/definitions/magicWeapons';
import { SPELL_BY_ID, SpellSubElement } from '@/data/definitions/spells';
import { MagicSaveDelta } from '@/data/schemas/magicSchema';
import { EconomySimulationManager } from '@/simulation/economy/EconomySimulationManager';
import {
  ApprenticeshipActionResult,
  ApprenticeshipSystem,
} from '@/simulation/magic/ApprenticeshipSystem';
import {
  EnchantActionResult,
  EnchantingSystem,
  WeaponArtExecutionResult,
} from '@/simulation/magic/EnchantingSystem';
import {
  BookAccessEvaluation,
  BookActionFeedback,
  GrimoireAccessContext,
  GrimoireSystem,
} from '@/simulation/magic/GrimoireSystem';
import {
  MagicSystem,
  SpellCastOutcome,
  SpellWorldEffectHooks,
} from '@/simulation/magic/MagicSystem';
import { PopulationWorldState } from '@/simulation/population/types';
import { RelationshipGraph } from '@/simulation/relationships/RelationshipGraph';
import { ReputationSystem } from '@/simulation/relationships/ReputationSystem';
import { DungeonRank, MacroWorld, TileCoord } from '@/world/types';

export interface OvernightMagicReport {
  readonly manaRestored: number;
  readonly energyRestored: number;
  readonly hpRestored: number;
  readonly learnedSpellCount: number;
  readonly activeApprenticeshipsCount: number;
  readonly dayNumber: number;
}

/**
 * Unified pure-headless Phase 7 Magic World Manager coordinating:
 * - MagicSystem (112 spells across 7 branches, real-time casting, Mana & Spell Mastery)
 * - EnchantingSystem (10 magic weapon types, 6 rarities, Weapon Arts, Rune Sockets, Enhancing/Enchanting)
 * - GrimoireSystem (SpellScroll, SpellTome, Grimoire across 4 access gates & Guild memberships)
 * - ApprenticeshipSystem (11 living Grand Masters across settlements, trials, private grimoires & discounts)
 * Zero React/DOM/Canvas imports, zero Math.random().
 */
export class MagicWorldManager {
  readonly magic: MagicSystem;
  readonly enchanting: EnchantingSystem;
  readonly grimoires: GrimoireSystem;
  readonly apprenticeships: ApprenticeshipSystem;

  private readonly economy: EconomySimulationManager;
  private readonly relationships: RelationshipGraph;
  private readonly reputation: ReputationSystem;
  private lastOvernightReport: OvernightMagicReport | null = null;

  constructor(params: {
    readonly world: MacroWorld;
    readonly population: PopulationWorldState;
    readonly economy: EconomySimulationManager;
    readonly relationships: RelationshipGraph;
    readonly reputation: ReputationSystem;
    readonly seedStarters?: boolean;
  }) {
    const seedStarters = params.seedStarters ?? true;
    this.economy = params.economy;
    this.relationships = params.relationships;
    this.reputation = params.reputation;

    this.magic = new MagicSystem(seedStarters);
    this.enchanting = new EnchantingSystem(seedStarters);
    this.grimoires = new GrimoireSystem(seedStarters);
    this.apprenticeships = new ApprenticeshipSystem(params.world, params.population);

    // Seed small starter arcane reagents into player satchel so potions & enchanting work out of the box
    if (seedStarters) {
      if (this.economy.getSatchelItemCount('mana_crystal', 'Normal') === 0) {
        this.economy.addToPlayerSatchel('mana_crystal', 'Normal', 4);
      }
      if (this.economy.getSatchelItemCount('mana_potion', 'Normal') === 0) {
        this.economy.addToPlayerSatchel('mana_potion', 'Normal', 2);
      }
    }
  }

  getLastOvernightReport(): OvernightMagicReport | null {
    return this.lastOvernightReport;
  }

  buildGrimoireAccessContext(): GrimoireAccessContext {
    return {
      isDiscipleOf: (masterId, minRank = 1) =>
        this.apprenticeships.isDiscipleOf(masterId, minRank),
      getBranchProficiency: (branch) => this.magic.getBranchProficiencyLevel(branch),
      discountRatio: this.apprenticeships.getBestDiscountRatio(),
    };
  }

  evaluateBookAccess(bookId: GrimoireId): BookAccessEvaluation {
    return this.grimoires.evaluateBookAccess(bookId, this.buildGrimoireAccessContext());
  }

  getAllBookAccessEvaluations(): readonly BookAccessEvaluation[] {
    const ctx = this.buildGrimoireAccessContext();
    return this.grimoires
      .getAllCatalogBooks()
      .map((book) => this.grimoires.evaluateBookAccess(book.id, ctx));
  }

  getAvailableManaCrystalCount(): number {
    return (
      this.economy.getSatchelItemCount('mana_crystal', 'Normal') +
      this.economy.getSatchelItemCount('mana_crystal', 'Silver') +
      this.economy.getSatchelItemCount('mana_crystal', 'Gold') +
      this.economy.getSatchelItemCount('mana_crystal', 'Masterwork')
    );
  }

  private consumeManaCrystals(count: number): boolean {
    let remaining = Math.max(0, Math.round(count));
    if (remaining === 0) return true;
    if (this.getAvailableManaCrystalCount() < remaining) return false;

    const qualities = ['Normal', 'Silver', 'Gold', 'Masterwork'] as const;
    for (const q of qualities) {
      if (remaining <= 0) break;
      const have = this.economy.getSatchelItemCount('mana_crystal', q);
      if (have > 0) {
        const take = Math.min(have, remaining);
        this.economy.removeFromPlayerSatchel('mana_crystal', q, take);
        remaining -= take;
      }
    }
    return remaining === 0;
  }

  /**
   * Consumes a potion or food item from the player satchel to restore Mana/HP/Energy.
   */
  drinkOrEatConsumableFromSatchel(itemKey: string): {
    readonly ok: boolean;
    readonly message: string;
  } {
    const qualities = ['Normal', 'Silver', 'Gold', 'Masterwork'] as const;
    let foundQuality: (typeof qualities)[number] | null = null;
    for (const q of qualities) {
      if (this.economy.getSatchelItemCount(itemKey, q) > 0) {
        foundQuality = q;
        break;
      }
    }
    if (foundQuality === null) {
      return {
        ok: false,
        message: `You have no ${itemKey.replace(/_/g, ' ')} in your satchel.`,
      };
    }

    const res = this.magic.consumeManaItem(itemKey);
    if (res.ok) {
      this.economy.removeFromPlayerSatchel(itemKey, foundQuality, 1);
    }
    return { ok: res.ok, message: res.message };
  }

  /**
   * Purchases a Magic Weapon from the Arcane Armory / Enchanter (applies Blacksmith/Master discount).
   */
  buyMagicWeapon(weaponKey: string): EnchantActionResult {
    const def = MAGIC_WEAPON_BY_KEY.get(weaponKey);
    if (def === undefined) {
      return { ok: false, message: 'Unknown magic weapon.' };
    }
    if (def.originSource === 'dungeon_vault') {
      return {
        ok: false,
        message: `${def.name} is a Mythic Relic / Dungeon Vault treasure and cannot be bought in regular shops.`,
      };
    }
    const discount = this.apprenticeships.getBestDiscountRatio('master:blacksmith');
    const price = Math.round(def.priceGold * (1 - discount));
    if (this.economy.getPlayerGold() < price) {
      return {
        ok: false,
        message: `Need ${price}g to purchase ${def.name} (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    if (!this.economy.debitPlayerGold(price)) {
      return { ok: false, message: 'Insufficient gold.' };
    }
    const created = this.enchanting.grantWeapon(def.key);
    if (created === null) {
      this.economy.creditPlayerGold(price);
      return { ok: false, message: 'Could not forge weapon.' };
    }
    const stats = this.enchanting.getComputedWeaponStats(created.instanceId) ?? undefined;
    return {
      ok: true,
      goldSpent: price,
      weaponStats: stats,
      message: `Acquired ${def.name} (${def.weaponType} · ${def.rarity}) for ${price}g!`,
    };
  }

  /**
   * Purchases a Rune crystal to socket into weapons.
   */
  buyRune(runeId: string): EnchantActionResult {
    const rune = RUNE_BY_ID.get(runeId);
    if (rune === undefined) {
      return { ok: false, message: 'Unknown rune.' };
    }
    const discount = this.apprenticeships.getBestDiscountRatio('master:blacksmith');
    const price = Math.round(rune.priceGold * (1 - discount));
    if (this.economy.getPlayerGold() < price) {
      return {
        ok: false,
        message: `Need ${price}g for ${rune.name} (you have ${this.economy.getPlayerGold()}g).`,
      };
    }
    if (!this.economy.debitPlayerGold(price)) {
      return { ok: false, message: 'Insufficient gold.' };
    }
    this.enchanting.grantRune(rune.id);
    return {
      ok: true,
      goldSpent: price,
      message: `Purchased ${rune.name} for ${price}g.`,
    };
  }

  enhanceWeapon(instanceId: string, mode: 'enchanter' | 'self'): EnchantActionResult {
    return this.enchanting.enhanceWeapon({
      instanceId,
      mode,
      availableGold: this.economy.getPlayerGold(),
      availableCrystals: this.getAvailableManaCrystalCount(),
      discountRatio: this.apprenticeships.getBestDiscountRatio('master:blacksmith'),
      selfArcaneRank: this.magic.getOverallArcaneRank(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
      spendCrystals: (cnt) => this.consumeManaCrystals(cnt),
    });
  }

  enchantWeaponElement(instanceId: string, element: SpellSubElement): EnchantActionResult {
    return this.enchanting.enchantWeaponElement({
      instanceId,
      element,
      availableGold: this.economy.getPlayerGold(),
      availableCrystals: this.getAvailableManaCrystalCount(),
      discountRatio: this.apprenticeships.getBestDiscountRatio('master:blacksmith'),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
      spendCrystals: (cnt) => this.consumeManaCrystals(cnt),
    });
  }

  executeEquippedWeaponArt(): WeaponArtExecutionResult {
    const vitals = this.magic.getVitals();
    const buffs = this.magic.getBuffs();
    return this.enchanting.executeEquippedWeaponArt({
      currentMana: vitals.mana,
      currentEnergy: vitals.energy,
      spendManaAndEnergy: (manaCost, energyCost) => {
        const cur = this.magic.getVitals();
        if (cur.mana < manaCost || cur.energy < energyCost) return false;
        if (!this.magic.spendMana(manaCost)) return false;
        if (!this.magic.spendEnergy(energyCost)) return false;
        return true;
      },
      activeSpellInfusion: {
        element: buffs.weaponInfusionElement,
        bonusDamage: buffs.weaponInfusionBonusDamage,
      },
    });
  }

  // --- Guild Memberships, Books & Scrolls ---
  joinGuild(membershipId: GuildMembershipId): BookActionFeedback {
    const res = this.grimoires.joinGuild({
      membershipId,
      availableGold: this.economy.getPlayerGold(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
    });
    if (res.ok) {
      if (membershipId === 'guild:mage_tower') this.reputation.adjustGuildReputation('Mage', 12);
      if (membershipId === 'guild:adventurers')
        this.reputation.adjustGuildReputation('Adventurer', 12);
      if (membershipId === 'guild:artisans') this.reputation.adjustGuildReputation('Artisan', 12);
      if (membershipId === 'guild:royal_court') this.reputation.adjustKingdomReputation(10);
    }
    return res;
  }

  promoteGuildRank(membershipId: GuildMembershipId): BookActionFeedback {
    const res = this.grimoires.promoteGuildRank({
      membershipId,
      availableGold: this.economy.getPlayerGold(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
    });
    if (res.ok) {
      if (membershipId === 'guild:mage_tower') this.reputation.adjustGuildReputation('Mage', 16);
      if (membershipId === 'guild:adventurers')
        this.reputation.adjustGuildReputation('Adventurer', 16);
      if (membershipId === 'guild:artisans') this.reputation.adjustGuildReputation('Artisan', 16);
      if (membershipId === 'guild:royal_court') this.reputation.adjustKingdomReputation(14);
    }
    return res;
  }

  purchaseBook(bookId: GrimoireId): BookActionFeedback {
    return this.grimoires.purchaseBook({
      bookId,
      ctx: this.buildGrimoireAccessContext(),
      availableGold: this.economy.getPlayerGold(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
    });
  }

  borrowBookFromGuildLibrary(bookId: GrimoireId): BookActionFeedback {
    return this.grimoires.borrowFromGuildLibrary(bookId, this.buildGrimoireAccessContext());
  }

  discoverDungeonRelic(bookId: GrimoireId, dungeonRank: DungeonRank): BookActionFeedback {
    return this.grimoires.discoverDungeonRelic(bookId, dungeonRank);
  }

  studyBookChapter(bookId: GrimoireId, chapterNumber: number): BookActionFeedback {
    return this.grimoires.studyChapterAndLearn({
      bookId,
      chapterNumber,
      ctx: this.buildGrimoireAccessContext(),
      spendEnergy: (amt) => this.magic.spendEnergy(amt),
      learnSpell: (sid) => this.magic.learnSpell(sid),
      addSpellMasteryXp: (sid, xp) => {
        this.magic.addSpellMasteryXp(sid, xp, false);
      },
      grantWeapon: (weaponKey) => {
        this.enchanting.grantWeapon(weaponKey);
      },
    });
  }

  useScroll(params: {
    readonly bookId: GrimoireId;
    readonly mode: 'cast' | 'dissect';
    readonly origin: TileCoord;
    readonly isInLawfulCity?: boolean;
    readonly hooks?: SpellWorldEffectHooks;
  }): BookActionFeedback {
    return this.grimoires.consumeSpellScroll({
      bookId: params.bookId,
      mode: params.mode,
      spendEnergy: (amt) => this.magic.spendEnergy(amt),
      addSpellMasteryXp: (sid, xp) => this.magic.addSpellMasteryXp(sid, xp, false),
      executeScrollCast: (spellId) => {
        const out = this.magic.castSpell({
          spellId,
          origin: params.origin,
          isInLawfulCity: params.isInLawfulCity,
          fromScroll: true,
          instantResolve: true,
          hooks: params.hooks,
        });
        return { ok: out.ok, message: out.message };
      },
    });
  }

  // --- Grand Master Apprenticeship ---
  evaluateMasterEligibility(masterId: MasterDisciplineId) {
    return this.apprenticeships.evaluateEligibility({
      masterId,
      relationships: this.relationships,
    });
  }

  attemptMasterInitiationTrial(
    masterId: MasterDisciplineId,
    currentDay: number
  ): ApprenticeshipActionResult {
    const master = this.apprenticeships.getMasterById(masterId);
    const learnedSpells = this.magic.getLearnedSpells();
    const learnedInBranch =
      master?.branch !== undefined
        ? learnedSpells.filter((s) => s.branch === master.branch).length
        : learnedSpells.length;
    return this.apprenticeships.attemptInitiationTrial({
      masterId,
      learnedSpellsCountInBranch: learnedInBranch,
      totalLearnedSpellsCount: learnedSpells.length,
      availableGold: this.economy.getPlayerGold(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
      relationships: this.relationships,
      currentDay,
    });
  }

  requestMasterApprenticeship(
    masterId: MasterDisciplineId,
    currentDay: number
  ): ApprenticeshipActionResult {
    return this.apprenticeships.requestApprenticeship({
      masterId,
      relationships: this.relationships,
      currentDay,
    });
  }

  trainWithMaster(masterId: MasterDisciplineId, currentDay: number): ApprenticeshipActionResult {
    return this.apprenticeships.trainWithMaster({
      masterId,
      availableGold: this.economy.getPlayerGold(),
      spendGold: (amt) => this.economy.debitPlayerGold(amt),
      spendEnergy: (amt) => this.magic.spendEnergy(amt),
      learnSpell: (sid) => this.magic.learnSpell(sid),
      grantWeapon: (weaponKey) => {
        this.enchanting.grantWeapon(weaponKey);
      },
      relationships: this.relationships,
      currentDay,
    });
  }

  completeMasterSuccessionTask(
    masterId: MasterDisciplineId,
    taskId: string,
    currentDay: number
  ): ApprenticeshipActionResult {
    return this.apprenticeships.completeSuccessionTask({
      masterId,
      taskId,
      creditGold: (amt) => this.economy.creditPlayerGold(amt),
      relationships: this.relationships,
      currentDay,
    });
  }

  // --- Real-Time Tick & Overnight Pass ---
  tickRealtime(params: {
    readonly deltaRealSeconds: number;
    readonly petManaRegenPerMinute?: number;
    readonly isArcaneMistWeather?: boolean;
    readonly hooks?: SpellWorldEffectHooks;
  }): SpellCastOutcome | null {
    this.enchanting.tickCooldowns(params.deltaRealSeconds);
    return this.magic.tickRealtime(params);
  }

  onOvernightPass(transition: OvernightPassPayload): OvernightMagicReport {
    const recovery = this.magic.onOvernightSleepRecovery();
    const report: OvernightMagicReport = {
      manaRestored: recovery.manaRestored,
      energyRestored: recovery.energyRestored,
      hpRestored: recovery.hpRestored,
      learnedSpellCount: this.magic.getLearnedSpellIds().length,
      activeApprenticeshipsCount: this.apprenticeships.getAllApprenticeships().length,
      dayNumber: transition.toDay,
    };
    this.lastOvernightReport = report;
    return report;
  }

  getSpellName(spellId: SpellId): string {
    return SPELL_BY_ID.get(spellId)?.name ?? spellId;
  }

  exportMagicDelta(): MagicSaveDelta {
    return {
      magic: this.magic.exportSaveState(),
      enchanting: this.enchanting.exportSaveState(),
      grimoires: this.grimoires.exportSaveState(),
      apprenticeships: this.apprenticeships.exportSaveState(),
    };
  }

  applyMagicDelta(delta?: MagicSaveDelta): void {
    if (delta === undefined) return;
    this.magic.restoreSaveState(delta.magic);
    this.enchanting.restoreSaveState(delta.enchanting);
    this.grimoires.restoreSaveState(delta.grimoires);
    this.apprenticeships.restoreSaveState({
      passedTrialMasterIds: delta.apprenticeships.passedTrialMasterIds,
      apprenticeships: delta.apprenticeships.apprenticeships.map((a) => ({
        ...a,
        npcId: a.npcId as NpcId,
      })),
    });
  }
}
