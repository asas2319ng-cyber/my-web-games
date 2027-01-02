import { useId } from 'react';
import {
  Briefcase,
  Calendar,
  Clock,
  Home,
  MapPin,
  Route,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { formatMinuteOfDay } from '@/core';
import { getRaceDefinition } from '@/data/definitions/races';
import {
  OCCUPATION_DEFINITIONS,
  getScheduleSlotsForNpc,
} from '@/data/definitions/occupations';
import { evaluateScheduleSlot, isNpcChildOrInfant } from '@/simulation';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';

const LOD_TIER_BADGES: Record<0 | 1 | 2 | 3, { readonly label: string; readonly style: string }> = {
  0: { label: 'Tier 0 · Sight Ring', style: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200' },
  1: { label: 'Tier 1 · Preload Ring', style: 'border-sky-400/50 bg-sky-950/60 text-sky-200' },
  2: { label: 'Tier 2 · Regional', style: 'border-amber-400/50 bg-amber-950/60 text-amber-200' },
  3: { label: 'Tier 3 · Distant', style: 'border-slate-500/50 bg-slate-900/70 text-slate-300' },
};

const SOCIAL_TIER_LABELS: Record<number, string> = {
  1: 'Tier 1 · Fringe / Outcast',
  2: 'Tier 2 · Commoner',
  3: 'Tier 3 · Artisan / Guild',
  4: 'Tier 4 · Merchant / Clerk',
  5: 'Tier 5 · Knight / Magus',
  6: 'Tier 6 · Noble Lord',
  7: 'Tier 7 · Sovereign Crown',
};

function NeedMeter(props: {
  readonly label: string;
  readonly value: number;
  readonly fillColor: string;
}) {
  const id = useId();
  const rounded = Math.round(props.value);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <label htmlFor={id} className="font-medium text-amber-100/80">
          {props.label}
        </label>
        <span className="font-mono text-amber-200">{rounded}%</span>
      </div>
      <progress
        id={id}
        className="npc-need-bar"
        max={100}
        value={rounded}
        style={{ '--need-bar-fill': props.fillColor } as React.CSSProperties}
      />
    </div>
  );
}

export function NpcProfilePanel() {
  const clock = useSimulationStore((s) => s.clock);
  const world = useWorldStore((s) => s.world);
  const selectedNpcId = useWorldStore((s) => s.selectedNpcId);
  const nearbyNpcs = useWorldStore((s) => s.nearbyNpcs);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const selectNpc = useWorldStore((s) => s.selectNpc);
  const getNpcDetail = useWorldStore((s) => s.getNpcDetail);

  // Depend on populationRevision so live needs/activity/tile update cleanly
  void populationRevision;
  const npc = selectedNpcId !== null ? getNpcDetail(selectedNpcId) : nearbyNpcs[0];

  if (npc === undefined) {
    return (
      <div className="rounded-xl border border-amber-900/40 bg-[#151120]/85 p-4 text-xs text-amber-200/75">
        Walk near a settlement or click an NPC on the canvas to inspect their identity, schedule,
        and needs.
      </div>
    );
  }

  const raceDef = getRaceDefinition(npc.raceId);
  const occDef = OCCUPATION_DEFINITIONS[npc.occupationId];
  const homeSettlement = world.settlementById.get(npc.homeSettlementId);
  const currentSettlement = world.settlementById.get(npc.currentSettlementId);
  const homeLocation = homeSettlement?.locations.find((l) => l.id === npc.homeLocationId);
  const workplaceLocation = homeSettlement?.locations.find((l) => l.id === npc.workplaceLocationId);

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

  return (
    <div className="flex flex-col gap-3" data-testid="npc-profile-panel">
      {/* Identity Header Card */}
      <div className="rounded-xl border border-amber-600/40 bg-[#141020] p-3.5">
        <div className="flex items-start gap-3">
          {/* Pixel-style Appearance Swatch Portrait */}
          <div
            aria-hidden="true"
            className="relative flex h-12 w-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-500/40 bg-[#1f1930]"
          >
            <span
              className="h-3.5 w-5 rounded-t-sm"
              style={{ backgroundColor: npc.appearance.hairColor }}
            />
            <span
              className="h-3 w-4"
              style={{ backgroundColor: npc.appearance.skinTone }}
            />
            <span
              className="h-4 w-7 rounded-b-sm"
              style={{
                backgroundColor: npc.appearance.outfitPrimary,
                borderTop: `2px solid ${npc.appearance.outfitAccent}`,
              }}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3
                className="truncate text-sm font-bold text-amber-100"
                data-testid="npc-profile-name"
              >
                {npc.fullName}
              </h3>
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${tierMeta.style}`}
                data-testid="npc-profile-lod"
              >
                {tierMeta.label}
              </span>
            </div>

            <p className="mt-0.5 text-xs font-semibold text-amber-300" data-testid="npc-profile-role">
              {npc.settlementRoleTitle}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-200/75" data-testid="npc-profile-race">
              {raceDef.displayName} · {npc.ageYears}y ({npc.lifeStage}) ·{' '}
              {SOCIAL_TIER_LABELS[npc.socialTier] ?? `Tier ${npc.socialTier}`}
            </p>
          </div>
        </div>

        {/* Appearance Code + Birthday */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/40 pt-2 text-[11px] text-amber-200/75">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3 text-amber-400" aria-hidden="true" />
            Birthday: Day {npc.birthday.day} {npc.birthday.season}
          </span>
          <span className="font-mono text-[10px] text-violet-300" title="Deterministic Appearance Code">
            {npc.appearance.code}
          </span>
        </div>
      </div>

      {/* Occupation, Workplace & Equipment */}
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

      {/* Needs (<progress> gauges) */}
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
          <NeedMeter label="Energy" value={npc.needs.energy} fillColor="#34d399" />
          <NeedMeter label="Satiety" value={npc.needs.hunger} fillColor="#fbbf24" />
          <NeedMeter label="Social" value={npc.needs.social} fillColor="#38bdf8" />
          <NeedMeter label="Mood" value={npc.needs.mood} fillColor="#c084fc" />
        </div>
      </div>

      {/* Daily Routine Schedule (06:00-02:00) */}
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

      {/* Nearby Materialized NPCs Quick Switcher (Keyboard & iPad accessible) */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-amber-900/40 bg-[#141020] p-3">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
          <Users className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          Nearby Residents ({nearbyNpcs.length})
        </h3>
        <ul role="list" className="flex max-h-48 flex-col gap-1 overflow-y-auto pr-1">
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
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                      : 'border-amber-900/40 bg-[#181326] text-amber-200/80 hover:border-amber-600/50 hover:bg-[#221a34]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <UserRound className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate font-medium">{candidate.fullName}</span>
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
