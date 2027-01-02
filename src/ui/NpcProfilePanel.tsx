import { KeyboardEvent, useId, useState } from 'react';
import {
  Brain,
  Briefcase,
  Calendar,
  Clock,
  Gift,
  Heart,
  Home,
  MapPin,
  MessageSquare,
  Route,
  Sparkles,
  Target,
  Trees,
  UserRound,
  Users,
} from 'lucide-react';
import { formatMinuteOfDay } from '@/core';
import { getRaceDefinition } from '@/data/definitions/races';
import {
  OCCUPATION_DEFINITIONS,
  getScheduleSlotsForNpc,
} from '@/data/definitions/occupations';
import {
  EMOTION_KEYS,
  GUILD_TYPES,
  PERSONALITY_DIMENSIONS,
} from '@/data/schemas/npcPhase3Schema';
import {
  evaluateScheduleSlot,
  isNpcChildOrInfant,
  resolveNpcVoiceProfile,
} from '@/simulation';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';
import { FamilyTreePanel } from '@/ui/profiles/FamilyTreePanel';

type ProfileTab = 'overview' | 'personality' | 'memories' | 'relationships' | 'family';

const PROFILE_TAB_ORDER: readonly ProfileTab[] = [
  'overview',
  'personality',
  'memories',
  'relationships',
  'family',
];

const LOD_TIER_BADGES: Record<0 | 1 | 2 | 3, { readonly label: string; readonly style: string }> = {
  0: { label: 'Tier 0 · Sight', style: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200' },
  1: { label: 'Tier 1 · Preload', style: 'border-sky-400/50 bg-sky-950/60 text-sky-200' },
  2: { label: 'Tier 2 · Regional', style: 'border-amber-400/50 bg-amber-950/60 text-amber-200' },
  3: { label: 'Tier 3 · Distant', style: 'border-slate-500/50 bg-slate-900/70 text-slate-300' },
};

const SOCIAL_TIER_LABELS: Record<number, string> = {
  1: 'Tier 1 · Fringe',
  2: 'Tier 2 · Commoner',
  3: 'Tier 3 · Artisan',
  4: 'Tier 4 · Merchant',
  5: 'Tier 5 · Knight / Magus',
  6: 'Tier 6 · Noble Lord',
  7: 'Tier 7 · Sovereign Crown',
};

const EMOTION_COLORS: Record<(typeof EMOTION_KEYS)[number], string> = {
  joy: '#facc15',
  contentment: '#34d399',
  stress: '#fb923c',
  anger: '#f87171',
  sadness: '#60a5fa',
  fear: '#c084fc',
};

function GaugeBar(props: {
  readonly label: string;
  readonly value: number;
  readonly fillColor: string;
  readonly min?: number;
  readonly max?: number;
  readonly suffix?: string;
}) {
  const id = useId();
  const max = props.max ?? 100;
  const min = props.min ?? 0;
  const normalized = Math.max(0, Math.min(max - min, Math.round(props.value - min)));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <label htmlFor={id} className="font-medium capitalize text-amber-100/85">
          {props.label}
        </label>
        <span className="font-mono text-amber-200">
          {Math.round(props.value)}
          {props.suffix ?? ''}
        </span>
      </div>
      <progress
        id={id}
        className="npc-need-bar"
        max={max - min}
        value={normalized}
        style={{ '--need-bar-fill': props.fillColor } as React.CSSProperties}
      />
    </div>
  );
}

export function NpcProfilePanel() {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const tabIdPrefix = useId();

  const clock = useSimulationStore((s) => s.clock);
  const world = useWorldStore((s) => s.world);
  const selectedNpcId = useWorldStore((s) => s.selectedNpcId);
  const nearbyNpcs = useWorldStore((s) => s.nearbyNpcs);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const familyRevision = useWorldStore((s) => s.familyRevision);
  const selectNpc = useWorldStore((s) => s.selectNpc);
  const openDialogueWithNpc = useWorldStore((s) => s.openDialogueWithNpc);
  const getNpcDetail = useWorldStore((s) => s.getNpcDetail);
  const getNpcPlayerRelationship = useWorldStore((s) => s.getNpcPlayerRelationship);
  const getNpcSocialCircle = useWorldStore((s) => s.getNpcSocialCircle);
  const getCurrentReputationSummary = useWorldStore((s) => s.getCurrentReputationSummary);
  const getFamilyTreeSnapshot = useWorldStore((s) => s.getFamilyTreeSnapshot);

  void populationRevision;
  void familyRevision;
  const npc = selectedNpcId !== null ? getNpcDetail(selectedNpcId) : nearbyNpcs[0];

  if (npc === undefined) {
    return (
      <div className="rounded-xl border border-amber-900/40 bg-[#151120]/85 p-4 text-xs text-amber-200/75">
        Walk near a settlement or tap an NPC on the map to inspect their personality, memories,
        relationships, family tree, and talk to them.
      </div>
    );
  }

  const raceDef = getRaceDefinition(npc.raceId);
  const occDef = OCCUPATION_DEFINITIONS[npc.occupationId];
  const homeSettlement = world.settlementById.get(npc.homeSettlementId);
  const currentSettlement = world.settlementById.get(npc.currentSettlementId);
  const homeLocation = homeSettlement?.locations.find((l) => l.id === npc.homeLocationId);
  const workplaceLocation = homeSettlement?.locations.find((l) => l.id === npc.workplaceLocationId);

  const playerRel = getNpcPlayerRelationship(npc.id);
  const socialCircle = getNpcSocialCircle(npc.id);
  const repSummary = getCurrentReputationSummary();
  const familySnapshot = getFamilyTreeSnapshot(npc.id);
  const voice = resolveNpcVoiceProfile({
    npcId: npc.id,
    raceId: npc.raceId,
    occupationId: npc.occupationId,
    socialTier: npc.socialTier,
    lifeStage: npc.lifeStage,
    personality: npc.personality,
    relationship: playerRel,
    settlementRep: repSummary.settlementScore,
    playerSocialTier: repSummary.playerSocialTier,
  });

  const activeSlot = evaluateScheduleSlot(npc, clock.minuteOfDay);
  const scheduleSlots = getScheduleSlotsForNpc(
    npc.occupationId,
    npc.shift,
    isNpcChildOrInfant(npc)
  );
  const tierMeta = LOD_TIER_BADGES[npc.lodTier];
  const routeDestName =
    npc.travelRoute !== null
      ? world.settlementById.get(npc.travelRoute.destinationSettlementId)?.name ?? 'Next Town'
      : null;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: ProfileTab) => {
    const idx = PROFILE_TAB_ORDER.indexOf(current);
    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % PROFILE_TAB_ORDER.length;
    else if (event.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + PROFILE_TAB_ORDER.length) % PROFILE_TAB_ORDER.length;
    } else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = PROFILE_TAB_ORDER.length - 1;

    if (nextIdx !== null) {
      event.preventDefault();
      const nextTab = PROFILE_TAB_ORDER[nextIdx]!;
      setActiveTab(nextTab);
      const targetEl = document.getElementById(`${tabIdPrefix}-tab-${nextTab}`);
      targetEl?.focus();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" data-testid="npc-profile-panel">
      {/* Left Column: Selected NPC Inspector & Profile Tabs */}
      <div className="flex flex-col gap-3 lg:col-span-8">
        {/* Identity Header Card + Test Talk & Family Tree CTAs */}
        <div className="rounded-xl border border-amber-600/45 bg-[#141020] p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                aria-hidden="true"
                className="relative flex h-14 w-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-500/40 bg-[#1f1930]"
              >
                <span
                  className="h-4 w-6 rounded-t-sm"
                  style={{ backgroundColor: npc.appearance.hairColor }}
                />
                <span
                  className="h-3.5 w-5"
                  style={{ backgroundColor: npc.appearance.skinTone }}
                />
                <span
                  className="h-4.5 w-8 rounded-b-sm"
                  style={{
                    backgroundColor: npc.appearance.outfitPrimary,
                    borderTop: `2px solid ${npc.appearance.outfitAccent}`,
                  }}
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2
                    className="text-base font-bold text-amber-100"
                    data-testid="npc-profile-name"
                  >
                    {npc.fullName}
                  </h2>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${tierMeta.style}`}
                    data-testid="npc-profile-lod"
                  >
                    {tierMeta.label}
                  </span>
                  <span className="rounded-md border border-violet-400/45 bg-violet-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                    {voice.registerLabel}
                  </span>
                </div>

                <p className="mt-0.5 text-xs font-semibold text-amber-300" data-testid="npc-profile-role">
                  {npc.settlementRoleTitle}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-200/75" data-testid="npc-profile-race">
                  {raceDef.displayName} · {npc.ageYears}y ({npc.lifeStage}) ·{' '}
                  {SOCIAL_TIER_LABELS[npc.socialTier] ?? `Tier ${npc.socialTier}`} · Mood:{' '}
                  <span className="capitalize text-emerald-300">{npc.emotions.dominant}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {familySnapshot !== null && (
                <button
                  type="button"
                  onClick={() => setActiveTab('family')}
                  data-testid="npc-open-family-tree-btn"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30 active:scale-[0.98]"
                >
                  <Trees className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>House {familySnapshot.dynasty.surname}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openDialogueWithNpc(npc.id)}
                data-testid="npc-test-talk-btn"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-600/30 px-4 py-2 text-xs font-bold text-emerald-100 transition hover:bg-emerald-600/45 active:scale-[0.98]"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Test Talk</span>
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/40 pt-2 text-[11px] text-amber-200/75">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 text-amber-400" aria-hidden="true" />
              Birthday: Day {npc.birthday.day} {npc.birthday.season}
            </span>
            <span className="inline-flex items-center gap-1 text-rose-300">
              <Heart className="h-3 w-3 fill-rose-400 text-rose-400" aria-hidden="true" />
              Heart Tier {playerRel.heartTier}/10
            </span>
            <span className="font-mono text-[10px] text-violet-300">{npc.appearance.code}</span>
          </div>
        </div>

        {/* Single-Row Accessible Tab Bar */}
        <div
          role="tablist"
          aria-label="NPC Profile Sections"
          className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1"
        >
          {(
            [
              { id: 'overview', label: 'Overview & AI' },
              { id: 'personality', label: 'Personality' },
              {
                id: 'memories',
                label: `Memories (${npc.memory.shortTerm.length + npc.memory.longTerm.length})`,
              },
              { id: 'relationships', label: 'Relationships' },
              {
                id: 'family',
                label:
                  familySnapshot !== null
                    ? `Family Tree (${familySnapshot.dynasty.generationCount}G)`
                    : 'Family Tree',
              },
            ] as const
          ).map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${tabIdPrefix}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, tab.id)}
                data-testid={`npc-tab-${tab.id}`}
                className={`relative inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  isSelected
                    ? 'border-amber-400/80 bg-amber-500/25 text-amber-50 shadow-sm after:absolute after:inset-x-2 after:bottom-0 after:border-b-2 after:border-amber-300'
                    : 'border-amber-900/40 bg-[#141020] text-amber-200/70 hover:bg-amber-500/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Overview, Utility AI Decision, Needs & Routine */}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-3">
            {/* Utility AI Decision Box */}
            <div className="rounded-xl border border-cyan-500/35 bg-[#121022] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold tracking-wider text-cyan-200 uppercase">
                  <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                  Utility AI Decision
                </span>
                <span className="rounded bg-cyan-950 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-200">
                  {npc.currentUtilityAction.replace('_', ' ')} ({npc.currentUtilityScore.toFixed(2)})
                </span>
              </div>
              <p className="mt-1 text-amber-100/85">{npc.currentUtilityReason}</p>
            </div>

            {/* Workplace, Home & Equipment */}
            <div className="flex flex-col gap-1.5 rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs">
              <div className="flex items-center gap-1.5 text-amber-100">
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                <span className="font-semibold">{occDef.displayName}</span>
                <span className="text-amber-200/40">·</span>
                <span className="truncate text-amber-200/80">
                  {workplaceLocation?.name ?? 'Local Station'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-amber-200/75">
                <Home className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
                <span className="truncate">
                  Home: {homeLocation?.name ?? 'Cottage'} ({homeSettlement?.name ?? 'Town'})
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-amber-200/75">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>
                  Now: {currentSettlement?.name ?? 'Road'} ({Math.round(npc.tilePosition.x)},{' '}
                  {Math.round(npc.tilePosition.y)})
                </span>
              </div>
              {npc.travelRoute !== null && routeDestName !== null && (
                <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-950/40 px-2.5 py-1.5 text-[11px] text-amber-200">
                  <Route className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    En route to <strong>{routeDestName}</strong> (
                    {Math.round(npc.travelRoute.progress01 * 100)}%)
                  </span>
                </div>
              )}
              <div className="mt-1 flex flex-wrap gap-1">
                {npc.equipment.map((item) => (
                  <span
                    key={item}
                    className="rounded-md border border-amber-800/50 bg-[#1c1629] px-2 py-0.5 text-[10px] text-amber-100/85"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Needs */}
            <div className="flex flex-col gap-2 rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  Needs & State
                </h3>
                <span className="rounded bg-emerald-950/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                  {npc.currentActivity.replace('_', ' ')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <GaugeBar label="Energy" value={npc.needs.energy} fillColor="#34d399" suffix="%" />
                <GaugeBar label="Satiety" value={npc.needs.hunger} fillColor="#fbbf24" suffix="%" />
                <GaugeBar label="Social" value={npc.needs.social} fillColor="#38bdf8" suffix="%" />
                <GaugeBar label="Mood" value={npc.needs.mood} fillColor="#c084fc" suffix="%" />
              </div>
            </div>

            {/* Daily Routine */}
            <div className="flex flex-col gap-1.5 rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Daily Routine ({npc.shift === 'night' ? 'Night Shift' : 'Day Shift'})
              </h3>
              <ul role="list" className="flex flex-col gap-1 text-[11px]">
                {scheduleSlots.map((slot) => {
                  const isActive =
                    slot.startMinute === activeSlot.startMinute &&
                    slot.endMinute === activeSlot.endMinute;
                  return (
                    <li
                      key={`${slot.startMinute}-${slot.endMinute}`}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${
                        isActive
                          ? 'border border-amber-400/50 bg-amber-500/15 font-semibold text-amber-100'
                          : 'text-amber-200/65'
                      }`}
                    >
                      <span className="shrink-0 font-mono text-[10px]">
                        {formatMinuteOfDay(slot.startMinute)}–{formatMinuteOfDay(slot.endMinute)}
                      </span>
                      <span className="truncate text-right">{slot.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {/* Tab 2: Personality (7D), Emotions, Personal Goals & Gift Tastes */}
        {activeTab === 'personality' && (
          <div className="flex flex-col gap-3" data-testid="npc-personality-pane">
            {/* 7-Dimension Personality + Trait Tags */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                  7-Dimension Personality
                </h3>
                <div className="flex flex-wrap gap-1">
                  {npc.personality.traitTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-100"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {PERSONALITY_DIMENSIONS.map((dim) => (
                  <GaugeBar
                    key={dim}
                    label={dim}
                    value={npc.personality[dim]}
                    fillColor="#f59e0b"
                  />
                ))}
              </div>
            </div>

            {/* 6-Emotion Mood State */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                  Emotional State
                </h3>
                <span className="rounded bg-violet-950 px-2 py-0.5 text-[10px] font-semibold capitalize text-violet-200">
                  Dominant: {npc.emotions.dominant}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                {EMOTION_KEYS.map((emo) => (
                  <GaugeBar
                    key={emo}
                    label={emo}
                    value={npc.emotions[emo]}
                    fillColor={EMOTION_COLORS[emo]}
                  />
                ))}
              </div>
            </div>

            {/* Personal Goals */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                <Target className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Personal Goals
              </h3>
              <ul role="list" className="flex flex-col gap-2 text-xs">
                {npc.goals.map((g) => (
                  <li key={g.id} className="rounded-lg border border-amber-900/35 bg-[#191428] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-amber-100">{g.title}</span>
                      <span className="font-mono text-[10px] text-emerald-300">
                        Priority {g.priority}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Gift Preferences */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs">
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                <Gift className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                Gift Preferences
              </h3>
              <div className="flex flex-col gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-emerald-300">Loved Gifts:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {npc.tastes.lovedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[11px] text-emerald-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-sky-300">Liked Gifts:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {npc.tastes.likedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-sky-500/35 bg-sky-950/45 px-2 py-0.5 text-[11px] text-sky-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-rose-300">Disliked Gifts:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {npc.tastes.dislikedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-rose-500/35 bg-rose-950/45 px-2 py-0.5 text-[11px] text-rose-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Two-Tier Memory Bank */}
        {activeTab === 'memories' && (
          <div className="flex flex-col gap-3" data-testid="npc-memories-pane">
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-bold tracking-wider text-sky-200 uppercase">
                  Short-Term Memories ({npc.memory.shortTerm.length} / 25 · Decays Overnight)
                </h3>
                <span className="font-mono text-[10px] text-amber-200/70">
                  Anti-repeat log: {npc.memory.recentDialogueIds.length} lines
                </span>
              </div>
              {npc.memory.shortTerm.length === 0 ? (
                <p className="text-xs text-amber-200/65">
                  No recent short-term events yet. Click &ldquo;Test Talk&rdquo; or give a gift to
                  create live memories!
                </p>
              ) : (
                <ul role="list" className="flex flex-col gap-2 text-xs">
                  {npc.memory.shortTerm.map((mem) => (
                    <li
                      key={mem.id}
                      className="rounded-lg border border-sky-900/50 bg-[#181428] p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-sky-300">
                        <span>
                          Y{mem.year} {mem.season} D{mem.day} · {mem.category}
                        </span>
                        <span className="font-mono">
                          Imp {mem.importance}/10 · Decay in {mem.decayDaysRemaining}d
                        </span>
                      </div>
                      <p className="mt-1 text-amber-100/90">{mem.summary}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-amber-600/40 bg-[#141020] p-3">
              <h3 className="mb-2 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                Long-Term Permanent Memories ({npc.memory.longTerm.length})
              </h3>
              <ul role="list" className="flex flex-col gap-2 text-xs">
                {npc.memory.longTerm.map((mem) => (
                  <li
                    key={mem.id}
                    className="rounded-lg border border-amber-700/40 bg-[#1b152a] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-amber-300">
                      <span>
                        Y{mem.year} {mem.season} D{mem.day} · {mem.category}
                      </span>
                      <span className="font-mono">Importance {mem.importance}/10</span>
                    </div>
                    <p className="mt-1 text-amber-100/95">{mem.summary}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Tab 4: Relationships (Player Bond + Village Social Circle + Reputation) */}
        {activeTab === 'relationships' && (
          <div className="flex flex-col gap-3" data-testid="npc-relationships-pane">
            {/* Player <-> NPC Bond */}
            <div className="rounded-xl border border-rose-500/35 bg-[#141020] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-rose-200 uppercase">
                  <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                  Your Bond with {npc.givenName}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-rose-950 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-200">
                    ♥ {playerRel.heartTier} / 10
                  </span>
                  {playerRel.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded border border-amber-500/40 bg-amber-950/50 px-1.5 py-0.5 text-[10px] text-amber-200"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                <GaugeBar label="Friendship" value={playerRel.friendship} min={-100} max={100} fillColor="#34d399" />
                <GaugeBar label="Trust" value={playerRel.trust} min={-100} max={100} fillColor="#38bdf8" />
                <GaugeBar label="Respect" value={playerRel.respect} min={-100} max={100} fillColor="#fbbf24" />
                <GaugeBar label="Romance" value={playerRel.romance} fillColor="#f472b6" />
                <GaugeBar label="Rivalry" value={playerRel.rivalry} fillColor="#f87171" />
              </div>
            </div>

            {/* Village Social Circle (NPC <-> NPC) */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3">
              <h3 className="mb-2 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                {npc.givenName}&apos;s Village Social Circle ({socialCircle.length})
              </h3>
              {socialCircle.length === 0 ? (
                <p className="text-xs text-amber-200/65">No recorded ties yet.</p>
              ) : (
                <ul role="list" className="flex flex-col gap-1.5 text-xs">
                  {socialCircle.map(({ npc: other, edge }) => (
                    <li key={other.id}>
                      <button
                        type="button"
                        onClick={() => selectNpc(other.id)}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-amber-900/40 bg-[#191428] px-3 py-2 text-left transition hover:border-amber-500/50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-amber-100">
                            {other.fullName}
                          </div>
                          <div className="text-[10px] text-amber-200/70">
                            {OCCUPATION_DEFINITIONS[other.occupationId].displayName} · ♥ {edge.heartTier}/10
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1">
                          {edge.tags.map((tag) => (
                            <span
                              key={tag}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                tag === 'Rival'
                                  ? 'bg-rose-950 text-rose-200'
                                  : tag === 'Family'
                                    ? 'bg-amber-950 text-amber-200'
                                    : 'bg-sky-950 text-sky-200'
                              }`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Village, Guild & Kingdom Reputation */}
            <div className="rounded-xl border border-amber-900/40 bg-[#141020] p-3 text-xs">
              <h3 className="mb-2 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                Player Reputation Standing
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="text-[10px] text-amber-200/65">Local Village</div>
                  <div className="font-bold text-emerald-300">
                    {repSummary.settlementLabel} ({repSummary.settlementScore})
                  </div>
                </div>
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="text-[10px] text-amber-200/65">Kingdom Standing</div>
                  <div className="font-bold text-amber-200">
                    {repSummary.kingdomLabel} ({repSummary.kingdomScore})
                  </div>
                </div>
                <div className="rounded-lg bg-[#1a152a] p-2">
                  <div className="text-[10px] text-amber-200/65">Social Class</div>
                  <div className="font-bold text-violet-200">
                    T{repSummary.playerSocialTier} · {repSummary.playerSocialTitle}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                {GUILD_TYPES.map((g) => (
                  <span
                    key={g}
                    className="rounded border border-amber-800/45 bg-[#1a152a] px-2 py-0.5 text-amber-200/85"
                  >
                    {g} Guild: {repSummary.guildScores[g]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Multi-Generation Family Tree, Inherited Traits, Education & Estates */}
        {activeTab === 'family' && (
          <div
            role="tabpanel"
            aria-labelledby={`${tabIdPrefix}-tab-family`}
            data-testid="npc-family-pane"
          >
            <FamilyTreePanel npcId={npc.id} />
          </div>
        )}
      </div>

      {/* Right Column: Nearby Residents Switcher (test any race/job immediately) */}
      <div className="flex flex-col gap-2 rounded-xl border border-amber-900/40 bg-[#141020] p-3 lg:col-span-4">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
          <Users className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          Nearby Residents ({nearbyNpcs.length})
        </h3>
        <ul role="list" className="flex max-h-[58vh] flex-col gap-1.5 overflow-y-auto pr-1">
          {nearbyNpcs.map((candidate) => {
            const selected = candidate.id === npc.id;
            const cOcc = OCCUPATION_DEFINITIONS[candidate.occupationId];
            return (
              <li key={candidate.id}>
                <button
                  type="button"
                  onClick={() => selectNpc(candidate.id)}
                  aria-pressed={selected}
                  className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    selected
                      ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                      : 'border-amber-900/40 bg-[#181326] text-amber-200/80 hover:border-amber-600/50 hover:bg-[#221a34]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <UserRound className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{candidate.fullName}</span>
                      <span className="block text-[10px] text-amber-200/60">
                        {getRaceDefinition(candidate.raceId).displayName} · {candidate.emotions.dominant}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-emerald-300">
                    {cOcc.displayName}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default NpcProfilePanel;
