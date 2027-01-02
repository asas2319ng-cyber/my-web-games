import { useState } from 'react';
import {
  BedDouble,
  Calendar,
  Clock,
  CloudSun,
  Compass,
  Map as MapIcon,
  Pause,
  Play,
  ScrollText,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Season } from '@/core';
import { OCCUPATION_IDS } from '@/data/definitions/occupations';
import { RACE_IDS } from '@/data/definitions/races';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';
import { LocalExplorerCanvas } from '@/ui/LocalExplorerCanvas';
import { NpcProfilePanel } from '@/ui/NpcProfilePanel';
import { WorldMapOverview } from '@/ui/WorldMapOverview';

const SEASON_BADGE_STYLE: Record<Season, string> = {
  Spring: 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200',
  Summer: 'border-amber-400/50 bg-amber-950/70 text-amber-200',
  Autumn: 'border-orange-400/50 bg-orange-950/70 text-orange-200',
  Winter: 'border-sky-400/50 bg-sky-950/70 text-sky-200',
};

type SidebarPane = 'npc_profile' | 'chronicle';

export function App() {
  const [sidebarPane, setSidebarPane] = useState<SidebarPane>('npc_profile');

  const clock = useSimulationStore((s) => s.clock);
  const weather = useSimulationStore((s) => s.weather);
  const overnightPassesRun = useSimulationStore((s) => s.overnightPassesRun);
  const chronicle = useSimulationStore((s) => s.chronicle);
  const togglePause = useSimulationStore((s) => s.togglePause);
  const sleepToNextMorning = useSimulationStore((s) => s.sleepToNextMorning);

  const activeView = useWorldStore((s) => s.activeView);
  const setActiveView = useWorldStore((s) => s.setActiveView);
  const settlementCount = useWorldStore((s) => s.world.settlements.length);
  const lodTelemetry = useWorldStore((s) => s.lodTelemetry);
  const statusBanner = useWorldStore((s) => s.statusBanner);

  const isRunning = clock.status === 'RUNNING';

  return (
    <div className="min-h-dvh bg-[radial-gradient(circle_at_top,#2a213d_0%,#14111d_65%)] px-4 py-5 text-[#f5ecd7] sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-700/40 bg-[#1e182b]/90 px-5 py-4 shadow-xl backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300"
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-wide text-amber-100 sm:text-xl">
                LIVING WORLD
              </h1>
              <p className="text-xs text-amber-200/75">
                A World That Lives Beyond You · Phase 2 ({lodTelemetry.totalPopulation.toLocaleString()}{' '}
                NPCs · {RACE_IDS.length} Races · {OCCUPATION_IDS.length} Jobs · {settlementCount}{' '}
                Towns)
              </p>
            </div>
          </div>

          <section
            aria-label="World calendar and clock"
            className="flex flex-wrap items-center gap-2.5"
          >
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold ${SEASON_BADGE_STYLE[clock.season]}`}
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>
                Day {clock.day}/{clock.daysPerSeason}
              </span>
              <span aria-hidden="true">·</span>
              <span>{clock.season}</span>
              <span aria-hidden="true">·</span>
              <span>Year {clock.year}</span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#141020] px-3.5 py-2 font-mono text-base font-bold text-amber-200">
              <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span data-testid="clock-time">{clock.formattedTime}</span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-sans text-[11px] font-medium text-amber-300">
                1x Pace
              </span>
            </div>
          </section>
        </header>

        {/* View Mode Switcher + Time/Sleep Controls (Strictly ZERO speed-up controls) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-800/40 bg-[#1e182b]/90 px-4 py-3 shadow-lg">
          <nav aria-label="Explorer views" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('local')}
              aria-pressed={activeView === 'local'}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                activeView === 'local'
                  ? 'border-amber-400/70 bg-amber-500/25 text-amber-100'
                  : 'border-amber-900/50 bg-[#141020] text-amber-200/75 hover:bg-amber-500/10'
              }`}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Local Explorer</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('world_map')}
              aria-pressed={activeView === 'world_map'}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                activeView === 'world_map'
                  ? 'border-cyan-400/70 bg-cyan-500/25 text-cyan-100'
                  : 'border-amber-900/50 bg-[#141020] text-amber-200/75 hover:bg-cyan-500/10'
              }`}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              <span>World Map ({settlementCount})</span>
            </button>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden items-center gap-2 text-xs text-amber-100/85 md:flex">
              <CloudSun className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>{weather}</span>
              <span className="text-amber-200/40">|</span>
              <span>Overnight Passes: {overnightPassesRun}</span>
            </div>

            <button
              type="button"
              onClick={togglePause}
              aria-pressed={!isRunning}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-500/30 active:scale-[0.98]"
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={sleepToNextMorning}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-400/50 bg-indigo-600/35 px-4 py-2 text-sm font-semibold text-indigo-100 transition hover:bg-indigo-600/50 active:scale-[0.98]"
            >
              <BedDouble className="h-4 w-4" aria-hidden="true" />
              <span>Sleep to Next Morning</span>
            </button>
          </div>
        </div>

        {statusBanner !== null && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-cyan-500/40 bg-cyan-950/50 px-4 py-2.5 text-xs font-medium text-cyan-100"
          >
            {statusBanner}
          </div>
        )}

        <main className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9">
            {activeView === 'local' ? <LocalExplorerCanvas /> : <WorldMapOverview />}
          </div>

          <aside
            aria-label="NPC Inspector and Hearth Chronicle"
            className="flex flex-col gap-3 rounded-2xl border border-amber-800/40 bg-[#1e182b]/90 p-4 shadow-lg lg:col-span-4 xl:col-span-3"
          >
            <div
              role="group"
              aria-label="Inspector panels"
              className="grid grid-cols-2 gap-1.5 border-b border-amber-800/40 pb-3"
            >
              <button
                type="button"
                onClick={() => setSidebarPane('npc_profile')}
                aria-pressed={sidebarPane === 'npc_profile'}
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                  sidebarPane === 'npc_profile'
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/40 bg-[#141020] text-amber-200/70 hover:bg-amber-500/10'
                }`}
              >
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>NPC Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setSidebarPane('chronicle')}
                aria-pressed={sidebarPane === 'chronicle'}
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                  sidebarPane === 'chronicle'
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/40 bg-[#141020] text-amber-200/70 hover:bg-amber-500/10'
                }`}
              >
                <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chronicle ({clock.totalDaysElapsed}d)</span>
              </button>
            </div>

            {sidebarPane === 'npc_profile' ? (
              <NpcProfilePanel />
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold tracking-wider text-amber-200 uppercase">
                    Hearth Chronicle
                  </h2>
                  <span className="text-xs text-amber-200/65">
                    Days: {clock.totalDaysElapsed}
                  </span>
                </div>
                <ul
                  role="list"
                  aria-live="polite"
                  className="flex max-h-96 flex-col gap-2.5 overflow-y-auto pr-1 text-xs leading-relaxed lg:max-h-[540px]"
                >
                  {chronicle.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-xl border border-amber-900/40 bg-[#151120]/85 px-3.5 py-2.5"
                    >
                      <div className="mb-0.5 font-mono text-[11px] text-amber-300/80">
                        {entry.timestamp}
                      </div>
                      <p className="text-amber-100/90">{entry.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </main>
      </div>
    </div>
  );
}

export default App;
