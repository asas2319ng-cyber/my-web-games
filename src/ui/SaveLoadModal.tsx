import { useState } from 'react';
import { CheckCircle2, Database, HardDriveDownload, ShieldCheck } from 'lucide-react';
import { WORLD_SAVE_SCHEMA_VERSION } from '@/persistence/worldSerializer';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';

export function SaveLoadModal() {
  const [busyAction, setBusyAction] = useState<'save' | 'load' | null>(null);

  const clock = useSimulationStore((s) => s.clock);
  const world = useWorldStore((s) => s.world);
  const deltaCount = useWorldStore((s) => s.deltaCount);
  const npcDeltaCount = useWorldStore((s) => s.npcDeltaCount);
  const unlockedWaystoneIds = useWorldStore((s) => s.unlockedWaystoneIds);
  const lastSaveInfo = useWorldStore((s) => s.lastSaveInfo);
  const saveWorld = useWorldStore((s) => s.saveWorld);
  const loadWorld = useWorldStore((s) => s.loadWorld);

  const handleSave = async () => {
    setBusyAction('save');
    try {
      await saveWorld();
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoad = async () => {
    setBusyAction('load');
    try {
      await loadWorld();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="save-load-modal">
      <div className="rounded-xl border border-amber-700/45 bg-[#141020] p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold tracking-wider text-amber-200 uppercase">
            <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            IndexedDB Persistence · Schema v{WORLD_SAVE_SCHEMA_VERSION}
          </span>
          <span className="rounded bg-emerald-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-200">
            Zod Validated + v1 Migration Ready
          </span>
        </div>

        <p className="mt-2 text-amber-100/85">
          Compact delta-only serialization stores only World Seed, Macro Metadata, modified Chunk
          Deltas, Unlocked Waystones, Clock, Reputation, changed <code>npcDeltas</code>, Economy,
          Dynasties, and Phase 6 Nature, Crops, Livestock, Companion Pets &amp; Mounts — keeping
          saves compact on iPad.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-[#1c162b] p-2.5">
            <div className="text-[10px] text-amber-200/65">Current Date</div>
            <div className="font-mono font-bold text-amber-100">
              Y{clock.year} {clock.season} D{clock.day}
            </div>
          </div>
          <div className="rounded-lg bg-[#1c162b] p-2.5">
            <div className="text-[10px] text-amber-200/65">Chunk Deltas</div>
            <div className="font-mono font-bold text-emerald-300">{deltaCount}</div>
          </div>
          <div className="rounded-lg bg-[#1c162b] p-2.5">
            <div className="text-[10px] text-amber-200/65">NPC Deltas</div>
            <div className="font-mono font-bold text-sky-300" data-testid="save-npc-delta-count">
              {npcDeltaCount}
            </div>
          </div>
          <div className="rounded-lg bg-[#1c162b] p-2.5">
            <div className="text-[10px] text-amber-200/65">Waystones</div>
            <div className="font-mono font-bold text-cyan-300">
              {unlockedWaystoneIds.length} / {world.waystones.length}
            </div>
          </div>
        </div>

        {lastSaveInfo !== null && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-3 py-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Last saved Schema v{lastSaveInfo.schemaVersion}:{' '}
              <strong>{(lastSaveInfo.bytes / 1024).toFixed(2)} KB</strong> ({lastSaveInfo.deltaCount}{' '}
              chunk deltas · {lastSaveInfo.npcDeltaCount} NPC deltas)
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => {
            void handleSave();
          }}
          data-testid="modal-save-btn"
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/25 px-4 py-3 text-sm font-bold text-amber-100 transition hover:bg-amber-500/35 disabled:opacity-50"
        >
          <Database className="h-4 w-4" aria-hidden="true" />
          <span>{busyAction === 'save' ? 'Saving...' : 'Save World (Schema v2)'}</span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => {
            void handleLoad();
          }}
          data-testid="modal-load-btn"
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-violet-400/60 bg-violet-600/30 px-4 py-3 text-sm font-bold text-violet-100 transition hover:bg-violet-600/45 disabled:opacity-50"
        >
          <HardDriveDownload className="h-4 w-4" aria-hidden="true" />
          <span>{busyAction === 'load' ? 'Loading...' : 'Load Saved World'}</span>
        </button>
      </div>
    </div>
  );
}

export default SaveLoadModal;
