import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Cpu,
  Database,
  HardDriveDownload,
  Layers,
  Shovel,
  Tag,
  Users,
} from 'lucide-react';
import { NpcId } from '@/core';
import { OCCUPATION_IDS } from '@/data/definitions/occupations';
import { RACE_IDS } from '@/data/definitions/races';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import {
  subscribeChunkEviction,
  subscribeChunkInvalidation,
  useWorldStore,
} from '@/app/store/useWorldStore';
import { WorldChunkRenderer } from '@/rendering/WorldChunkRenderer';
import { hitTestVisibleNpc } from '@/rendering/NpcSpriteRenderer';

const MAX_FRAME_DELTA_SECONDS = 0.1;
const WALK_TILES_PER_SECOND = 10.5;

export function LocalExplorerCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const hoveredNpcIdRef = useRef<NpcId | null>(null);
  const [isHoveringNpc, setIsHoveringNpc] = useState(false);
  const renderer = useMemo(() => new WorldChunkRenderer(), []);

  const clock = useSimulationStore((s) => s.clock);
  const stepFrame = useSimulationStore((s) => s.stepFrame);
  const pauseForTabHide = useSimulationStore((s) => s.pauseForTabHide);

  const playerPosition = useWorldStore((s) => s.playerPosition);
  const showRingOverlay = useWorldStore((s) => s.showRingOverlay);
  const showNpcLabels = useWorldStore((s) => s.showNpcLabels);
  const streamingMetrics = useWorldStore((s) => s.streamingMetrics);
  const lodTelemetry = useWorldStore((s) => s.lodTelemetry);
  const unlockedWaystoneIds = useWorldStore((s) => s.unlockedWaystoneIds);
  const totalWaystones = useWorldStore((s) => s.world.waystones.length);
  const deltaCount = useWorldStore((s) => s.deltaCount);
  const toggleRingOverlay = useWorldStore((s) => s.toggleRingOverlay);
  const toggleNpcLabels = useWorldStore((s) => s.toggleNpcLabels);
  const selectNpc = useWorldStore((s) => s.selectNpc);
  const movePlayer = useWorldStore((s) => s.movePlayer);
  const tillCurrentTile = useWorldStore((s) => s.tillCurrentTile);
  const saveWorld = useWorldStore((s) => s.saveWorld);
  const loadWorld = useWorldStore((s) => s.loadWorld);
  const getNearestSettlement = useWorldStore((s) => s.getNearestSettlement);
  const getCurrentRegionName = useWorldStore((s) => s.getCurrentRegionName);

  // Sync renderer offscreen cache eviction with ChunkStreamManager Ring 3 evictions
  useEffect(() => {
    const unsubEvict = subscribeChunkEviction((key) => renderer.evictChunk(key));
    const unsubInvalidate = subscribeChunkInvalidation((key) => renderer.invalidateChunk(key));
    return () => {
      unsubEvict();
      unsubInvalidate();
      renderer.clearAll();
    };
  }, [renderer]);

  // Safe Tab-Hide & Screen-Lock Pause (Rule #9)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pressedKeysRef.current.clear();
        pauseForTabHide();
      }
    };
    const handlePageHide = () => {
      pressedKeysRef.current.clear();
      pauseForTabHide();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [pauseForTabHide]);

  // Keyboard walking controls (WASD + Arrow Keys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const key = e.key.toLowerCase();
      if (
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright'
      ) {
        e.preventDefault();
        pressedKeysRef.current.add(key);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main 1x loop + streamed chunk & materialized NPC Canvas 2D render
  useEffect(() => {
    let rafId = 0;
    let lastTimeMs = performance.now();
    let elapsedSeconds = 0;

    const frameLoop = (nowMs: number) => {
      const rawDelta = (nowMs - lastTimeMs) / 1000;
      lastTimeMs = nowMs;
      const clampedDelta = Math.min(Math.max(rawDelta, 0), MAX_FRAME_DELTA_SECONDS);

      stepFrame(clampedDelta);

      const currentClock = useSimulationStore.getState().clock;
      if (currentClock.status === 'RUNNING') {
        elapsedSeconds += clampedDelta;

        const keys = pressedKeysRef.current;
        let vx = 0;
        let vy = 0;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const stepDist = WALK_TILES_PER_SECOND * clampedDelta;
          useWorldStore.getState().movePlayer((vx / len) * stepDist, (vy / len) * stepDist);
        }
      }

      const canvas = canvasRef.current;
      if (canvas !== null) {
        const ctx = canvas.getContext('2d');
        if (ctx !== null) {
          const worldState = useWorldStore.getState();
          renderer.render({
            ctx,
            width: canvas.width,
            height: canvas.height,
            world: worldState.world,
            playerPosition: worldState.playerPosition,
            clock: currentClock,
            metrics: worldState.streamingMetrics,
            showRingOverlay: worldState.showRingOverlay,
            elapsedSeconds,
            getChunk: worldState.getLoadedChunk,
            isWaystoneUnlocked: worldState.isWaystoneUnlocked,
            visibleNpcs: worldState.getVisibleNpcs(),
            selectedNpcId: worldState.selectedNpcId,
            hoveredNpcId: hoveredNpcIdRef.current,
            showNpcLabels: worldState.showNpcLabels,
          });
        }
      }

      rafId = window.requestAnimationFrame(frameLoop);
    };

    rafId = window.requestAnimationFrame(frameLoop);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [renderer, stepFrame]);

  const toCanvasCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (canvas === null) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (coords === null || canvas === null) return;

    const worldState = useWorldStore.getState();
    const hitId = hitTestVisibleNpc({
      canvasX: coords.x,
      canvasY: coords.y,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      playerPosition: worldState.playerPosition,
      npcs: worldState.getVisibleNpcs(),
    });
    if (hitId !== null) {
      selectNpc(hitId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (coords === null || canvas === null) return;

    const worldState = useWorldStore.getState();
    const hitId = hitTestVisibleNpc({
      canvasX: coords.x,
      canvasY: coords.y,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      playerPosition: worldState.playerPosition,
      npcs: worldState.getVisibleNpcs(),
    });
    hoveredNpcIdRef.current = hitId;
    const nextHover = hitId !== null;
    if (nextHover !== isHoveringNpc) {
      setIsHoveringNpc(nextHover);
    }
  };

  const nearestPlace = getNearestSettlement();
  const regionName = getCurrentRegionName();

  return (
    <div className="flex flex-col gap-3">
      {/* Live 3-Ring Chunk Streaming + Multi-Tier LOD Performance HUD */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-800/40 bg-[#181324]/95 p-3 text-xs sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Loaded Chunks</div>
          <div className="font-mono text-sm font-bold text-emerald-300" data-testid="loaded-chunks">
            {streamingMetrics.loadedChunkCount} / {streamingMetrics.totalWorldChunks}
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Sight Ring (R1)</div>
          <div className="font-mono text-sm font-bold text-amber-200" data-testid="sight-coverage">
            {streamingMetrics.sightCoveragePercent}% ({streamingMetrics.sightRingCount} ch)
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Active Memory</div>
          <div className="whitespace-nowrap font-mono text-xs font-bold text-sky-300" data-testid="active-memory">
            {streamingMetrics.estimatedMemoryKB} KB · Evict {streamingMetrics.evictedTotal}
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Waystones Attuned</div>
          <div className="whitespace-nowrap font-mono text-xs font-bold text-cyan-300" data-testid="waystone-count">
            {unlockedWaystoneIds.length} / {totalWaystones}
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-amber-200/65">
            <Users className="h-3 w-3 text-emerald-300" aria-hidden="true" />
            <span>LOD T0–T3</span>
          </div>
          <div className="font-mono text-[11px] font-bold text-amber-100" data-testid="lod-tier-counts">
            <span className="text-emerald-300">T0:{lodTelemetry.tier0Count}</span>{' '}
            <span className="text-sky-300">T1:{lodTelemetry.tier1Count}</span>{' '}
            <span className="text-amber-300">T2:{lodTelemetry.tier2Count}</span>{' '}
            <span className="text-slate-400">T3:{lodTelemetry.tier3Count}</span>
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-amber-200/65">
            <Cpu className="h-3 w-3 text-violet-300" aria-hidden="true" />
            <span>Pop Sim Tick</span>
          </div>
          <div
            className={`whitespace-nowrap font-mono text-xs font-bold ${
              lodTelemetry.avgTickMs < 4
                ? 'text-emerald-300'
                : lodTelemetry.avgTickMs < 8
                  ? 'text-amber-300'
                  : 'text-rose-300'
            }`}
            data-testid="lod-tick-ms"
          >
            {lodTelemetry.avgTickMs.toFixed(2)} ms · {lodTelemetry.totalPopulation.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Main Walkable HTML5 Canvas 2D */}
      <div className="relative w-full overflow-hidden rounded-2xl border-2 border-amber-900/60 bg-[#0e1626] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={880}
          height={520}
          onClick={handleCanvasClick}
          onPointerMove={handleCanvasPointerMove}
          onPointerLeave={() => {
            hoveredNpcIdRef.current = null;
            setIsHoveringNpc(false);
          }}
          role="img"
          aria-label={`Walkable 2D pixel-art world canvas in ${regionName} near ${nearestPlace} with ${lodTelemetry.tier0Count} active villagers visible in Sight Ring`}
          className={`pixel-canvas block aspect-[11/6.5] w-full touch-none ${
            isHoveringNpc ? 'cursor-pointer' : 'cursor-default'
          }`}
        />

        {/* Top-left Location & Population Pill */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-[#141020]/85 px-2.5 py-1 text-xs font-semibold text-amber-100 backdrop-blur-xs">
            <Compass className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{regionName}</span>
            <span className="text-amber-200/40">·</span>
            <span className="text-amber-200/90">{nearestPlace}</span>
          </span>
          <span className="rounded-lg border border-amber-500/30 bg-[#141020]/85 px-2 py-1 font-mono text-[11px] text-amber-200/80">
            Tile ({Math.round(playerPosition.x)}, {Math.round(playerPosition.y)})
          </span>
          <span className="hidden rounded-lg border border-emerald-500/35 bg-[#141020]/85 px-2 py-1 text-[11px] text-emerald-200 sm:inline">
            {RACE_IDS.length} Races · {OCCUPATION_IDS.length} Jobs · Click NPC to Inspect
          </span>
        </div>

        {clock.status === 'PAUSED' && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="rounded-full border border-amber-300/60 bg-[#1a1426]/90 px-5 py-2 text-sm font-semibold tracking-widest text-amber-200 uppercase shadow-lg">
              World Paused
            </span>
          </div>
        )}
      </div>

      {/* Controls Bar: Touch/iPad D-Pad + Delta Action + Overlays + IndexedDB Save */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-800/40 bg-[#1e182b]/90 px-4 py-3 shadow-lg">
        <div className="flex items-center gap-2" role="group" aria-label="Walk movement controls">
          <button
            type="button"
            onClick={() => movePlayer(-2, 0)}
            aria-label="Walk West"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/40 bg-[#141020] text-amber-100 transition hover:bg-amber-500/20"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => movePlayer(0, -2)}
              aria-label="Walk North"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/40 bg-[#141020] text-amber-100 transition hover:bg-amber-500/20"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => movePlayer(0, 2)}
              aria-label="Walk South"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/40 bg-[#141020] text-amber-100 transition hover:bg-amber-500/20"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => movePlayer(2, 0)}
            aria-label="Walk East"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-500/40 bg-[#141020] text-amber-100 transition hover:bg-amber-500/20"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="ml-1 hidden text-xs text-amber-200/70 sm:inline">
            WASD / Arrows · Click villagers to inspect
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={tillCurrentTile}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-900/70"
          >
            <Shovel className="h-4 w-4" aria-hidden="true" />
            <span>Till Soil ({deltaCount})</span>
          </button>

          <button
            type="button"
            onClick={toggleNpcLabels}
            aria-pressed={showNpcLabels}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-900/70"
          >
            <Tag className="h-4 w-4" aria-hidden="true" />
            <span>NPC Labels: {showNpcLabels ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={toggleRingOverlay}
            aria-pressed={showRingOverlay}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-900/70"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>3-Ring Overlay: {showRingOverlay ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void saveWorld();
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-900/70"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>Save IDB</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void loadWorld();
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-violet-400/45 bg-violet-950/60 px-3 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-900/70"
          >
            <HardDriveDownload className="h-4 w-4" aria-hidden="true" />
            <span>Load IDB</span>
          </button>
        </div>
      </div>
    </div>
  );
}
