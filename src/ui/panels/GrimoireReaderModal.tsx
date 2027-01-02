import { KeyboardEvent, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flame,
  GraduationCap,
  Hammer,
  Lock,
  Scroll,
  ShieldAlert,
  Sparkles,
  Swords,
  Unlock,
  Wand2,
  Zap,
} from 'lucide-react';
import { GrimoireId } from '@/core';
import {
  BOOK_KINDS,
  BookKind,
  DISCIPLE_RANK_LABELS,
  GUILD_RANK_TITLES,
  MAGIC_WEAPON_DEFINITIONS,
  MANA_CONSUMABLES,
  RUNE_DEFINITIONS,
  SPELL_BRANCH_IDS,
  SPELL_BRANCH_METADATA,
  SPELL_BY_ID,
  SPELL_SUB_ELEMENTS,
  SpellBranchId,
  SpellSubElement,
  SpellTier,
  WEAPON_RARITY_METADATA,
} from '@/simulation';
import { useWorldStore } from '@/app/store/useWorldStore';

type SanctuaryTabId = 'grimoires' | 'spells' | 'weapons' | 'masters';

const SANCTUARY_TABS: readonly {
  readonly id: SanctuaryTabId;
  readonly label: string;
}[] = [
  { id: 'grimoires', label: 'Grimoire Reader' },
  { id: 'spells', label: 'Spellbook (112)' },
  { id: 'weapons', label: 'Weapons & Runes' },
  { id: 'masters', label: 'Masters & Guilds' },
];

function ElementalSigilSvg({
  element,
  color,
  size = 64,
}: {
  readonly element: SpellSubElement;
  readonly color: string;
  readonly size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${element} arcane sigil emblem`}
      className="shrink-0"
    >
      <title>{`${element} arcane sigil`}</title>
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeDasharray="4 3"
        opacity="0.75"
      />
      <circle cx="32" cy="32" r="20" fill="none" stroke={color} strokeWidth="1.5" opacity="0.9" />
      <polygon
        points="32,7 39,25 57,32 39,39 32,57 25,39 7,32 25,25"
        fill={color}
        fillOpacity="0.22"
        stroke={color}
        strokeWidth="1.5"
      />
      <circle cx="32" cy="32" r="6" fill={color} opacity="0.9" />
    </svg>
  );
}

export function GrimoireReaderModalContent() {
  const [activeTab, setActiveTab] = useState<SanctuaryTabId>('grimoires');
  const [bookFilterKind, setBookFilterKind] = useState<'All' | BookKind>('All');
  const [selectedBookId, setSelectedBookId] = useState<GrimoireId | null>(null);
  const [bookPageIndex, setBookPageIndex] = useState<number>(0); // 0 = Cover, 1..N = Chapters

  const [spellBranchFilter, setSpellBranchFilter] = useState<'All' | SpellBranchId>('All');
  const [spellTierFilter, setSpellTierFilter] = useState<0 | SpellTier>(0);
  const [learnedOnlyFilter, setLearnedOnlyFilter] = useState<boolean>(false);

  const [selectedWeaponId, setSelectedWeaponId] = useState<string | null>(null);
  const [selectedEnchantElement, setSelectedEnchantElement] = useState<SpellSubElement>('Fire');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const magicRevision = useWorldStore((s) => s.magicRevision);
  const economyRevision = useWorldStore((s) => s.economyRevision);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const playerGold = useWorldStore((s) => s.playerGold);
  const worldDungeons = useWorldStore((s) => s.world.dungeonZones);

  const getMagicVitals = useWorldStore((s) => s.getMagicVitals);
  const getMagicBuffs = useWorldStore((s) => s.getMagicBuffs);
  const getAllCatalogSpells = useWorldStore((s) => s.getAllCatalogSpells);
  const getLearnedSpellIds = useWorldStore((s) => s.getLearnedSpellIds);
  const getHotbarSpellIds = useWorldStore((s) => s.getHotbarSpellIds);
  const selectedSpellId = useWorldStore((s) => s.selectedSpellId);
  const getSpellMastery = useWorldStore((s) => s.getSpellMastery);
  const getEffectiveSpellMetrics = useWorldStore((s) => s.getEffectiveSpellMetrics);
  const getBranchProficiencies = useWorldStore((s) => s.getBranchProficiencies);
  const getAvailableManaCrystalCount = useWorldStore((s) => s.getAvailableManaCrystalCount);
  const selectActiveSpell = useWorldStore((s) => s.selectActiveSpell);
  const equipSpellToHotbar = useWorldStore((s) => s.equipSpellToHotbar);
  const castSpellNow = useWorldStore((s) => s.castSpellNow);
  const consumeMagicSatchelItem = useWorldStore((s) => s.consumeMagicSatchelItem);
  const getPlayerSatchel = useWorldStore((s) => s.getPlayerSatchel);

  const getOwnedWeapons = useWorldStore((s) => s.getOwnedWeapons);
  const getEquippedWeaponStats = useWorldStore((s) => s.getEquippedWeaponStats);
  const getWeaponStatsById = useWorldStore((s) => s.getWeaponStatsById);
  const getOwnedRunes = useWorldStore((s) => s.getOwnedRunes);
  const equipMagicWeapon = useWorldStore((s) => s.equipMagicWeapon);
  const buyMagicWeapon = useWorldStore((s) => s.buyMagicWeapon);
  const buyRuneCrystal = useWorldStore((s) => s.buyRuneCrystal);
  const socketRuneIntoWeapon = useWorldStore((s) => s.socketRuneIntoWeapon);
  const unsocketRuneFromWeapon = useWorldStore((s) => s.unsocketRuneFromWeapon);
  const enhanceMagicWeapon = useWorldStore((s) => s.enhanceMagicWeapon);
  const enchantMagicWeaponElement = useWorldStore((s) => s.enchantMagicWeaponElement);
  const executeEquippedWeaponArt = useWorldStore((s) => s.executeEquippedWeaponArt);

  const getAllBookAccessEvaluations = useWorldStore((s) => s.getAllBookAccessEvaluations);
  const getAllGuildMemberships = useWorldStore((s) => s.getAllGuildMemberships);
  const hasStudiedBookChapter = useWorldStore((s) => s.hasStudiedBookChapter);
  const joinRealmGuild = useWorldStore((s) => s.joinRealmGuild);
  const promoteRealmGuildRank = useWorldStore((s) => s.promoteRealmGuildRank);
  const purchaseGrimoireBook = useWorldStore((s) => s.purchaseGrimoireBook);
  const borrowGuildGrimoire = useWorldStore((s) => s.borrowGuildGrimoire);
  const studyGrimoireChapter = useWorldStore((s) => s.studyGrimoireChapter);
  const invokeSpellScrollBook = useWorldStore((s) => s.invokeSpellScrollBook);

  const getAllGrandMasters = useWorldStore((s) => s.getAllGrandMasters);
  const getApprenticeshipForMaster = useWorldStore((s) => s.getApprenticeshipForMaster);
  const getBestApprenticeDiscountRatio = useWorldStore((s) => s.getBestApprenticeDiscountRatio);
  const evaluateMasterEligibility = useWorldStore((s) => s.evaluateMasterEligibility);
  const attemptMasterTrial = useWorldStore((s) => s.attemptMasterTrial);
  const requestMasterApprenticeship = useWorldStore((s) => s.requestMasterApprenticeship);
  const trainWithGrandMaster = useWorldStore((s) => s.trainWithGrandMaster);
  const completeMasterTask = useWorldStore((s) => s.completeMasterTask);

  void economyRevision;
  void populationRevision;

  const vitals = getMagicVitals();
  const buffs = getMagicBuffs();
  const allSpells = getAllCatalogSpells();
  const learnedIds = useMemo(() => {
    void magicRevision;
    return new Set(getLearnedSpellIds());
  }, [getLearnedSpellIds, magicRevision]);
  const hotbarIds = getHotbarSpellIds();
  const proficiencies = getBranchProficiencies();
  const crystalCount = getAvailableManaCrystalCount();
  const satchel = getPlayerSatchel();

  const bookEvaluations = getAllBookAccessEvaluations();
  const filteredBooks = useMemo(
    () =>
      bookEvaluations.filter((e) =>
        bookFilterKind === 'All' ? true : e.book.bookKind === bookFilterKind
      ),
    [bookEvaluations, bookFilterKind]
  );

  const activeBookEval =
    bookEvaluations.find((b) => b.book.id === selectedBookId) ??
    filteredBooks.find((b) => b.canRead) ??
    filteredBooks[0] ??
    null;

  const ownedWeapons = getOwnedWeapons();
  const equippedWeaponStats = getEquippedWeaponStats();
  const inspectedWeaponStats =
    (selectedWeaponId !== null ? getWeaponStatsById(selectedWeaponId) : null) ??
    equippedWeaponStats ??
    (ownedWeapons[0] !== undefined ? getWeaponStatsById(ownedWeapons[0].instanceId) : null);
  const ownedRunes = getOwnedRunes();

  const guilds = getAllGuildMemberships();
  const masters = getAllGrandMasters();
  const bestDiscountPct = Math.round(getBestApprenticeDiscountRatio() * 100);

  const filteredSpells = useMemo(
    () =>
      allSpells.filter((spell) => {
        if (spellBranchFilter !== 'All' && spell.branch !== spellBranchFilter) return false;
        if (spellTierFilter !== 0 && spell.tier !== spellTierFilter) return false;
        if (learnedOnlyFilter && !learnedIds.has(spell.id)) return false;
        return true;
      }),
    [allSpells, spellBranchFilter, spellTierFilter, learnedOnlyFilter, learnedIds]
  );

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(SANCTUARY_TABS[(idx + 1) % SANCTUARY_TABS.length]!.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(SANCTUARY_TABS[(idx - 1 + SANCTUARY_TABS.length) % SANCTUARY_TABS.length]!.id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(SANCTUARY_TABS[0]!.id);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveTab(SANCTUARY_TABS[SANCTUARY_TABS.length - 1]!.id);
    }
  };

  const openBookAtCover = (bookId: GrimoireId) => {
    setSelectedBookId(bookId);
    setBookPageIndex(0);
    setActiveTab('grimoires');
  };

  const totalPagesForActiveBook =
    activeBookEval !== null ? 1 + activeBookEval.book.chapters.length : 1;
  const clampedPageIdx = Math.min(bookPageIndex, Math.max(0, totalPagesForActiveBook - 1));
  const currentChapter =
    activeBookEval !== null && clampedPageIdx > 0
      ? (activeBookEval.book.chapters[clampedPageIdx - 1] ?? null)
      : null;

  return (
    <div className="flex flex-col gap-3.5" data-testid="grimoire-sanctuary-panel">
      {/* TOP VITALS & RESOURCES STRIP */}
      <section
        aria-label="Arcane vitals and resources"
        className="grid grid-cols-2 gap-2 rounded-xl border border-violet-500/35 bg-[#120e21] p-3 sm:grid-cols-5"
      >
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-sky-300/80 uppercase">
            Mana (MP)
          </div>
          <div className="font-mono text-sm font-bold text-sky-200" data-testid="magic-vitals-mana">
            {Math.floor(vitals.mana)} / {vitals.maxMana}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-amber-300/80 uppercase">
            Energy (Study)
          </div>
          <div className="font-mono text-sm font-bold text-amber-200" data-testid="magic-vitals-energy">
            {Math.floor(vitals.energy)} / {vitals.maxEnergy}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-emerald-300/80 uppercase">
            Known Spells
          </div>
          <div className="font-mono text-sm font-bold text-emerald-200" data-testid="magic-learned-count">
            {learnedIds.size} / {allSpells.length}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-violet-300/80 uppercase">
            Mana Crystals
          </div>
          <div className="font-mono text-sm font-bold text-violet-200">
            {crystalCount} · INT {vitals.intelligence}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-yellow-300/80 uppercase">
            Gold · Discount
          </div>
          <div className="font-mono text-sm font-bold text-yellow-200">
            {playerGold.toLocaleString()}g{bestDiscountPct > 0 ? ` (-${bestDiscountPct}%)` : ''}
          </div>
        </div>
      </section>

      {/* FEEDBACK LIVE REGION */}
      {feedbackMsg !== null && (
        <div
          role="status"
          aria-live="polite"
          data-testid="magic-feedback-banner"
          className="rounded-xl border border-cyan-400/45 bg-cyan-950/45 px-3.5 py-2 text-xs font-medium text-cyan-100"
        >
          {feedbackMsg}
        </div>
      )}

      {/* SINGLE-ROW ACCESSIBLE TAB BAR */}
      <div
        role="tablist"
        aria-label="Magic Sanctuary sections"
        className="flex flex-wrap items-center gap-1.5 border-b border-amber-700/40 pb-2"
      >
        {SANCTUARY_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`magic-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`magic-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              data-testid={`magic-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                isSelected
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100 shadow-sm'
                  : 'border-amber-800/40 bg-[#151025] text-amber-200/75 hover:bg-amber-900/30'
              }`}
            >
              {tab.id === 'grimoires' && <BookOpen className="h-4 w-4 text-amber-300" aria-hidden="true" />}
              {tab.id === 'spells' && <Sparkles className="h-4 w-4 text-violet-300" aria-hidden="true" />}
              {tab.id === 'weapons' && <Swords className="h-4 w-4 text-cyan-300" aria-hidden="true" />}
              {tab.id === 'masters' && <GraduationCap className="h-4 w-4 text-emerald-300" aria-hidden="true" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================
          TAB 1: READABLE GRIMOIRE READER & ARCANE LIBRARY
      =================================================================== */}
      {activeTab === 'grimoires' && (
        <div
          id="magic-panel-grimoires"
          role="tabpanel"
          aria-labelledby="magic-tab-grimoires"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* LEFT SHELF: 28 BOOKS ACROSS ALL 3 TYPES & 4 ACCESS GATES */}
          <div className="flex flex-col gap-2.5 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', ...BOOK_KINDS] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setBookFilterKind(kind)}
                  className={`min-h-11 min-w-11 cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    bookFilterKind === kind
                      ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                      : 'border-amber-800/40 bg-[#140f22] text-amber-200/75 hover:bg-amber-900/30'
                  }`}
                >
                  {kind === 'All' ? `All (${bookEvaluations.length})` : kind}
                </button>
              ))}
            </div>

            <ul className="flex max-h-[54dvh] flex-col gap-2 overflow-y-auto pr-1">
              {filteredBooks.map((ev) => {
                const isSelected = activeBookEval?.book.id === ev.book.id;
                const branchMeta = SPELL_BRANCH_METADATA[ev.book.branch];
                return (
                  <li key={ev.book.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBookId(ev.book.id);
                        setBookPageIndex(0);
                      }}
                      data-testid={`grimoire-item-${ev.book.key}`}
                      className={`flex min-h-11 w-full cursor-pointer flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? 'border-amber-400 bg-[#231938]'
                          : 'border-amber-900/45 bg-[#141022] hover:border-amber-600/60'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-amber-100">
                          {ev.book.title}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            ev.canRead
                              ? 'bg-emerald-950/80 text-emerald-300'
                              : 'bg-rose-950/75 text-rose-200'
                          }`}
                        >
                          {ev.canRead ? (
                            <>
                              <Unlock className="h-3 w-3" aria-hidden="true" />
                              {ev.book.bookKind === 'SpellScroll'
                                ? `x${ev.scrollQuantity}`
                                : 'Open'}
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Locked
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span
                          className="rounded px-1.5 py-0.5 font-semibold"
                          style={{
                            backgroundColor: `${branchMeta.accentHex}24`,
                            color: branchMeta.accentHex,
                          }}
                        >
                          {ev.book.bookKind} · {branchMeta.shortLabel}
                        </span>
                        <span className="text-amber-200/75">{ev.book.accessGate.summaryLabel}</span>
                        {ev.book.isForbiddenVolume && (
                          <span className="rounded bg-rose-900/65 px-1.5 py-0.5 font-semibold text-rose-200">
                            Forbidden
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* RIGHT PARCHMENT BOOK READER SPREAD */}
          <div className="lg:col-span-7">
            {activeBookEval === null ? (
              <p className="text-xs text-amber-200/70">Select a volume to inspect.</p>
            ) : (
              <article
                aria-label={`Grimoire Reader: ${activeBookEval.book.title}`}
                data-testid="grimoire-book-spread"
                className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-amber-500/50 bg-gradient-to-b from-[#241b35] via-[#1c152b] to-[#151022] p-4 shadow-xl sm:p-5"
              >
                {/* Book Header & Page Flipper */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 pb-3">
                  <div>
                    <div className="text-[10px] font-bold tracking-widest text-amber-300/80 uppercase">
                      {activeBookEval.book.bookKind} · Page {clampedPageIdx + 1} of{' '}
                      {totalPagesForActiveBook}
                    </div>
                    <h2
                      className="text-base font-bold text-amber-100"
                      data-testid="grimoire-reader-title"
                    >
                      {activeBookEval.book.title}
                    </h2>
                    <p className="text-xs text-amber-200/75">
                      by {activeBookEval.book.author} · {activeBookEval.book.subtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={clampedPageIdx <= 0}
                      onClick={() => setBookPageIndex((p) => Math.max(0, p - 1))}
                      aria-label="Previous grimoire page"
                      data-testid="grimoire-prev-page"
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/45 bg-[#140f21] text-amber-100 transition hover:bg-amber-900/40 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!activeBookEval.canRead || clampedPageIdx >= totalPagesForActiveBook - 1}
                      onClick={() =>
                        setBookPageIndex((p) => Math.min(totalPagesForActiveBook - 1, p + 1))
                      }
                      aria-label="Next grimoire page"
                      data-testid="grimoire-next-page"
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/45 bg-[#140f21] text-amber-100 transition hover:bg-amber-900/40 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* PAGE 0: ILLUMINATED COVER & ACCESS GATE */}
                {clampedPageIdx === 0 && (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-amber-500/30 bg-[#140f22]/90 p-4 sm:flex-row">
                      <ElementalSigilSvg
                        element={activeBookEval.book.sigilElement}
                        color={activeBookEval.book.coverAccentHex}
                        size={74}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                          Chronicle Synopsis
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-amber-50/90">
                          {activeBookEval.book.loreSynopsis}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded bg-amber-950/80 px-2 py-0.5 text-amber-200">
                            Branch: {SPELL_BRANCH_METADATA[activeBookEval.book.branch].displayName}
                          </span>
                          <span className="rounded bg-violet-950/80 px-2 py-0.5 text-violet-200">
                            Your Proficiency: Lv.{proficiencies[activeBookEval.book.branch]}
                          </span>
                          <span className="rounded bg-slate-900 px-2 py-0.5 text-slate-200">
                            Chapters: {activeBookEval.book.chapters.length}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* ACCESS GATE STATUS OR READING ACTIONS */}
                    {!activeBookEval.canRead ? (
                      <div
                        className="flex flex-col gap-2.5 rounded-xl border border-rose-400/45 bg-rose-950/35 p-3.5"
                        data-testid="grimoire-locked-notice"
                      >
                        <div className="flex items-start gap-2 text-xs text-rose-100">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                          <span>{activeBookEval.lockReason}</span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {activeBookEval.book.accessGate.kind === 'shop_purchase' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = purchaseGrimoireBook(activeBookEval.book.id);
                                setFeedbackMsg(res.message);
                              }}
                              data-testid="grimoire-buy-btn"
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
                            >
                              <BookOpen className="h-4 w-4" aria-hidden="true" />
                              <span>
                                Purchase ({activeBookEval.effectivePriceGold}g)
                              </span>
                            </button>
                          )}

                          {activeBookEval.book.accessGate.kind === 'guild_membership' &&
                            activeBookEval.canAcquire && (
                              <>
                                {activeBookEval.book.accessGate.allowLibraryBorrow && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = borrowGuildGrimoire(activeBookEval.book.id);
                                      setFeedbackMsg(res.message);
                                    }}
                                    data-testid="grimoire-borrow-btn"
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-600/25 px-4 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35"
                                  >
                                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                                    <span>Borrow from Guild Library (Free)</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = purchaseGrimoireBook(activeBookEval.book.id);
                                    setFeedbackMsg(res.message);
                                  }}
                                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
                                >
                                  <span>Buy Personal Copy ({activeBookEval.effectivePriceGold}g)</span>
                                </button>
                              </>
                            )}

                          {(activeBookEval.book.accessGate.kind === 'guild_membership' &&
                            !activeBookEval.canAcquire) ||
                          activeBookEval.book.accessGate.kind === 'master_apprenticeship' ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab('masters')}
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-900/65"
                            >
                              <GraduationCap className="h-4 w-4" aria-hidden="true" />
                              <span>Go to Masters &amp; Guilds</span>
                            </button>
                          ) : null}

                          {activeBookEval.book.accessGate.kind === 'dungeon_drop' && (
                            <div className="text-[11px] text-amber-200/80">
                              Known matching world dungeons:{' '}
                              {worldDungeons
                                .filter(
                                  (d) =>
                                    d.rank === 'S' ||
                                    d.rank === 'A' ||
                                    d.rank === activeBookEval.book.accessGate.dungeonRank
                                )
                                .slice(0, 3)
                                .map((d) => `${d.name} (Rank ${d.rank})`)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBookPageIndex(1)}
                          data-testid="grimoire-open-chapter-1-btn"
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
                        >
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                          <span>Turn to Chapter I &amp; Study</span>
                        </button>

                        {activeBookEval.book.bookKind === 'SpellScroll' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = invokeSpellScrollBook(activeBookEval.book.id, 'cast');
                                setFeedbackMsg(res.message);
                              }}
                              data-testid="scroll-cast-btn"
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-cyan-600/25 px-3.5 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-600/35"
                            >
                              <Zap className="h-4 w-4" aria-hidden="true" />
                              <span>Invoke Scroll (0 Mana)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = invokeSpellScrollBook(activeBookEval.book.id, 'dissect');
                                setFeedbackMsg(res.message);
                              }}
                              data-testid="scroll-dissect-btn"
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-violet-400/60 bg-violet-600/25 px-3.5 py-2 text-xs font-bold text-violet-100 hover:bg-violet-600/35"
                            >
                              <Scroll className="h-4 w-4" aria-hidden="true" />
                              <span>
                                Dissect (+{activeBookEval.book.scrollDissectMasteryXp ?? 30} Mastery XP)
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* CHAPTER PAGES (1..N) */}
                {currentChapter !== null && (
                  <div className="flex flex-col gap-3.5" data-testid="grimoire-chapter-page">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-amber-200">{currentChapter.title}</h3>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded border border-violet-400/45 bg-violet-950/60 px-2 py-0.5 text-violet-200">
                          Requires {activeBookEval.book.branch} Prof. Lv.
                          {currentChapter.requiredBranchProficiency}
                        </span>
                        <span className="rounded border border-amber-400/45 bg-amber-950/60 px-2 py-0.5 text-amber-200">
                          Study Cost: {currentChapter.studyEnergyCost} Energy ·{' '}
                          {currentChapter.studyMinutes}m
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-500/30 bg-[#f6ecd6]/10 p-4 sm:grid-cols-4">
                      <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-amber-400/25 bg-[#120d1f] p-3 text-center">
                        <ElementalSigilSvg
                          element={activeBookEval.book.sigilElement}
                          color={activeBookEval.book.coverAccentHex}
                          size={60}
                        />
                        <span className="text-[10px] italic text-amber-200/80">
                          {currentChapter.arcaneDiagramCaption}
                        </span>
                      </div>
                      <blockquote className="text-sm leading-relaxed text-amber-50/95 sm:col-span-3">
                        &ldquo;{currentChapter.loreText}&rdquo;
                      </blockquote>
                    </div>

                    {/* Inscribed Spells in this Chapter */}
                    <div className="flex flex-col gap-2">
                      <h4 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                        Spells Inscribed on This Page
                      </h4>
                      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {currentChapter.spellIds.map((sid) => {
                          const spell = SPELL_BY_ID.get(sid);
                          if (spell === undefined) return null;
                          const isKnown = learnedIds.has(sid);
                          return (
                            <li
                              key={sid}
                              className="rounded-xl border border-amber-700/40 bg-[#140f22] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-amber-100">
                                  {spell.name}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    isKnown
                                      ? 'bg-emerald-950 text-emerald-300'
                                      : 'bg-amber-950 text-amber-200'
                                  }`}
                                >
                                  {isKnown ? 'Learned' : `Tier ${spell.tier}`}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-amber-200/75">
                                {spell.description}
                              </p>
                              <div className="mt-1.5 font-mono text-[10px] text-sky-200/90">
                                Mana {spell.manaCost} · Cast {spell.castTimeSec}s · CD{' '}
                                {spell.cooldownSec}s · INT {spell.requiredInt}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-amber-200/75">
                        {hasStudiedBookChapter(
                          activeBookEval.book.id,
                          currentChapter.chapterNumber
                        )
                          ? 'Chapter previously studied — re-study grants +18 Spell Mastery XP.'
                          : 'Study this chapter carefully to inscribe these spells into memory.'}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          const res = studyGrimoireChapter(
                            activeBookEval.book.id,
                            currentChapter.chapterNumber
                          );
                          setFeedbackMsg(res.message);
                        }}
                        data-testid="study-and-learn-spell-btn"
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/70 bg-emerald-600/30 px-4 py-2 text-xs font-bold text-emerald-100 shadow-md transition hover:bg-emerald-600/45 active:scale-95"
                      >
                        <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                        <span>
                          Study &amp; Learn Spell (-{currentChapter.studyEnergyCost} Energy)
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 2: 112-SPELL CODEX, HOTBAR & REAL-TIME CASTING
      =================================================================== */}
      {activeTab === 'spells' && (
        <div
          id="magic-panel-spells"
          role="tabpanel"
          aria-labelledby="magic-tab-spells"
          className="flex flex-col gap-3"
        >
          {/* Quick Consumables + Hotbar Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-[#120e21] p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-sky-200">Quick-Cast Hotbar:</span>
              {hotbarIds.map((sid) => {
                const spell = SPELL_BY_ID.get(sid);
                if (spell === undefined) return null;
                const isSel = selectedSpellId === sid;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => selectActiveSpell(sid)}
                    className={`min-h-11 cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      isSel
                        ? 'border-cyan-300 bg-cyan-600/30 text-cyan-100'
                        : 'border-slate-600/50 bg-[#1a1530] text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {spell.name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {MANA_CONSUMABLES.slice(0, 3).map((item) => {
                const qty = satchel
                  .filter((s) => s.itemKey === item.itemKey)
                  .reduce((sum, s) => sum + s.quantity, 0);
                return (
                  <button
                    key={item.itemKey}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => {
                      const res = consumeMagicSatchelItem(item.itemKey);
                      setFeedbackMsg(res.message);
                    }}
                    className="min-h-11 cursor-pointer rounded-lg border border-sky-400/45 bg-sky-950/50 px-2.5 py-1 text-[11px] font-semibold text-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {item.displayName} ({qty})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Spell Buffs */}
          {(buffs.shieldHp > 0 ||
            buffs.lightRadiusTiles > 0 ||
            buffs.invisibilityRemainingSec > 0 ||
            buffs.dimensionalVaultRemainingSec > 0 ||
            buffs.weaponInfusionElement !== null) && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-violet-400/35 bg-violet-950/35 px-3 py-2 text-[11px] text-violet-100">
              {buffs.shieldHp > 0 && <span>Shield: {buffs.shieldHp} HP</span>}
              {buffs.lightRadiusTiles > 0 && <span>Radiant Light: {buffs.lightRadiusTiles}t</span>}
              {buffs.invisibilityRemainingSec > 0 && (
                <span>Shadow Veil: {Math.ceil(buffs.invisibilityRemainingSec)}s</span>
              )}
              {buffs.dimensionalVaultRemainingSec > 0 && (
                <span>Dimensional Vault: {Math.ceil(buffs.dimensionalVaultRemainingSec)}s</span>
              )}
              {buffs.weaponInfusionElement !== null && (
                <span>
                  Weapon Coating: +{buffs.weaponInfusionBonusDamage} {buffs.weaponInfusionElement}
                </span>
              )}
            </div>
          )}

          {/* Branch & Tier Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpellBranchFilter('All')}
              className={`min-h-11 cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                spellBranchFilter === 'All'
                  ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                  : 'border-amber-900/50 bg-[#140f22] text-amber-200/75'
              }`}
            >
              All 7 Branches ({allSpells.length})
            </button>
            {SPELL_BRANCH_IDS.map((branch) => {
              const meta = SPELL_BRANCH_METADATA[branch];
              const isAct = spellBranchFilter === branch;
              return (
                <button
                  key={branch}
                  type="button"
                  onClick={() => setSpellBranchFilter(branch)}
                  className={`min-h-11 cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                    isAct
                      ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                      : 'border-amber-900/45 bg-[#140f22] text-amber-200/80'
                  }`}
                >
                  {meta.shortLabel} (Lv.{proficiencies[branch]})
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={learnedOnlyFilter}
              onClick={() => setLearnedOnlyFilter((v) => !v)}
              className={`min-h-11 cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                learnedOnlyFilter
                  ? 'border-emerald-400 bg-emerald-600/25 text-emerald-100'
                  : 'border-slate-600/50 bg-[#140f22] text-slate-300'
              }`}
            >
              {learnedOnlyFilter ? 'Showing Learned Only' : 'Show Learned Only'}
            </button>
            <select
              aria-label="Filter spells by Tier"
              value={spellTierFilter}
              onChange={(e) => setSpellTierFilter(Number(e.target.value) as 0 | SpellTier)}
              className="min-h-11 rounded-lg border border-amber-700/50 bg-[#140f22] px-2.5 py-1 text-xs text-amber-100"
            >
              <option value={0}>All Tiers (1–7)</option>
              <option value={1}>Tier 1 · Novice</option>
              <option value={2}>Tier 2 · Apprentice</option>
              <option value={3}>Tier 3 · Adept</option>
              <option value={4}>Tier 4 · Expert</option>
              <option value={5}>Tier 5 · Master</option>
              <option value={6}>Tier 6 · Archmage</option>
              <option value={7}>Tier 7 · Grand / Forbidden</option>
            </select>
          </div>

          {/* Spell Grid */}
          <ul
            className="grid max-h-[46dvh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2"
            data-testid="spellbook-grid"
          >
            {filteredSpells.map((spell) => {
              const isKnown = learnedIds.has(spell.id);
              const mastery = getSpellMastery(spell.id);
              const metrics = getEffectiveSpellMetrics(spell.id);
              const meta = SPELL_BRANCH_METADATA[spell.branch];
              return (
                <li
                  key={spell.id}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
                    isKnown
                      ? 'border-violet-400/50 bg-[#1b1430]'
                      : 'border-amber-900/35 bg-[#120e1f]/85 opacity-90'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-amber-100">{spell.name}</span>
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span
                          className="rounded px-1.5 py-0.5 font-semibold"
                          style={{
                            backgroundColor: `${meta.accentHex}24`,
                            color: meta.accentHex,
                          }}
                        >
                          T{spell.tier} · {spell.subElement}
                        </span>
                        {spell.isForbiddenInLawfulCities && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-950 px-1.5 py-0.5 font-bold text-rose-200">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            City-Forbidden
                          </span>
                        )}
                        {spell.isLostAncientMagic && (
                          <span className="rounded bg-fuchsia-950 px-1.5 py-0.5 font-bold text-fuchsia-200">
                            Lost Ancient
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-amber-200/80">{spell.description}</p>
                    <div className="mt-1.5 font-mono text-[10px] text-sky-200/90">
                      MP {metrics?.effectiveManaCost ?? spell.manaCost}
                      {metrics !== null && metrics.manaReductionPct > 0
                        ? ` (-${metrics.manaReductionPct}%)`
                        : ''}{' '}
                      · Cast {metrics?.effectiveCastTimeSec ?? spell.castTimeSec}s · CD{' '}
                      {metrics?.effectiveCooldownSec ?? spell.cooldownSec}s · Range{' '}
                      {spell.rangeTiles}t · {spell.targetingType}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-semibold text-emerald-300/90">
                      {isKnown
                        ? `Mastery Lv.${mastery.masteryLevel}/10 (${mastery.usesCount} casts)`
                        : 'Unlearned — study via Grimoire, Tome, or Master'}
                    </span>

                    {isKnown && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => equipSpellToHotbar(spell.id)}
                          className="min-h-11 cursor-pointer rounded-lg border border-amber-500/45 bg-[#151024] px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/35"
                        >
                          Hotbar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const out = castSpellNow(spell.id, true);
                            setFeedbackMsg(out.message);
                          }}
                          data-testid={`cast-spell-${spell.key}`}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/65 bg-cyan-600/25 px-3 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-600/40"
                        >
                          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cast</span>
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* ===================================================================
          TAB 3: MAGIC WEAPONS (10 TYPES × 6 RARITIES), RUNES & ENCHANTING
      =================================================================== */}
      {activeTab === 'weapons' && (
        <div
          id="magic-panel-weapons"
          role="tabpanel"
          aria-labelledby="magic-tab-weapons"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* Left: Owned Armory & Weapon Selection */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            <h2 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Your Magic Armory ({ownedWeapons.length} weapons)
            </h2>
            <ul className="flex flex-col gap-2">
              {ownedWeapons.map((w) => {
                const st = getWeaponStatsById(w.instanceId);
                if (st === null) return null;
                const isEq = equippedWeaponStats?.instanceId === w.instanceId;
                const isSel = inspectedWeaponStats?.instanceId === w.instanceId;
                const rarityMeta = WEAPON_RARITY_METADATA[st.rarity];
                return (
                  <li key={w.instanceId}>
                    <div
                      className={`flex flex-col gap-1.5 rounded-xl border p-3 ${
                        isSel
                          ? 'border-cyan-400 bg-[#1e1834]'
                          : 'border-amber-800/45 bg-[#141022]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedWeaponId(w.instanceId)}
                          className="min-h-11 flex-1 cursor-pointer text-left text-xs font-bold text-amber-100"
                        >
                          {st.displayName}
                          <div className="mt-0.5 text-[10px] font-normal text-amber-200/75">
                            {st.weaponType} ·{' '}
                            <span style={{ color: rarityMeta.colorHex }}>
                              {rarityMeta.displayName}
                            </span>{' '}
                            · Sockets {st.socketedRunes.length}/{st.maxRuneSockets}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWeaponId(w.instanceId);
                            const res = equipMagicWeapon(w.instanceId);
                            setFeedbackMsg(res.message);
                          }}
                          className={`min-h-11 cursor-pointer rounded-lg border px-3 py-1 text-[11px] font-bold ${
                            isEq
                              ? 'border-emerald-400 bg-emerald-600/25 text-emerald-100'
                              : 'border-amber-500/45 bg-[#19132b] text-amber-100 hover:bg-amber-900/35'
                          }`}
                        >
                          {isEq ? 'Equipped' : 'Equip'}
                        </button>
                      </div>
                      <div className="font-mono text-[10px] text-cyan-200">
                        ATK {st.totalAttack} · MAG {st.totalMagicPower} · Elem +{st.totalElementalDamage} · Crit {st.totalCritChancePct}% · Dur {st.durability}/{st.maxDurability}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Arcane Armory Forge Shop */}
            <h3 className="mt-1 text-xs font-bold tracking-wider text-amber-300 uppercase">
              Enchanter Armory Catalog (10 Weapon Types · 6 Rarities)
            </h3>
            <ul className="flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-1">
              {MAGIC_WEAPON_DEFINITIONS.map((def) => {
                const rarityMeta = WEAPON_RARITY_METADATA[def.rarity];
                const isRelic = def.originSource === 'dungeon_vault';
                return (
                  <li
                    key={def.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-900/40 bg-[#120e1e] px-2.5 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-amber-100">{def.name}</div>
                      <div className="text-[10px] text-amber-200/75">
                        {def.weaponType} ·{' '}
                        <span style={{ color: rarityMeta.colorHex }}>{rarityMeta.displayName}</span>{' '}
                        · {def.maxRuneSockets} Sockets
                      </div>
                    </div>
                    {isRelic ? (
                      <span className="shrink-0 rounded bg-rose-950 px-2 py-1 text-[10px] font-bold text-rose-200">
                        Dungeon Relic
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const res = buyMagicWeapon(def.key);
                          setFeedbackMsg(res.message);
                        }}
                        className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-amber-500/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35"
                      >
                        Buy {def.priceGold}g
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right: Active Weapon Stats, Weapon Art, Rune Sockets & Enchanting */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            {inspectedWeaponStats !== null && (
              <section
                aria-label="Weapon forge inspector"
                data-testid="weapon-forge-inspector"
                className="flex flex-col gap-3 rounded-2xl border border-cyan-500/45 bg-[#171228] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-amber-100" data-testid="inspected-weapon-name">
                      {inspectedWeaponStats.displayName}
                    </h2>
                    <p className="text-xs text-amber-200/75">
                      {inspectedWeaponStats.weaponType} ·{' '}
                      <span
                        style={{
                          color: WEAPON_RARITY_METADATA[inspectedWeaponStats.rarity].colorHex,
                        }}
                      >
                        {WEAPON_RARITY_METADATA[inspectedWeaponStats.rarity].displayName}
                      </span>{' '}
                      · Element: {inspectedWeaponStats.activeElement}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const res = executeEquippedWeaponArt();
                      setFeedbackMsg(res.message);
                    }}
                    data-testid="execute-weapon-art-btn"
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500/25 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
                  >
                    <Flame className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>Weapon Art: {inspectedWeaponStats.definition.weaponArt.name}</span>
                  </button>
                </div>

                {/* Live Stats Readout */}
                <div
                  className="grid grid-cols-2 gap-2 rounded-xl border border-amber-700/35 bg-[#110d1e] p-3 font-mono text-xs sm:grid-cols-4"
                  data-testid="weapon-effective-stats"
                >
                  <div>
                    <span className="block text-[10px] text-amber-200/70">ATTACK</span>
                    <strong className="text-amber-100">{inspectedWeaponStats.totalAttack}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-sky-200/70">MAGIC PWR</span>
                    <strong className="text-sky-200">{inspectedWeaponStats.totalMagicPower}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-violet-200/70">ELEM BONUS</span>
                    <strong className="text-violet-200">
                      +{inspectedWeaponStats.totalElementalDamage}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-emerald-200/70">CRIT CHANCE</span>
                    <strong className="text-emerald-200">
                      {inspectedWeaponStats.totalCritChancePct}%
                    </strong>
                  </div>
                </div>

                {/* Status Procs */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-amber-200/80">Status Bonuses:</span>
                  {inspectedWeaponStats.activeStatuses.length === 0 ? (
                    <span className="text-slate-400">None yet — socket an Elemental Rune!</span>
                  ) : (
                    inspectedWeaponStats.activeStatuses.map((s) => (
                      <span
                        key={s.status}
                        className="rounded-md border border-violet-400/45 bg-violet-950/70 px-2 py-0.5 font-semibold text-violet-100"
                      >
                        {s.status} ({s.chancePct}%)
                      </span>
                    ))
                  )}
                </div>

                {/* RUNE SOCKETS */}
                <div className="flex flex-col gap-2 rounded-xl border border-violet-500/35 bg-[#120e21] p-3">
                  <h3 className="text-xs font-bold text-violet-200">
                    Rune Sockets ({inspectedWeaponStats.socketedRunes.length}/
                    {inspectedWeaponStats.maxRuneSockets})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {inspectedWeaponStats.socketedRunes.map((rune, idx) => (
                      <div
                        key={`${rune.id}-${idx}`}
                        className="flex items-center gap-2 rounded-lg border border-cyan-400/50 bg-cyan-950/50 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-bold text-cyan-100">{rune.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const res = unsocketRuneFromWeapon(inspectedWeaponStats.instanceId, idx);
                            setFeedbackMsg(res.message);
                          }}
                          className="min-h-11 min-w-11 cursor-pointer rounded-md border border-rose-400/50 bg-rose-950/60 px-2 text-[10px] font-bold text-rose-100"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    {inspectedWeaponStats.openSocketCount > 0 && (
                      <span className="inline-flex items-center rounded-lg border border-dashed border-amber-500/40 px-3 py-2 text-[11px] text-amber-200/70">
                        {inspectedWeaponStats.openSocketCount} Empty Socket(s) Ready
                      </span>
                    )}
                  </div>

                  {/* Owned Rune Pouch */}
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {ownedRunes.length === 0 ? (
                      <span className="text-[11px] text-slate-400">
                        No loose runes in pouch — buy runes below.
                      </span>
                    ) : (
                      ownedRunes.map((rune, idx) => (
                        <button
                          key={`${rune.id}-pouch-${idx}`}
                          type="button"
                          disabled={inspectedWeaponStats.openSocketCount <= 0}
                          onClick={() => {
                            const res = socketRuneIntoWeapon(
                              inspectedWeaponStats.instanceId,
                              rune.id
                            );
                            setFeedbackMsg(res.message);
                          }}
                          data-testid={`socket-rune-${rune.id}`}
                          className="min-h-11 cursor-pointer rounded-lg border border-violet-400/55 bg-violet-900/35 px-2.5 py-1 text-[11px] font-bold text-violet-100 hover:bg-violet-800/50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          + Socket {rune.name}
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {/* ENHANCE & ELEMENTAL ENCHANT CONTROLS */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/35 bg-[#120e21] p-3">
                  <button
                    type="button"
                    onClick={() => {
                      const res = enhanceMagicWeapon(inspectedWeaponStats.instanceId, 'enchanter');
                      setFeedbackMsg(res.message);
                    }}
                    data-testid="enhance-weapon-enchanter-btn"
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/65 bg-amber-600/25 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-600/40"
                  >
                    <Hammer className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>
                      Enhance +1 via Enchanter ({crystalCount} crystals)
                    </span>
                  </button>

                  <select
                    aria-label="Choose elemental enchantment"
                    value={selectedEnchantElement}
                    onChange={(e) => setSelectedEnchantElement(e.target.value as SpellSubElement)}
                    className="min-h-11 rounded-xl border border-cyan-500/50 bg-[#18132a] px-2.5 py-2 text-xs text-cyan-100"
                  >
                    {SPELL_SUB_ELEMENTS.map((el) => (
                      <option key={el} value={el}>
                        {el}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      const res = enchantMagicWeaponElement(
                        inspectedWeaponStats.instanceId,
                        selectedEnchantElement
                      );
                      setFeedbackMsg(res.message);
                    }}
                    className="min-h-11 cursor-pointer rounded-xl border border-cyan-400/60 bg-cyan-600/25 px-3 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-600/40"
                  >
                    Enchant Element
                  </button>
                </div>

                {/* Buy Additional Runes */}
                <div className="flex flex-wrap gap-1.5">
                  {RUNE_DEFINITIONS.slice(0, 6).map((rune) => (
                    <button
                      key={rune.id}
                      type="button"
                      onClick={() => {
                        const res = buyRuneCrystal(rune.id);
                        setFeedbackMsg(res.message);
                      }}
                      className="min-h-11 cursor-pointer rounded-lg border border-slate-600/55 bg-[#120e1e] px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:border-violet-400/60"
                    >
                      Buy {rune.name} ({rune.priceGold}g)
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 4: GRAND MASTERS (11) & REALM GUILDS
      =================================================================== */}
      {activeTab === 'masters' && (
        <div
          id="magic-panel-masters"
          role="tabpanel"
          aria-labelledby="magic-tab-masters"
          className="flex flex-col gap-4"
        >
          {/* REALM GUILDS & LIBRARY MEMBERSHIP ACCESS */}
          <section aria-label="Realm guilds and library access" className="flex flex-col gap-2">
            <h2 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Realm Guilds &amp; Library Charters (Unlocks Restricted Grimoires)
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {guilds.map((g) => (
                <div
                  key={g.membershipId}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-violet-500/40 bg-[#141022] p-3"
                >
                  <div>
                    <div className="text-xs font-bold text-amber-100">{g.displayName}</div>
                    <div className="mt-0.5 text-[11px] text-violet-200">
                      Rank {g.rank}: {GUILD_RANK_TITLES[g.rank] ?? 'Member'}
                    </div>
                  </div>
                  {!g.isMember ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = joinRealmGuild(g.membershipId);
                        setFeedbackMsg(res.message);
                      }}
                      data-testid={`join-${g.membershipId}`}
                      className="min-h-11 cursor-pointer rounded-xl border border-emerald-400/60 bg-emerald-600/25 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-600/40"
                    >
                      Join Guild ({g.joinFeeGold}g)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={g.rank >= 6}
                      onClick={() => {
                        const res = promoteRealmGuildRank(g.membershipId);
                        setFeedbackMsg(res.message);
                      }}
                      data-testid={`promote-${g.membershipId}`}
                      className="min-h-11 cursor-pointer rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-amber-500/35 disabled:opacity-45"
                    >
                      {g.rank >= 6 ? 'Max Rank Reached' : `Promote to Rank ${g.rank + 1}`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 11 LIVING GRAND MASTERS ACROSS THE WORLD */}
          <section aria-label="Grand Masters apprenticeship roster" className="flex flex-col gap-2">
            <h2 className="text-xs font-bold tracking-wider text-emerald-300 uppercase">
              World Grand Masters ({masters.length} Living Masters — 7 Arcane Branches · Martial · Craft)
            </h2>
            <ul className="grid max-h-[42dvh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
              {masters.map((m) => {
                const app = getApprenticeshipForMaster(m.masterId);
                const elig = evaluateMasterEligibility(m.masterId);
                return (
                  <li
                    key={m.masterId}
                    data-testid={`master-card-${m.masterId}`}
                    className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 ${
                      app !== undefined
                        ? 'border-emerald-400/65 bg-[#162126]'
                        : 'border-amber-800/45 bg-[#141022]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-amber-100">{m.title}</span>
                        {app !== undefined ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <Award className="h-3 w-3" aria-hidden="true" />
                            {DISCIPLE_RANK_LABELS[app.discipleRank] ?? 'Disciple'}
                          </span>
                        ) : (
                          <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
                            Trust {elig.currentTrust}/{m.requiredTrust} · Respect {elig.currentRespect}/
                            {m.requiredRespect}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 text-[11px] text-cyan-200/90">
                        {m.disciplineName} · {m.dwellingLabel} ({m.regionName})
                      </div>
                      <p className="mt-1 text-[11px] text-amber-200/75">{elig.reason}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {app === undefined ? (
                        <>
                          {!elig.viaTrial && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = attemptMasterTrial(m.masterId);
                                setFeedbackMsg(res.message);
                              }}
                              data-testid={`trial-${m.masterId}`}
                              className="min-h-11 cursor-pointer rounded-xl border border-cyan-400/55 bg-cyan-950/60 px-3 py-1.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-900/60"
                            >
                              Take Initiation Trial ({m.trialGoldFee}g)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = requestMasterApprenticeship(m.masterId);
                              setFeedbackMsg(res.message);
                            }}
                            data-testid={`petition-${m.masterId}`}
                            className="min-h-11 cursor-pointer rounded-xl border border-emerald-400/65 bg-emerald-600/25 px-3 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-600/40"
                          >
                            Request Apprenticeship
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const res = trainWithGrandMaster(m.masterId);
                              setFeedbackMsg(res.message);
                            }}
                            className="min-h-11 cursor-pointer rounded-xl border border-amber-400/60 bg-amber-500/25 px-3 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35"
                          >
                            Private Lesson (-{Math.round(m.baseTrainingDiscountRatio * 100)}%+ off)
                          </button>

                          {m.privateBookIds.map((bid) => (
                            <button
                              key={bid}
                              type="button"
                              onClick={() => openBookAtCover(bid)}
                              data-testid={`open-private-grimoire-${m.masterId}`}
                              className="min-h-11 cursor-pointer rounded-xl border border-violet-400/60 bg-violet-600/25 px-3 py-1.5 text-[11px] font-bold text-violet-100 hover:bg-violet-600/40"
                            >
                              Read Master&apos;s Grimoire
                            </button>
                          ))}

                          {m.successionTasks
                            .filter((t) => !app.completedTaskIds.includes(t.id))
                            .slice(0, 1)
                            .map((task) => (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => {
                                  const res = completeMasterTask(m.masterId, task.id);
                                  setFeedbackMsg(res.message);
                                }}
                                className="min-h-11 cursor-pointer rounded-xl border border-emerald-400/55 bg-emerald-950/60 px-3 py-1.5 text-[11px] font-semibold text-emerald-100"
                              >
                                Optional Task: {task.title}
                              </button>
                            ))}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

export default GrimoireReaderModalContent;
