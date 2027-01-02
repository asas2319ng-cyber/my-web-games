import { GrimoireId, SpellId } from '@/core';
import {
  BOOK_BY_ID,
  BOOK_BY_KEY,
  GUILD_MEMBERSHIP_IDS,
  GUILD_RANK_TITLES,
  GuildMembershipId,
  MasterDisciplineId,
  READABLE_BOOK_CATALOG,
  ReadableBookDefinition,
} from '@/data/definitions/grimoires';
import { SPELL_BY_ID, SpellBranchId } from '@/data/definitions/spells';
import { DungeonRank } from '@/world/types';

export interface GuildMembershipRecord {
  readonly membershipId: GuildMembershipId;
  readonly displayName: string;
  readonly joinFeeGold: number;
  readonly isMember: boolean;
  rank: number; // 0 = Non-Member, 1..6 = Initiate..Archmage
}

export interface BookAccessEvaluation {
  readonly book: ReadableBookDefinition;
  readonly canRead: boolean;
  readonly canAcquire: boolean;
  readonly isOwnedOrBorrowed: boolean;
  readonly scrollQuantity: number;
  readonly effectivePriceGold: number;
  readonly lockReason: string | null;
}

export interface BookActionFeedback {
  readonly ok: boolean;
  readonly message: string;
  readonly book?: ReadableBookDefinition;
  readonly learnedSpellIds?: readonly SpellId[];
  readonly unlockedWeaponKey?: string;
  readonly goldSpent?: number;
  readonly energySpent?: number;
}

export interface GrimoireSaveState {
  readonly guildRanks: Record<string, number>;
  readonly ownedBookIds: string[];
  readonly borrowedBookIds: string[];
  readonly discoveredDungeonBookIds: string[];
  readonly scrollQuantities: Record<string, number>;
  readonly studiedChapterKeys: string[];
}

export interface GrimoireAccessContext {
  readonly isDiscipleOf: (masterId: MasterDisciplineId, minRank?: number) => boolean;
  readonly getBranchProficiency: (branch: SpellBranchId) => number;
  readonly discountRatio?: number;
}

const GUILD_META: Readonly<
  Record<GuildMembershipId, { readonly displayName: string; readonly joinFeeGold: number }>
> = {
  'guild:mage_tower': { displayName: 'Arcane Tower & Mage Guild', joinFeeGold: 80 },
  'guild:royal_court': { displayName: 'Royal Court Charter', joinFeeGold: 110 },
  'guild:adventurers': { displayName: 'Realm Adventurers Guild', joinFeeGold: 60 },
  'guild:artisans': { displayName: 'United Artisans Guild', joinFeeGold: 70 },
};

const DUNGEON_RANK_ORDER: Readonly<Record<DungeonRank, number>> = {
  F: 1,
  E: 2,
  D: 3,
  C: 4,
  B: 5,
  A: 6,
  S: 7,
};

/**
 * Pure headless Phase 7 Readable Grimoires, Tomes & Scrolls System.
 * Enforces all 4 access conditions:
 * 1) Shop / Auction / Black Market purchase
 * 2) Guild Membership (`membershipId` + `guildRank`) for restricted purchase / library borrowing
 * 3) Master Apprenticeship private vaults
 * 4) High-Rank Dungeon Drops (never sold in regular shops)
 * Zero React/DOM/Canvas imports, zero Math.random().
 */
export class GrimoireSystem {
  private readonly guildRanks = new Map<GuildMembershipId, number>();
  private readonly ownedBookIds = new Set<GrimoireId>();
  private readonly borrowedBookIds = new Set<GrimoireId>();
  private readonly discoveredDungeonBookIds = new Set<GrimoireId>();
  private readonly scrollQuantities = new Map<GrimoireId, number>();
  private readonly studiedChapterKeys = new Set<string>();

  constructor(seedStarters = true) {
    for (const gid of GUILD_MEMBERSHIP_IDS) {
      this.guildRanks.set(gid, 0);
    }

    if (seedStarters) {
      // Player starts with 1 accessible starter Grimoire and 2 useful starter Scrolls so they can immediately test reading!
      const starterAlmanac = BOOK_BY_KEY.get('almanac_verdant_seasons');
      if (starterAlmanac !== undefined) {
        this.ownedBookIds.add(starterAlmanac.id);
      }
      const fireScroll = BOOK_BY_KEY.get('scroll_fireball');
      if (fireScroll !== undefined) {
        this.scrollQuantities.set(fireScroll.id, 1);
      }
      const recallScroll = BOOK_BY_KEY.get('scroll_waystone_recall');
      if (recallScroll !== undefined) {
        this.scrollQuantities.set(recallScroll.id, 1);
      }
    }
  }

  getAllCatalogBooks(): readonly ReadableBookDefinition[] {
    return READABLE_BOOK_CATALOG;
  }

  getBookById(bookId: GrimoireId): ReadableBookDefinition | undefined {
    return BOOK_BY_ID.get(bookId);
  }

  getGuildRank(membershipId: GuildMembershipId): number {
    return this.guildRanks.get(membershipId) ?? 0;
  }

  getAllGuildMemberships(): readonly GuildMembershipRecord[] {
    return GUILD_MEMBERSHIP_IDS.map((membershipId) => {
      const rank = this.guildRanks.get(membershipId) ?? 0;
      const meta = GUILD_META[membershipId];
      return {
        membershipId,
        displayName: meta.displayName,
        joinFeeGold: meta.joinFeeGold,
        isMember: rank >= 1,
        rank,
      };
    });
  }

  joinGuild(params: {
    readonly membershipId: GuildMembershipId;
    readonly availableGold: number;
    readonly spendGold: (amount: number) => boolean;
  }): BookActionFeedback {
    const meta = GUILD_META[params.membershipId];
    const currentRank = this.guildRanks.get(params.membershipId) ?? 0;
    if (currentRank >= 1) {
      return {
        ok: true,
        message: `Already a ${GUILD_RANK_TITLES[currentRank] ?? 'Member'} of ${meta.displayName}.`,
      };
    }
    if (params.availableGold < meta.joinFeeGold) {
      return {
        ok: false,
        message: `Enrollment in ${meta.displayName} requires ${meta.joinFeeGold}g (you have ${params.availableGold}g).`,
      };
    }
    if (!params.spendGold(meta.joinFeeGold)) {
      return { ok: false, message: 'Could not pay guild enrollment fee.' };
    }
    this.guildRanks.set(params.membershipId, 1);
    return {
      ok: true,
      goldSpent: meta.joinFeeGold,
      message: `Enrolled in ${meta.displayName} at Rank 1 (${GUILD_RANK_TITLES[1]})!`,
    };
  }

  promoteGuildRank(params: {
    readonly membershipId: GuildMembershipId;
    readonly availableGold: number;
    readonly spendGold: (amount: number) => boolean;
  }): BookActionFeedback {
    const meta = GUILD_META[params.membershipId];
    const currentRank = this.guildRanks.get(params.membershipId) ?? 0;
    if (currentRank < 1) {
      return {
        ok: false,
        message: `Join ${meta.displayName} first before taking a rank promotion exam.`,
      };
    }
    if (currentRank >= 6) {
      return {
        ok: false,
        message: `Already at highest rank (${GUILD_RANK_TITLES[6]}) in ${meta.displayName}.`,
      };
    }
    const fee = 75 + currentRank * 55;
    if (params.availableGold < fee) {
      return {
        ok: false,
        message: `Rank ${currentRank + 1} promotion exam costs ${fee}g (you have ${params.availableGold}g).`,
      };
    }
    if (!params.spendGold(fee)) {
      return { ok: false, message: 'Could not deduct promotion exam fee.' };
    }
    const nextRank = currentRank + 1;
    this.guildRanks.set(params.membershipId, nextRank);
    return {
      ok: true,
      goldSpent: fee,
      message: `Promoted in ${meta.displayName} to Rank ${nextRank} (${GUILD_RANK_TITLES[nextRank] ?? 'Adept'})!`,
    };
  }

  /** Direct rank setter used by tests / story milestones / Guild quests. */
  setGuildRankForProgression(membershipId: GuildMembershipId, rank: number): void {
    this.guildRanks.set(membershipId, Math.max(0, Math.min(6, Math.round(rank))));
  }

  getScrollQuantity(bookId: GrimoireId): number {
    return this.scrollQuantities.get(bookId) ?? 0;
  }

  hasStudiedChapter(bookId: GrimoireId, chapterNumber: number): boolean {
    return this.studiedChapterKeys.has(`${bookId}#ch${chapterNumber}`);
  }

  /**
   * Authoritative access gate evaluator enforcing all 4 Phase 7 access conditions.
   */
  evaluateBookAccess(bookId: GrimoireId, ctx: GrimoireAccessContext): BookAccessEvaluation {
    const book = BOOK_BY_ID.get(bookId);
    if (book === undefined) {
      throw new Error(`Unknown GrimoireId: ${bookId}`);
    }

    const gate = book.accessGate;
    const discount = Math.max(0, Math.min(0.5, ctx.discountRatio ?? 0));
    const effectivePriceGold = Math.round(gate.priceGold * (1 - discount));
    const scrollQty = this.scrollQuantities.get(book.id) ?? 0;
    const isOwned =
      this.ownedBookIds.has(book.id) ||
      this.discoveredDungeonBookIds.has(book.id) ||
      (book.bookKind === 'SpellScroll' && scrollQty > 0);
    const isBorrowed = this.borrowedBookIds.has(book.id);

    if (gate.kind === 'shop_purchase') {
      const canRead = isOwned;
      const canAcquire = book.bookKind === 'SpellScroll' ? true : !isOwned;
      return {
        book,
        canRead,
        canAcquire,
        isOwnedOrBorrowed: isOwned,
        scrollQuantity: scrollQty,
        effectivePriceGold,
        lockReason: canRead
          ? null
          : `Purchase from ${gate.summaryLabel} to open and study this volume.`,
      };
    }

    if (gate.kind === 'guild_membership') {
      const membershipId = gate.membershipId ?? 'guild:mage_tower';
      const reqRank = gate.requiredGuildRank ?? 1;
      const currentRank = this.guildRanks.get(membershipId) ?? 0;
      const guildName = GUILD_META[membershipId].displayName;
      const rankTitle = GUILD_RANK_TITLES[reqRank] ?? `Rank ${reqRank}`;
      const meetsGuild = currentRank >= reqRank;

      if (!meetsGuild) {
        return {
          book,
          canRead: false,
          canAcquire: false,
          isOwnedOrBorrowed: false,
          scrollQuantity: scrollQty,
          effectivePriceGold,
          lockReason: `Restricted: Requires ${guildName} membership at Rank ${reqRank} (${rankTitle}) or higher (currently ${GUILD_RANK_TITLES[currentRank] ?? 'Non-Member'}).`,
        };
      }

      const canRead = isOwned || isBorrowed;
      const canAcquire = book.bookKind === 'SpellScroll' ? true : !canRead;
      return {
        book,
        canRead,
        canAcquire,
        isOwnedOrBorrowed: canRead,
        scrollQuantity: scrollQty,
        effectivePriceGold,
        lockReason: canRead
          ? null
          : gate.allowLibraryBorrow
            ? `Authorized by ${guildName}: Borrow from Guild Library (free) or purchase your own copy (${effectivePriceGold}g).`
            : `Authorized by ${guildName}: Available for purchase (${effectivePriceGold}g).`,
      };
    }

    if (gate.kind === 'master_apprenticeship') {
      const masterId = gate.requiredMasterId;
      const reqRank = gate.requiredDiscipleRank ?? 1;
      const isAuthorizedDisciple = masterId !== undefined && ctx.isDiscipleOf(masterId, reqRank);

      if (!isAuthorizedDisciple) {
        return {
          book,
          canRead: false,
          canAcquire: false,
          isOwnedOrBorrowed: false,
          scrollQuantity: scrollQty,
          effectivePriceGold: 0,
          lockReason: `Private Vault: Must be accepted as a Disciple (${gate.summaryLabel}) to open and read your Master's private grimoire.`,
        };
      }

      return {
        book,
        canRead: true,
        canAcquire: false,
        isOwnedOrBorrowed: true,
        scrollQuantity: scrollQty,
        effectivePriceGold: 0,
        lockReason: null,
      };
    }

    // gate.kind === 'dungeon_drop'
    const discovered = this.discoveredDungeonBookIds.has(book.id) || scrollQty > 0;
    return {
      book,
      canRead: discovered,
      canAcquire: false,
      isOwnedOrBorrowed: discovered,
      scrollQuantity: scrollQty,
      effectivePriceGold: 0,
      lockReason: discovered
        ? null
        : `Lost Relic: Never sold in shops. Recover from a Rank ${gate.dungeonRank ?? 'A'}+ Dungeon vault.`,
    };
  }

  /**
   * Purchases a shop or guild-authorized book/scroll. Strictly blocks unauthorized Guild, Master, or Dungeon books.
   */
  purchaseBook(params: {
    readonly bookId: GrimoireId;
    readonly ctx: GrimoireAccessContext;
    readonly availableGold: number;
    readonly spendGold: (amount: number) => boolean;
  }): BookActionFeedback {
    const evalRes = this.evaluateBookAccess(params.bookId, params.ctx);
    const { book } = evalRes;

    if (book.accessGate.kind === 'dungeon_drop') {
      return {
        ok: false,
        book,
        message: `${book.title} is a lost dungeon relic and cannot be bought in any shop.`,
      };
    }
    if (book.accessGate.kind === 'master_apprenticeship') {
      return {
        ok: false,
        book,
        message: `${book.title} is a Grand Master's private grimoire — become their Disciple to read it.`,
      };
    }
    if (book.accessGate.kind === 'guild_membership' && !evalRes.canAcquire && !evalRes.isOwnedOrBorrowed) {
      return {
        ok: false,
        book,
        message: evalRes.lockReason ?? 'Guild rank requirement not met.',
      };
    }
    if (book.bookKind !== 'SpellScroll' && this.ownedBookIds.has(book.id)) {
      return {
        ok: false,
        book,
        message: `You already own ${book.title}.`,
      };
    }

    const price = evalRes.effectivePriceGold;
    if (params.availableGold < price) {
      return {
        ok: false,
        book,
        message: `Need ${price}g to purchase ${book.title} (you have ${params.availableGold}g).`,
      };
    }
    if (price > 0 && !params.spendGold(price)) {
      return { ok: false, book, message: 'Could not deduct purchase gold.' };
    }

    if (book.bookKind === 'SpellScroll') {
      this.scrollQuantities.set(book.id, (this.scrollQuantities.get(book.id) ?? 0) + 1);
    } else {
      this.ownedBookIds.add(book.id);
    }

    return {
      ok: true,
      book,
      goldSpent: price,
      message: `Purchased ${book.title} for ${price}g. Ready to open and read!`,
    };
  }

  /**
   * Borrows a Guild Library volume for reading & study (strictly checks membershipId + guildRank!).
   */
  borrowFromGuildLibrary(bookId: GrimoireId, ctx: GrimoireAccessContext): BookActionFeedback {
    const evalRes = this.evaluateBookAccess(bookId, ctx);
    const { book } = evalRes;

    if (book.accessGate.kind !== 'guild_membership' || !book.accessGate.allowLibraryBorrow) {
      return {
        ok: false,
        book,
        message: `${book.title} is not available for Guild Library borrowing.`,
      };
    }
    if (!evalRes.canAcquire && !evalRes.isOwnedOrBorrowed) {
      return {
        ok: false,
        book,
        message: evalRes.lockReason ?? 'Guild membership and rank required to borrow from the library.',
      };
    }

    this.borrowedBookIds.add(book.id);
    return {
      ok: true,
      book,
      message: `Checked out "${book.title}" from the Guild Library. Open the Grimoire Reader to study its chapters.`,
    };
  }

  /**
   * Grants a lost Dungeon Drop grimoire/tome/scroll when recovered from a qualifying Dungeon vault.
   */
  discoverDungeonRelic(bookId: GrimoireId, dungeonRank: DungeonRank): BookActionFeedback {
    const book = BOOK_BY_ID.get(bookId);
    if (book === undefined || book.accessGate.kind !== 'dungeon_drop') {
      return { ok: false, message: 'Not a dungeon relic volume.' };
    }
    const reqRank = book.accessGate.dungeonRank ?? 'C';
    if (DUNGEON_RANK_ORDER[dungeonRank] < DUNGEON_RANK_ORDER[reqRank]) {
      return {
        ok: false,
        book,
        message: `${book.title} only rests inside Rank ${reqRank}–S Dungeon vaults (current dungeon is Rank ${dungeonRank}).`,
      };
    }
    if (book.bookKind === 'SpellScroll') {
      this.scrollQuantities.set(book.id, (this.scrollQuantities.get(book.id) ?? 0) + 1);
    } else {
      this.discoveredDungeonBookIds.add(book.id);
    }
    return {
      ok: true,
      book,
      message: `Recovered ancient relic "${book.title}" from a Rank ${dungeonRank} Dungeon vault!`,
    };
  }

  /**
   * Opens a chapter inside a readable Grimoire or Tome, validates access + chapter proficiency,
   * spends small Energy for study, and permanently teaches the chapter's spells (and optional lineage weapon)!
   */
  studyChapterAndLearn(params: {
    readonly bookId: GrimoireId;
    readonly chapterNumber: number;
    readonly ctx: GrimoireAccessContext;
    readonly spendEnergy: (amount: number) => boolean;
    readonly learnSpell: (spellId: SpellId) => { readonly ok: boolean; readonly alreadyKnown: boolean };
    readonly addSpellMasteryXp: (spellId: SpellId, xp: number) => void;
    readonly grantWeapon?: (weaponKey: string) => void;
  }): BookActionFeedback {
    const evalRes = this.evaluateBookAccess(params.bookId, params.ctx);
    const { book } = evalRes;

    if (!evalRes.canRead) {
      return {
        ok: false,
        book,
        message: evalRes.lockReason ?? `You do not have permission to read "${book.title}".`,
      };
    }

    const chapter = book.chapters.find((c) => c.chapterNumber === params.chapterNumber);
    if (chapter === undefined) {
      return { ok: false, book, message: 'Chapter not found in this volume.' };
    }

    const branchProf = params.ctx.getBranchProficiency(book.branch);
    if (branchProf < chapter.requiredBranchProficiency) {
      return {
        ok: false,
        book,
        message: `${chapter.title} requires ${book.branch} Proficiency Lv.${chapter.requiredBranchProficiency} (currently Lv.${branchProf}). Study earlier chapters or cast ${book.branch} spells to deepen mastery.`,
      };
    }

    if (!params.spendEnergy(chapter.studyEnergyCost)) {
      return {
        ok: false,
        book,
        message: `Need ${chapter.studyEnergyCost} Energy to study ${chapter.title}. Rest or sleep to recover.`,
      };
    }

    const newlyLearned: SpellId[] = [];
    for (const sid of chapter.spellIds) {
      const res = params.learnSpell(sid);
      if (res.ok && !res.alreadyKnown) {
        newlyLearned.push(sid);
      } else if (res.ok) {
        // Re-studying refines existing Spell Mastery!
        params.addSpellMasteryXp(sid, 18);
      }
    }

    let unlockedWeaponKey: string | undefined;
    const chapterKey = `${book.id}#ch${chapter.chapterNumber}`;
    if (chapter.unlocksWeaponKey !== undefined && !this.studiedChapterKeys.has(chapterKey)) {
      params.grantWeapon?.(chapter.unlocksWeaponKey);
      unlockedWeaponKey = chapter.unlocksWeaponKey;
    }
    this.studiedChapterKeys.add(chapterKey);

    const names = newlyLearned
      .map((id) => SPELL_BY_ID.get(id)?.name ?? id)
      .join(', ');
    const wpnNote = unlockedWeaponKey !== undefined ? ` Also forged lineage weapon!` : '';

    return {
      ok: true,
      book,
      learnedSpellIds: newlyLearned,
      ...(unlockedWeaponKey !== undefined ? { unlockedWeaponKey } : {}),
      energySpent: chapter.studyEnergyCost,
      message:
        newlyLearned.length > 0
          ? `Studied ${chapter.title} (-${chapter.studyEnergyCost} Energy, ${chapter.studyMinutes}m) and learned: ${names}!${wpnNote}`
          : `Re-studied ${chapter.title} (-${chapter.studyEnergyCost} Energy) and gained +18 Spell Mastery XP.`,
    };
  }

  /**
   * Consumes 1 SpellScroll either to cast its spell immediately (0 Mana) or dissect it for Mastery XP.
   */
  consumeSpellScroll(params: {
    readonly bookId: GrimoireId;
    readonly mode: 'cast' | 'dissect';
    readonly spendEnergy: (amount: number) => boolean;
    readonly addSpellMasteryXp: (spellId: SpellId, xp: number) => {
      readonly leveledUp: boolean;
      readonly masteryLevel: number;
    };
    readonly executeScrollCast?: (spellId: SpellId) => { readonly ok: boolean; readonly message: string };
  }): BookActionFeedback {
    const book = BOOK_BY_ID.get(params.bookId);
    if (book === undefined || book.bookKind !== 'SpellScroll' || book.scrollSpellId === undefined) {
      return { ok: false, message: 'Not a valid Spell Scroll.' };
    }
    const qty = this.scrollQuantities.get(book.id) ?? 0;
    if (qty <= 0) {
      return { ok: false, book, message: `You have no copies of ${book.title} left.` };
    }

    if (params.mode === 'dissect') {
      if (!params.spendEnergy(5)) {
        return { ok: false, book, message: 'Need 5 Energy to dissect this scroll.' };
      }
      this.scrollQuantities.set(book.id, qty - 1);
      const xp = book.scrollDissectMasteryXp ?? 30;
      const m = params.addSpellMasteryXp(book.scrollSpellId, xp);
      const spellName = SPELL_BY_ID.get(book.scrollSpellId)?.name ?? 'Spell';
      return {
        ok: true,
        book,
        energySpent: 5,
        message: `Dissected ${book.title}: +${xp} Mastery XP for ${spellName} (now Lv.${m.masteryLevel}).`,
      };
    }

    const castRes = params.executeScrollCast?.(book.scrollSpellId);
    if (castRes !== undefined && !castRes.ok) {
      return { ok: false, book, message: castRes.message };
    }
    this.scrollQuantities.set(book.id, qty - 1);
    return {
      ok: true,
      book,
      message: castRes?.message ?? `Invoked ${book.title} instantaneously!`,
    };
  }

  exportSaveState(): GrimoireSaveState {
    const guildRanks: Record<string, number> = {};
    for (const [gid, rank] of this.guildRanks.entries()) {
      guildRanks[gid] = rank;
    }
    const scrollQuantities: Record<string, number> = {};
    for (const [bid, qty] of this.scrollQuantities.entries()) {
      if (qty > 0) scrollQuantities[bid] = qty;
    }
    return {
      guildRanks,
      ownedBookIds: Array.from(this.ownedBookIds),
      borrowedBookIds: Array.from(this.borrowedBookIds),
      discoveredDungeonBookIds: Array.from(this.discoveredDungeonBookIds),
      scrollQuantities,
      studiedChapterKeys: Array.from(this.studiedChapterKeys),
    };
  }

  restoreSaveState(saved?: GrimoireSaveState): void {
    for (const gid of GUILD_MEMBERSHIP_IDS) {
      this.guildRanks.set(gid, 0);
    }
    this.ownedBookIds.clear();
    this.borrowedBookIds.clear();
    this.discoveredDungeonBookIds.clear();
    this.scrollQuantities.clear();
    this.studiedChapterKeys.clear();
    if (saved === undefined) return;

    for (const [rawGid, rank] of Object.entries(saved.guildRanks)) {
      const gid = rawGid as GuildMembershipId;
      if (GUILD_MEMBERSHIP_IDS.includes(gid)) {
        this.guildRanks.set(gid, Math.max(0, Math.min(6, Math.round(rank))));
      }
    }
    for (const id of saved.ownedBookIds) {
      if (BOOK_BY_ID.has(id as GrimoireId)) this.ownedBookIds.add(id as GrimoireId);
    }
    for (const id of saved.borrowedBookIds) {
      if (BOOK_BY_ID.has(id as GrimoireId)) this.borrowedBookIds.add(id as GrimoireId);
    }
    for (const id of saved.discoveredDungeonBookIds) {
      if (BOOK_BY_ID.has(id as GrimoireId)) this.discoveredDungeonBookIds.add(id as GrimoireId);
    }
    for (const [id, qty] of Object.entries(saved.scrollQuantities)) {
      if (BOOK_BY_ID.has(id as GrimoireId) && qty > 0) {
        this.scrollQuantities.set(id as GrimoireId, qty);
      }
    }
    for (const k of saved.studiedChapterKeys) {
      this.studiedChapterKeys.add(k);
    }
  }
}
