import { useEffect, useRef } from 'react';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { drawCozyMeadow } from '@/render/drawCozyMeadow';

const MAX_FRAME_DELTA_SECONDS = 0.1;

export function WorldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clock = useSimulationStore((s) => s.clock);
  const stepFrame = useSimulationStore((s) => s.stepFrame);
  const pauseForTabHide = useSimulationStore((s) => s.pauseForTabHide);

  // Safe Tab-Hide & Screen-Lock Pause (Rule #9)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pauseForTabHide();
      }
    };
    const handlePageHide = () => {
      pauseForTabHide();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [pauseForTabHide]);

  // Fixed 1x game loop + HTML5 Canvas 2D render pass
  useEffect(() => {
    let rafId = 0;
    let lastTimeMs = performance.now();
    let elapsedSeconds = 0;

    const renderLoop = (nowMs: number) => {
      const rawDeltaSeconds = (nowMs - lastTimeMs) / 1000;
      lastTimeMs = nowMs;
      const clampedDelta = Math.min(Math.max(rawDeltaSeconds, 0), MAX_FRAME_DELTA_SECONDS);

      stepFrame(clampedDelta);

      const currentClock = useSimulationStore.getState().clock;
      if (currentClock.status === 'RUNNING') {
        elapsedSeconds += clampedDelta;
      }

      const canvas = canvasRef.current;
      if (canvas !== null) {
        const ctx = canvas.getContext('2d');
        if (ctx !== null) {
          drawCozyMeadow(ctx, canvas.width, canvas.height, currentClock, elapsedSeconds);
        }
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [stepFrame]);

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border-2 border-amber-900/60 bg-[#1a1625] shadow-2xl">
      <canvas
        ref={canvasRef}
        width={960}
        height={540}
        role="img"
        aria-label={`Cozy pixel-art view of Living World during ${clock.season}, Day ${clock.day} of ${clock.daysPerSeason}, Year ${clock.year} at ${clock.formattedTime}`}
        className="pixel-canvas block aspect-video w-full"
      />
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
  );
}
