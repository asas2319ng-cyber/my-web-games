import { MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { NpcId } from '@/core';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import {
  subscribeChunkEviction,
  subscribeChunkInvalidation,
  useWorldStore,
} from '@/app/store/useWorldStore';
import { WorldChunkRenderer } from '@/rendering/WorldChunkRenderer';
import { WORLD_TILE_PX, hitTestVisibleNpc } from '@/rendering/NpcSpriteRenderer';

const MAX_FRAME_DELTA_SECONDS = 0.1;
const WALK_TILES_PER_SECOND = 10.5;

export interface MovementVector {
  x: number;
  y: number;
}

export interface LocalExplorerCanvasProps {
  readonly touchMoveVectorRef: MutableRefObject<MovementVector>;
}

/**
 * Full-Screen 100vw x 100dvh HTML5 Canvas 2D Game Viewport.
 * Dynamically resizes with the viewport, syncs Sight Ring coverage, renders pixel-art chunks & NPCs,
 * handles touch-action: none, direct NPC tap-to-inspect/talk, and safe tab-hide auto-pause.
 */
export function LocalExplorerCanvas({ touchMoveVectorRef }: LocalExplorerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const hoveredNpcIdRef = useRef<NpcId | null>(null);
  const lastRenderedModalRef = useRef<string>('none');
  const [isHoveringNpc, setIsHoveringNpc] = useState(false);
  const renderer = useMemo(() => new WorldChunkRenderer(), []);

  const stepFrame = useSimulationStore((s) => s.stepFrame);
  const pauseForTabHide = useSimulationStore((s) => s.pauseForTabHide);

  const openNpcProfile = useWorldStore((s) => s.openNpcProfile);
  const updateViewportTiles = useWorldStore((s) => s.updateViewportTiles);
  const lodTelemetry = useWorldStore((s) => s.lodTelemetry);
  const getNearestSettlement = useWorldStore((s) => s.getNearestSettlement);
  const getCurrentRegionName = useWorldStore((s) => s.getCurrentRegionName);

  // Sync offscreen chunk canvas cache with ChunkStreamManager Ring 3 evictions
  useEffect(() => {
    const unsubEvict = subscribeChunkEviction((key) => renderer.evictChunk(key));
    const unsubInvalidate = subscribeChunkInvalidation((key) => renderer.invalidateChunk(key));
    return () => {
      unsubEvict();
      unsubInvalidate();
      renderer.clearAll();
    };
  }, [renderer]);

  // Dynamic Full-Screen Canvas sizing & Sight Ring viewport tile synchronization
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (container === null || canvas === null) return;

    const applySize = () => {
      const rect = container.getBoundingClientRect();
      const targetW = Math.max(320, Math.round(rect.width));
      const targetH = Math.max(240, Math.round(rect.height));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      updateViewportTiles(
        Math.ceil(targetW / WORLD_TILE_PX) + 4,
        Math.ceil(targetH / WORLD_TILE_PX) + 4
      );
    };

    applySize();
    const observer = new ResizeObserver(() => {
      applySize();
    });
    observer.observe(container);
    window.addEventListener('resize', applySize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', applySize);
    };
  }, [updateViewportTiles]);

  // Safe Tab-Hide & Screen-Lock Pause (Rule #9)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pressedKeysRef.current.clear();
        touchMoveVectorRef.current = { x: 0, y: 0 };
        pauseForTabHide();
      }
    };
    const handlePageHide = () => {
      pressedKeysRef.current.clear();
      touchMoveVectorRef.current = { x: 0, y: 0 };
      pauseForTabHide();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [pauseForTabHide, touchMoveVectorRef]);

  // Keyboard walking & action shortcuts (WASD / Arrows, Shift Sprint on Mount, M Mount, H Whistle, E Talk, Space Farm — ZERO speed-up keys!)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (useWorldStore.getState().activeModal !== 'none') {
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
        key === 'arrowright' ||
        key === 'shift'
      ) {
        if (key !== 'shift') e.preventDefault();
        pressedKeysRef.current.add(key);
        if (key === 'shift') {
          useWorldStore.getState().setMountSprinting(true);
        }
      } else if (key === 'e') {
        e.preventDefault();
        useWorldStore.getState().interactNearest();
      } else if (key === ' ') {
        e.preventDefault();
        useWorldStore.getState().tillCurrentTile();
      } else if (key === 'm') {
        e.preventDefault();
        useWorldStore.getState().toggleMountActive();
      } else if (key === 'h') {
        e.preventDefault();
        useWorldStore.getState().whistleSummonMount();
      } else if (key === 'q') {
        e.preventDefault();
        useWorldStore.getState().castSpellNow();
      } else if (key === 'r') {
        e.preventDefault();
        useWorldStore.getState().executeEquippedWeaponArt();
      } else if (key === 'g') {
        e.preventDefault();
        useWorldStore.getState().openModal('magic_grimoire');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      pressedKeysRef.current.delete(key);
      if (key === 'shift') {
        useWorldStore.getState().setMountSprinting(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main fixed-1x game loop + Canvas 2D streamed chunk, NPC, pet, mount, magic FX & weather renderer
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
      const activeModal = useWorldStore.getState().activeModal;
      if (currentClock.status === 'RUNNING' && activeModal === 'none') {
        elapsedSeconds += clampedDelta;

        const keys = pressedKeysRef.current;
        let vx = touchMoveVectorRef.current.x;
        let vy = touchMoveVectorRef.current.y;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const ws = useWorldStore.getState();
          const sprinting = keys.has('shift') || ws.isMountSprinting;
          const speedMult = ws.getEffectiveMoveSpeedMultiplier(sprinting);
          const stepDist = WALK_TILES_PER_SECOND * speedMult * clampedDelta;
          ws.movePlayer((vx / len) * stepDist, (vy / len) * stepDist);
        }
      }

      const canvas = canvasRef.current;
      const shouldRenderCanvas =
        activeModal === 'none' || lastRenderedModalRef.current !== activeModal;
      if (canvas !== null && shouldRenderCanvas) {
        lastRenderedModalRef.current = activeModal;
        const ctx = canvas.getContext('2d');
        if (ctx !== null) {
          const worldState = useWorldStore.getState();
          const magicBuffs = worldState.getMagicBuffs();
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
            weatherType: worldState.getCurrentWeatherType(),
            farmPlots: worldState.getAllFarmPlots(),
            activePet: worldState.getActivePet(),
            activeMount: worldState.getActiveMount(),
            isMounted: worldState.isMounted,
            activeSpellVfx: worldState.getActiveSpellVfx(),
            spellLightRadiusTiles: magicBuffs.lightRadiusTiles,
            isPlayerInvisible: magicBuffs.invisibilityRemainingSec > 0,
          });
        }
      }

      rafId = window.requestAnimationFrame(frameLoop);
    };

    rafId = window.requestAnimationFrame(frameLoop);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [renderer, stepFrame, touchMoveVectorRef]);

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
      openNpcProfile(hitId);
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
    <div
      ref={containerRef}
      className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#0e1626]"
      data-testid="game-viewport"
    >
      <canvas
        ref={canvasRef}
        width={1024}
        height={768}
        onClick={handleCanvasClick}
        onPointerMove={handleCanvasPointerMove}
        onPointerLeave={() => {
          hoveredNpcIdRef.current = null;
          setIsHoveringNpc(false);
        }}
        role="img"
        aria-label={`Full-screen 2D pixel-art world canvas in ${regionName} near ${nearestPlace} with ${lodTelemetry.tier0Count} active villagers visible`}
        data-testid="world-canvas"
        className={`pixel-canvas block h-full w-full touch-none select-none ${
          isHoveringNpc ? 'cursor-pointer' : 'cursor-default'
        }`}
      />
    </div>
  );
}
