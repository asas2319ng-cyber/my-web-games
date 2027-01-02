import { Suspense, lazy, useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BedDouble,
  BookOpen,
  Bug,
  Calendar,
  Clock,
  CloudSun,
  Coins,
  Compass,
  Cpu,
  Database,
  Flame,
  Map as MapIcon,
  MessageSquare,
  Pause,
  PawPrint,
  Play,
  ScrollText,
  Shovel,
  Sparkles,
  Tag,
  Users,
  Volume2,
  Wand2,
  Wind,
  X,
} from 'lucide-react';
import { Season } from '@/core';
import { SPELL_BY_ID } from '@/simulation';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';
import { FloatingModal } from '@/ui/FloatingModal';
import { LocalExplorerCanvas, MovementVector } from '@/ui/LocalExplorerCanvas';

const LazyWorldMapOverview = lazy(() => import('@/ui/WorldMapOverview'));
const LazyChronicleFeedModal = lazy(() => import('@/ui/ChronicleFeedModal'));
const LazyNpcProfilePanel = lazy(() => import('@/ui/NpcProfilePanel'));
const LazyDialogueModal = lazy(() => import('@/ui/DialogueModal'));
const LazyEconomyPanel = lazy(() => import('@/ui/panels/EconomyPanel'));
const LazyAnimalsAndMountsPanel = lazy(() => import('@/ui/panels/AnimalsAndMountsPanel'));
const LazyGrimoireReaderModal = lazy(() => import('@/ui/panels/GrimoireReaderModal'));
const LazySaveLoadModal = lazy(() => import('@/ui/SaveLoadModal'));

const SEASON_STYLE: Record<Season, string> = {
  Spring: 'text-emerald-200 border-emerald-400/45',
  Summer: 'text-amber-200 border-amber-400/45',
  Autumn: 'text-orange-200 border-orange-400/45',
  Winter: 'text-sky-200 border-sky-400/45',
};

function ModalLoadingFallback() {
  return (
    <div className="flex min-h-40 items-center justify-center text-xs font-medium text-amber-200/75">
      Loading parchment...
    </div>
  );
}

export function App() {
  const touchMoveVectorRef = useRef<MovementVector>({ x: 0, y: 0 });

  const clock = useSimulationStore((s) => s.clock);
  const weather = useSimulationStore((s) => s.weather);
  const tomorrowWeather = useSimulationStore((s) => s.tomorrowWeather);
  const togglePause = useSimulationStore((s) => s.togglePause);
  const sleepToNextMorning = useSimulationStore((s) => s.sleepToNextMorning);

  const activeModal = useWorldStore((s) => s.activeModal);
  const openModal = useWorldStore((s) => s.openModal);
  const closeModal = useWorldStore((s) => s.closeModal);
  const showDebugOverlay = useWorldStore((s) => s.showDebugOverlay);
  const showNpcLabels = useWorldStore((s) => s.showNpcLabels);
  const toggleDebugOverlay = useWorldStore((s) => s.toggleDebugOverlay);
  const toggleNpcLabels = useWorldStore((s) => s.toggleNpcLabels);
  const streamingMetrics = useWorldStore((s) => s.streamingMetrics);
  const lodTelemetry = useWorldStore((s) => s.lodTelemetry);
  const unlockedWaystoneIds = useWorldStore((s) => s.unlockedWaystoneIds);
  const totalWaystones = useWorldStore((s) => s.world.waystones.length);
  const settlementCount = useWorldStore((s) => s.world.settlements.length);
  const playerGold = useWorldStore((s) => s.playerGold);
  const playerMana = useWorldStore((s) => s.playerMana);
  const playerMaxMana = useWorldStore((s) => s.playerMaxMana);
  const selectedSpellId = useWorldStore((s) => s.selectedSpellId);
  const castSpellNow = useWorldStore((s) => s.castSpellNow);
  const executeEquippedWeaponArt = useWorldStore((s) => s.executeEquippedWeaponArt);
  const isMounted = useWorldStore((s) => s.isMounted);
  const isMountSprinting = useWorldStore((s) => s.isMountSprinting);
  const mountStamina = useWorldStore((s) => s.mountStamina);
  const mountMaxStamina = useWorldStore((s) => s.mountMaxStamina);
  const pendingYieldsCount = useWorldStore((s) => s.pendingYieldsCount);
  const toggleMountActive = useWorldStore((s) => s.toggleMountActive);
  const whistleSummonMount = useWorldStore((s) => s.whistleSummonMount);
  const setMountSprinting = useWorldStore((s) => s.setMountSprinting);
  const deltaCount = useWorldStore((s) => s.deltaCount);
  const npcDeltaCount = useWorldStore((s) => s.npcDeltaCount);
  const statusBanner = useWorldStore((s) => s.statusBanner);
  const dismissStatusBanner = useWorldStore((s) => s.dismissStatusBanner);
  const movePlayer = useWorldStore((s) => s.movePlayer);
  const interactNearest = useWorldStore((s) => s.interactNearest);
  const tillCurrentTile = useWorldStore((s) => s.tillCurrentTile);
  const getNearestSettlement = useWorldStore((s) => s.getNearestSettlement);
  const getCurrentRegionName = useWorldStore((s) => s.getCurrentRegionName);
  const getInteractTargetLabel = useWorldStore((s) => s.getInteractTargetLabel);
  const dialogueSession = useWorldStore((s) => s.dialogueSession);

  const isRunning = clock.status === 'RUNNING';
  const regionName = getCurrentRegionName();
  const nearestPlace = getNearestSettlement();
  const interactLabel = getInteractTargetLabel();
  const selectedSpellName =
    selectedSpellId !== null ? (SPELL_BY_ID.get(selectedSpellId)?.name ?? 'Spell') : 'Spell';

  const startHoldWalk = (dx: number, dy: number) => {
    touchMoveVectorRef.current = { x: dx, y: dy };
    movePlayer(dx * 0.8, dy * 0.8);
  };

  const stopHoldWalk = () => {
    touchMoveVectorRef.current = { x: 0, y: 0 };
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0e1626] text-[#f5ecd7] select-none">
      {/* 100% Full-Screen Game Canvas */}
      <LocalExplorerCanvas touchMoveVectorRef={touchMoveVectorRef} />

      {/* TOP-LEFT FLOATING HUD: Location + World Map + Economy + Chronicle/Feed + NPCs */}
      <section
        aria-label="Location and navigation controls"
        className="hud-top-left pointer-events-none fixed z-20 flex max-w-[calc(100vw-1.5rem)] flex-col items-start gap-2 md:max-w-[calc(100vw-26rem)]"
      >
        <div className="pointer-events-auto inline-flex max-w-[85vw] items-center gap-2 rounded-2xl border border-amber-500/40 bg-[#141020]/82 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
          <Compass className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-bold text-amber-100" data-testid="hud-location">
              {nearestPlace}
            </div>
            <div className="truncate text-[11px] text-amber-200/75">{regionName}</div>
          </div>
        </div>

        <nav
          aria-label="World menus"
          className="pointer-events-auto flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => openModal('world_map')}
            data-testid="hud-world-map-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-cyan-100 shadow-md backdrop-blur-md transition hover:bg-cyan-900/65 active:scale-95"
          >
            <MapIcon className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
            <span>World Map</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('economy')}
            data-testid="hud-economy-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-yellow-400/50 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-yellow-100 shadow-md backdrop-blur-md transition hover:bg-yellow-900/55 active:scale-95"
          >
            <Coins className="h-4 w-4 shrink-0 text-yellow-300" aria-hidden="true" />
            <span>Economy · {playerGold.toLocaleString()}g</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('chronicle')}
            data-testid="hud-chronicle-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/45 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-amber-100 shadow-md backdrop-blur-md transition hover:bg-amber-900/55 active:scale-95"
          >
            <ScrollText className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>Chronicle</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('npc_profile')}
            data-testid="hud-npcs-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-emerald-100 shadow-md backdrop-blur-md transition hover:bg-emerald-900/55 active:scale-95"
          >
            <Users className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>NPCs</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('animals_mounts')}
            data-testid="hud-animals-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-orange-400/50 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-orange-100 shadow-md backdrop-blur-md transition hover:bg-orange-900/55 active:scale-95"
          >
            <PawPrint className="h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" />
            <span>Animals &amp; Mounts</span>
            {pendingYieldsCount > 0 && (
              <span className="rounded-full bg-yellow-400/25 px-1.5 py-0.5 font-mono text-[10px] text-yellow-200">
                +{pendingYieldsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openModal('magic_grimoire')}
            data-testid="hud-magic-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-xl border border-violet-400/55 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-violet-100 shadow-md backdrop-blur-md transition hover:bg-violet-900/60 active:scale-95"
          >
            <BookOpen className="h-4 w-4 shrink-0 text-violet-300" aria-hidden="true" />
            <span>Magic &amp; Grimoires</span>
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/25 px-1.5 py-0.5 font-mono text-[10px] text-sky-200"
              data-testid="hud-mana-badge"
            >
              <Sparkles className="h-3 w-3 text-sky-300" aria-hidden="true" />
              {Math.floor(playerMana)}/{playerMaxMana}
            </span>
          </button>
        </nav>
      </section>

      {/* TOP-RIGHT FLOATING HUD: Stardew Clock Box + Pause/Resume + Save/Load + Sleep + Debug (ZERO speed-up!) */}
      <section
        aria-label="Calendar clock and world controls"
        className="hud-top-right pointer-events-none fixed z-20 flex flex-col items-end gap-2"
      >
        {/* Stardew-Style Compact Clock Box */}
        <div
          className={`pointer-events-auto flex flex-col items-end rounded-2xl border bg-[#141020]/85 px-3.5 py-2 shadow-lg backdrop-blur-md ${SEASON_STYLE[clock.season]}`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span data-testid="clock-date">
              Y{clock.year} · {clock.season} · Day {clock.day}/{clock.daysPerSeason}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <span
              className="hidden items-center gap-1 text-[11px] text-amber-100/85 sm:inline-flex"
              data-testid="hud-weather-today"
            >
              <CloudSun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              {weather}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-100">
              <Clock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span data-testid="clock-time">{clock.formattedTime}</span>
            </span>
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
              1x
            </span>
          </div>
          <div
            className="mt-0.5 hidden text-[10px] text-sky-200/75 sm:block"
            data-testid="hud-weather-tomorrow"
          >
            Tomorrow: {tomorrowWeather}
          </div>
        </div>

        {/* Action Pill Row (NO 2x/4x speed-up controls!) */}
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={!isRunning}
            aria-label={isRunning ? 'Pause world' : 'Resume world'}
            data-testid="hud-pause-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-amber-100 shadow-md backdrop-blur-md transition hover:bg-amber-900/60 active:scale-95"
          >
            {isRunning ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span className="hidden sm:inline">Resume</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => openModal('save_load')}
            aria-label="Save or Load world"
            data-testid="hud-save-load-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-violet-400/50 bg-[#141020]/82 px-3 py-2 text-xs font-bold text-violet-100 shadow-md backdrop-blur-md transition hover:bg-violet-900/60 active:scale-95"
          >
            <Database className="h-4 w-4 text-violet-300" aria-hidden="true" />
            <span className="hidden sm:inline">Save / Load</span>
          </button>

          <button
            type="button"
            onClick={sleepToNextMorning}
            aria-label="Sleep to Next Morning"
            data-testid="hud-sleep-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-indigo-400/55 bg-indigo-950/85 px-3 py-2 text-xs font-bold text-indigo-100 shadow-md backdrop-blur-md transition hover:bg-indigo-800/75 active:scale-95"
          >
            <BedDouble className="h-4 w-4 text-indigo-300" aria-hidden="true" />
            <span className="hidden sm:inline">Sleep</span>
          </button>

          <button
            type="button"
            onClick={toggleDebugOverlay}
            aria-pressed={showDebugOverlay}
            aria-label="Toggle Debug overlay"
            data-testid="hud-debug-btn"
            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold shadow-md backdrop-blur-md transition active:scale-95 ${
              showDebugOverlay
                ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
                : 'border-slate-500/45 bg-[#141020]/75 text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Bug className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Debug</span>
          </button>
        </div>
      </section>

      {/* HIDDEN-BY-DEFAULT DEBUG TELEMETRY PANEL (only visible when Debug button toggled ON) */}
      {showDebugOverlay && (
        <aside
          aria-label="Debug telemetry overlay"
          data-testid="debug-telemetry-panel"
          className="pointer-events-auto fixed top-32 left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-500/45 bg-[#100d1c]/88 px-3 py-2 font-mono text-[11px] shadow-xl backdrop-blur-md"
        >
          <span className="text-emerald-300" data-testid="loaded-chunks">
            Chunks: {streamingMetrics.loadedChunkCount}/{streamingMetrics.totalWorldChunks}
          </span>
          <span className="text-amber-200" data-testid="sight-coverage">
            R1: {streamingMetrics.sightCoveragePercent}% ({streamingMetrics.sightRingCount}ch)
          </span>
          <span className="text-sky-300" data-testid="active-memory">
            Mem: {streamingMetrics.estimatedMemoryKB} KB · Evict {streamingMetrics.evictedTotal}
          </span>
          <span className="text-cyan-300" data-testid="waystone-count">
            WS: {unlockedWaystoneIds.length}/{totalWaystones}
          </span>
          <span className="text-amber-100" data-testid="lod-tier-counts">
            T0:{lodTelemetry.tier0Count} T1:{lodTelemetry.tier1Count} T2:{lodTelemetry.tier2Count}{' '}
            T3:{lodTelemetry.tier3Count}
          </span>
          <span className="inline-flex items-center gap-1 text-violet-300" data-testid="lod-tick-ms">
            <Cpu className="h-3 w-3" aria-hidden="true" />
            {lodTelemetry.avgTickMs.toFixed(2)}ms ({lodTelemetry.totalPopulation.toLocaleString()})
          </span>
          <span className="text-rose-200">
            Deltas: C{deltaCount}/N{npcDeltaCount}
          </span>
          <button
            type="button"
            onClick={toggleNpcLabels}
            aria-pressed={showNpcLabels}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-950/60 px-2.5 py-1 font-sans text-[11px] font-semibold text-amber-100"
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            Labels: {showNpcLabels ? 'ON' : 'OFF'}
          </button>
        </aside>
      )}

      {/* TRANSLUCENT TOAST BANNER (bottom-center on iPad/desktop so it never overlaps HUD buttons) */}
      {statusBanner !== null && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-36 left-1/2 z-30 flex max-w-[min(27rem,90vw)] -translate-x-1/2 items-center gap-2 rounded-xl border border-cyan-400/50 bg-[#101828]/90 py-1.5 pr-1.5 pl-3.5 text-xs font-medium text-cyan-100 shadow-lg backdrop-blur-md md:top-auto md:bottom-5"
        >
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={dismissStatusBanner}
            aria-label="Dismiss notification"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-500/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* CENTER PAUSED INDICATOR (only when paused outside Dialogue modal) */}
      {!isRunning && activeModal === 'none' && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
        >
          <span className="rounded-full border border-amber-300/60 bg-[#1a1426]/88 px-5 py-2 text-sm font-bold tracking-widest text-amber-200 uppercase shadow-lg backdrop-blur-xs">
            World Paused
          </span>
        </div>
      )}

      {/* BOTTOM-LEFT iPAD TOUCH D-PAD (min 44x44px, supports hold-to-walk & tap) */}
      <section
        aria-label="Touch movement D-pad"
        className="hud-bottom-left fixed z-20 grid grid-cols-3 grid-rows-3 gap-1 rounded-2xl border border-amber-500/30 bg-[#141020]/65 p-2 shadow-xl backdrop-blur-md touch-none"
      >
        <div aria-hidden="true" />
        <button
          type="button"
          aria-label="Walk North"
          onPointerDown={() => startHoldWalk(0, -1)}
          onPointerUp={stopHoldWalk}
          onPointerCancel={stopHoldWalk}
          onPointerLeave={stopHoldWalk}
          className="inline-flex h-12 w-12 min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/45 bg-[#1b152b]/90 text-amber-100 transition active:scale-95 active:bg-amber-500/35"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
        <div aria-hidden="true" />

        <button
          type="button"
          aria-label="Walk West"
          onPointerDown={() => startHoldWalk(-1, 0)}
          onPointerUp={stopHoldWalk}
          onPointerCancel={stopHoldWalk}
          onPointerLeave={stopHoldWalk}
          className="inline-flex h-12 w-12 min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/45 bg-[#1b152b]/90 text-amber-100 transition active:scale-95 active:bg-amber-500/35"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div
          aria-hidden="true"
          className="flex items-center justify-center rounded-xl bg-amber-500/10 text-[10px] font-bold text-amber-200/60"
        >
          MOVE
        </div>
        <button
          type="button"
          aria-label="Walk East"
          onPointerDown={() => startHoldWalk(1, 0)}
          onPointerUp={stopHoldWalk}
          onPointerCancel={stopHoldWalk}
          onPointerLeave={stopHoldWalk}
          className="inline-flex h-12 w-12 min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/45 bg-[#1b152b]/90 text-amber-100 transition active:scale-95 active:bg-amber-500/35"
        >
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>

        <div aria-hidden="true" />
        <button
          type="button"
          aria-label="Walk South"
          onPointerDown={() => startHoldWalk(0, 1)}
          onPointerUp={stopHoldWalk}
          onPointerCancel={stopHoldWalk}
          onPointerLeave={stopHoldWalk}
          className="inline-flex h-12 w-12 min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/45 bg-[#1b152b]/90 text-amber-100 transition active:scale-95 active:bg-amber-500/35"
        >
          <ArrowDown className="h-5 w-5" aria-hidden="true" />
        </button>
        <div aria-hidden="true" />
      </section>

      {/* BOTTOM-RIGHT iPAD ACTION CONTROLS: Mount/Whistle + Talk / Interact + Farm Action */}
      <section
        aria-label="Touch interaction controls"
        className="hud-bottom-right fixed z-20 flex flex-col items-end gap-2 touch-none"
      >
        <div className="flex items-center gap-1.5">
          {isMounted && (
            <button
              type="button"
              aria-pressed={isMountSprinting}
              data-testid="hud-mount-sprint-btn"
              onClick={() => setMountSprinting(!isMountSprinting)}
              className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition active:scale-95 ${
                isMountSprinting
                  ? 'border-amber-300 bg-amber-500/35 text-amber-100'
                  : 'border-amber-400/50 bg-[#1a1428]/85 text-amber-100'
              }`}
            >
              <Wind className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>
                Sprint {Math.round(mountStamina)}/{mountMaxStamina}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => whistleSummonMount()}
            aria-label="Whistle summon mount"
            data-testid="hud-whistle-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border border-cyan-400/55 bg-[#141020]/85 px-3 py-2 text-xs font-bold text-cyan-100 shadow-lg backdrop-blur-md transition hover:bg-cyan-900/60 active:scale-95"
          >
            <Volume2 className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span className="hidden sm:inline">Whistle</span>
          </button>

          <button
            type="button"
            onClick={() => toggleMountActive()}
            aria-pressed={isMounted}
            data-testid="hud-mount-btn"
            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition active:scale-95 ${
              isMounted
                ? 'border-orange-300 bg-orange-950/85 text-orange-100'
                : 'border-orange-400/55 bg-[#141020]/85 text-orange-100 hover:bg-orange-900/55'
            }`}
          >
            <PawPrint className="h-4 w-4 text-orange-300" aria-hidden="true" />
            <span>{isMounted ? 'Dismount' : 'Mount'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => executeEquippedWeaponArt()}
            aria-label="Execute Weapon Art"
            data-testid="hud-weapon-art-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border border-rose-400/55 bg-[#1b1224]/85 px-3 py-2 text-xs font-bold text-rose-100 shadow-lg backdrop-blur-md transition hover:bg-rose-900/60 active:scale-95"
          >
            <Flame className="h-4 w-4 text-rose-300" aria-hidden="true" />
            <span className="hidden sm:inline">Art</span>
          </button>

          <button
            type="button"
            onClick={() => castSpellNow()}
            aria-label={`Cast ${selectedSpellName}`}
            data-testid="hud-cast-spell-btn"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-violet-400/65 bg-violet-950/85 px-3 py-2 text-xs font-bold text-violet-100 shadow-lg backdrop-blur-md transition hover:bg-violet-800/75 active:scale-95"
          >
            <Wand2 className="h-4 w-4 shrink-0 text-violet-300" aria-hidden="true" />
            <span className="max-w-28 truncate">{selectedSpellName}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={interactNearest}
          data-testid="hud-talk-btn"
          className="inline-flex min-h-12 min-w-36 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-emerald-400/65 bg-emerald-950/85 px-4 py-3 text-xs font-bold text-emerald-100 shadow-xl backdrop-blur-md transition hover:bg-emerald-800/80 active:scale-95"
        >
          <MessageSquare className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span className="truncate">{interactLabel}</span>
        </button>

        <button
          type="button"
          onClick={tillCurrentTile}
          data-testid="hud-till-btn"
          className="inline-flex min-h-12 min-w-36 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-amber-400/55 bg-[#1a1428]/85 px-4 py-3 text-xs font-bold text-amber-100 shadow-xl backdrop-blur-md transition hover:bg-amber-900/65 active:scale-95"
        >
          <Shovel className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>Farm / Till ({deltaCount})</span>
        </button>
      </section>

      {/* FLOATING LAZY-LOADED MODALS */}
      <FloatingModal
        open={activeModal === 'world_map'}
        title={`World Map (${settlementCount} Settlements)`}
        subtitle="Inspect towns, live road caravans, and warp via unlocked Arcane Waystones"
        maxWidthClass="max-w-5xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyWorldMapOverview />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'chronicle'}
        title="Hearth Chronicle & Social Feed"
        subtitle={`Day ${clock.day}/${clock.daysPerSeason} · ${clock.season} Year ${clock.year} · ${weather}`}
        maxWidthClass="max-w-3xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyChronicleFeedModal />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'npc_profile'}
        title="Residents, NPC Profile & Family Tree"
        subtitle="Inspect Utility AI, Personality, Memories, Relationships & Multi-Generation Family Trees — or start a Multi-Turn conversation"
        maxWidthClass="max-w-5xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyNpcProfilePanel />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'dialogue'}
        title={dialogueSession !== null ? `Conversation · ${dialogueSession.latestTurn.speakerName}` : 'Conversation'}
        subtitle="Multi-Turn Offline Dialogue Engine · Simulation auto-paused while talking"
        maxWidthClass="max-w-3xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyDialogueModal />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'economy'}
        title={`Continental Economy & Trade Ledger (${settlementCount} Markets)`}
        subtitle="5-Stage Production Chains · Bounded Dynamic Prices · Real Shop Hours · Inter-City Caravans · Banks & Treasuries"
        maxWidthClass="max-w-6xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyEconomyPanel />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'animals_mounts'}
        title="Animals, Mounts & 28-Day Nature Cycle"
        subtitle="Livestock & Overnight Yields · Companion Pets & Wild Taming · Riding Mounts, Saddlebags & Stables · Simulation auto-paused"
        maxWidthClass="max-w-6xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyAnimalsAndMountsPanel />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'magic_grimoire'}
        title="Arcane Sanctuary: Grimoires, 112 Spells, Weapons & Masters"
        subtitle="Readable Grimoires, Tomes & Scrolls · 7 Arcane Branches · 10 Magic Weapon Types & Rune Sockets · 11 Grand Masters · Simulation auto-paused"
        maxWidthClass="max-w-6xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazyGrimoireReaderModal />
        </Suspense>
      </FloatingModal>

      <FloatingModal
        open={activeModal === 'save_load'}
        title="Save & Load World (Schema v2)"
        subtitle="IndexedDB delta-only storage with v1 migration and compact NPC, Economy, Family, Nature, Animal & Magic deltas"
        maxWidthClass="max-w-2xl"
        onClose={closeModal}
      >
        <Suspense fallback={<ModalLoadingFallback />}>
          <LazySaveLoadModal />
        </Suspense>
      </FloatingModal>
    </main>
  );
}

export default App;
