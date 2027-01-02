import { useEffect, useMemo, useRef } from 'react';
import { Coins, Lock, MapPin, Navigation, Sparkles, Users } from 'lucide-react';
import { OCCUPATION_DEFINITIONS, OccupationId } from '@/data/definitions/occupations';
import { RACE_DEFINITIONS, RaceId } from '@/data/definitions/races';
import { useWorldStore } from '@/app/store/useWorldStore';
import {
  SETTLEMENT_MARKER_COLORS,
  WorldMapRenderer,
} from '@/rendering/WorldMapRenderer';

export function WorldMapOverview() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderer = useMemo(() => new WorldMapRenderer(), []);

  const world = useWorldStore((s) => s.world);
  const playerPosition = useWorldStore((s) => s.playerPosition);
  const selectedSettlementId = useWorldStore((s) => s.selectedSettlementId);
  const selectedWaystoneId = useWorldStore((s) => s.selectedWaystoneId);
  const unlockedWaystoneIds = useWorldStore((s) => s.unlockedWaystoneIds);
  const lodTelemetry = useWorldStore((s) => s.lodTelemetry);
  const populationRevision = useWorldStore((s) => s.populationRevision);
  const selectSettlement = useWorldStore((s) => s.selectSettlement);
  const selectWaystone = useWorldStore((s) => s.selectWaystone);
  const openModal = useWorldStore((s) => s.openModal);
  const teleportToWaystone = useWorldStore((s) => s.teleportToWaystone);
  const isWaystoneUnlocked = useWorldStore((s) => s.isWaystoneUnlocked);
  const getSettlementRoster = useWorldStore((s) => s.getSettlementRoster);
  const getSettlementTreasury = useWorldStore((s) => s.getSettlementTreasury);
  const getNpcDetail = useWorldStore((s) => s.getNpcDetail);
  const getActiveTravelerMarkers = useWorldStore((s) => s.getActiveTravelerMarkers);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;

    renderer.render({
      ctx,
      width: canvas.width,
      height: canvas.height,
      world,
      playerPosition,
      selectedSettlementId,
      selectedWaystoneId,
      isWaystoneUnlocked,
      travelers: getActiveTravelerMarkers(),
    });
  }, [
    renderer,
    world,
    playerPosition,
    selectedSettlementId,
    selectedWaystoneId,
    unlockedWaystoneIds,
    populationRevision,
    isWaystoneUnlocked,
    getActiveTravelerMarkers,
  ]);

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (event.clientX - rect.left) * scaleX;
    const cy = (event.clientY - rect.top) * scaleY;

    const hit = renderer.hitTest(world, cx, cy, canvas.width, canvas.height);
    if (hit.kind === 'waystone' && hit.waystone !== undefined) {
      selectWaystone(hit.waystone.id);
      if (isWaystoneUnlocked(hit.waystone.id)) {
        teleportToWaystone(hit.waystone.id);
      }
    } else if (hit.kind === 'settlement' && hit.settlement !== undefined) {
      selectSettlement(hit.settlement.id);
    }
  };

  const selectedSettlement =
    selectedSettlementId !== null ? world.settlementById.get(selectedSettlementId) : undefined;
  const selectedRoster =
    selectedSettlement !== undefined ? getSettlementRoster(selectedSettlement.id) : undefined;
  const selectedWaystone =
    selectedWaystoneId !== null ? world.waystoneById.get(selectedWaystoneId) : undefined;

  const unlockedSet = useMemo(() => new Set(unlockedWaystoneIds), [unlockedWaystoneIds]);

  const elderName =
    selectedRoster?.elderNpcId !== undefined
      ? getNpcDetail(selectedRoster.elderNpcId)?.fullName
      : undefined;
  const innkeeperName =
    selectedRoster?.innkeeperNpcId !== undefined
      ? getNpcDetail(selectedRoster.innkeeperNpcId)?.fullName
      : undefined;

  const topOccupations: Array<[OccupationId, number]> =
    selectedRoster === undefined
      ? []
      : (Object.entries(selectedRoster.occupationCounts) as Array<[OccupationId, number]>)
          .filter(([, count]) => count > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6);

  const raceSummary: Array<[RaceId, number]> =
    selectedRoster === undefined
      ? []
      : (Object.entries(selectedRoster.raceCounts) as Array<[RaceId, number]>)
          .filter(([, count]) => count > 0)
          .sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-800/40 bg-[#181324]/95 p-3 text-xs sm:grid-cols-4">
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Settlements</div>
          <div className="font-mono text-sm font-bold text-amber-200" data-testid="settlement-total">
            {world.settlements.length} Communities
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Living Population</div>
          <div className="font-mono text-sm font-bold text-emerald-300" data-testid="world-population-total">
            {lodTelemetry.totalPopulation.toLocaleString()} NPCs ({lodTelemetry.activeTravelersCount} on road)
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Road & Sea Graph</div>
          <div className="font-mono text-sm font-bold text-sky-300">
            {world.roads.length} Routes
          </div>
        </div>
        <div className="rounded-xl bg-[#120e1b] px-3 py-2">
          <div className="text-[11px] text-amber-200/65">Arcane Waystones</div>
          <div className="font-mono text-sm font-bold text-cyan-300">
            {unlockedWaystoneIds.length} / {world.waystones.length} Unlocked
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border-2 border-amber-900/60 bg-[#142f4f] shadow-2xl xl:col-span-7">
          <canvas
            ref={canvasRef}
            width={640}
            height={520}
            onClick={handleCanvasClick}
            role="img"
            aria-label={`Interactive World Map showing ${world.settlements.length} settlements, ${world.roads.length} routes, ${lodTelemetry.activeTravelersCount} active road travelers, and ${world.waystones.length} Arcane Waystones`}
            className="pixel-canvas block aspect-[640/520] w-full cursor-crosshair"
          />
          <div className="flex flex-wrap items-center gap-3 border-t border-amber-800/40 bg-[#141020] px-3.5 py-2 text-[11px] text-amber-200/80">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-cyan-400" /> Unlocked Waystone
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-purple-500" /> Locked Waystone
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: SETTLEMENT_MARKER_COLORS.RoyalCapital }}
              />{' '}
              Capital
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 bg-amber-400" /> Caravans & Couriers
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 border border-emerald-400" /> Sight Ring
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-amber-800/40 bg-[#181324]/95 p-4 xl:col-span-5">
          {/* Selected Node Detail Card */}
          {selectedWaystone !== undefined ? (
            <div className="rounded-xl border border-cyan-500/40 bg-[#120e1c] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-cyan-200">{selectedWaystone.name}</h3>
                <span className="rounded bg-cyan-950 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                  {unlockedSet.has(selectedWaystone.id) ? 'Unlocked' : 'Locked'}
                </span>
              </div>
              <p className="mt-1 text-xs text-amber-100/75">
                Position ({selectedWaystone.position.x}, {selectedWaystone.position.y}) · Category:{' '}
                {selectedWaystone.category}
              </p>
              {unlockedSet.has(selectedWaystone.id) ? (
                <button
                  type="button"
                  onClick={() => teleportToWaystone(selectedWaystone.id)}
                  className="mt-3 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-600/30 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-600/45"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Teleport via Waystone (Preload Sight Ring)</span>
                </button>
              ) : (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-purple-300">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Walk close to touch this monolith before teleporting.
                </p>
              )}
            </div>
          ) : selectedSettlement !== undefined ? (
            <div className="rounded-xl border border-amber-600/40 bg-[#120e1c] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-amber-200">{selectedSettlement.name}</h3>
                <span className="rounded bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {selectedSettlement.type}
                </span>
              </div>
              <p className="mt-1 text-xs text-amber-100/75">
                {world.regionById.get(selectedSettlement.regionId)?.name ?? 'Region'} · Culture:{' '}
                {RACE_DEFINITIONS[selectedSettlement.culture].displayName} ·{' '}
                <span className="font-semibold text-emerald-300">
                  {selectedRoster?.npcIds.length ?? 0} Active Roster NPCs
                </span>
              </p>

              {(elderName !== undefined || innkeeperName !== undefined) && (
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-200/85">
                  <Users className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    {elderName !== undefined ? `Elder: ${elderName}` : ''}
                    {elderName !== undefined && innkeeperName !== undefined ? ' · ' : ''}
                    {innkeeperName !== undefined ? `Innkeeper: ${innkeeperName}` : ''}
                  </span>
                </p>
              )}

              {raceSummary.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {raceSummary.map(([raceId, count]) => (
                    <span
                      key={raceId}
                      className="rounded border border-violet-700/40 bg-violet-950/40 px-1.5 py-0.5 text-[10px] text-violet-200"
                    >
                      {RACE_DEFINITIONS[raceId].displayName}: {count}
                    </span>
                  ))}
                </div>
              )}

              {topOccupations.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {topOccupations.map(([occId, count]) => (
                    <span
                      key={occId}
                      className="rounded border border-amber-800/40 bg-[#1a1426] px-1.5 py-0.5 text-[10px] text-amber-200/85"
                    >
                      {OCCUPATION_DEFINITIONS[occId].displayName} ×{count}
                    </span>
                  ))}
                </div>
              )}

              {(() => {
                const treasury = getSettlementTreasury(selectedSettlement.id);
                if (treasury === undefined) return null;
                return (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/40 pt-2">
                    <span className="font-mono text-[11px] text-amber-200/85">
                      Wealth <strong className="text-emerald-300">{treasury.wealthIndex}</strong> ·
                      Treasury <strong className="text-amber-300">{treasury.treasuryGold.toLocaleString()}g</strong> ·
                      Deficit <strong className={treasury.shortageIndex >= 35 ? 'text-rose-300' : 'text-sky-300'}>{treasury.shortageIndex}%</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => openModal('economy')}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-yellow-400/50 bg-yellow-500/20 px-3 py-1.5 text-[11px] font-bold text-yellow-100 hover:bg-yellow-500/35"
                    >
                      <Coins className="h-3.5 w-3.5 text-yellow-300" aria-hidden="true" />
                      <span>Open Market Ledger</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          ) : null}

          {/* Arcane Waystone Directory */}
          <div className="flex flex-col gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-cyan-200 uppercase">
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Arcane Waystone Network ({world.waystones.length})
            </h3>
            <ul role="list" className="flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-1 text-xs">
              {[...world.waystones]
                .sort((a, b) => Number(unlockedSet.has(b.id)) - Number(unlockedSet.has(a.id)))
                .map((ws) => {
                  const unlocked = unlockedSet.has(ws.id);
                  return (
                    <li key={ws.id}>
                      <button
                        type="button"
                        onClick={() => {
                          selectWaystone(ws.id);
                          if (unlocked) {
                            teleportToWaystone(ws.id);
                          }
                        }}
                        className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          unlocked
                            ? 'border-cyan-500/50 bg-cyan-950/40 text-cyan-100 hover:bg-cyan-900/50'
                            : 'border-amber-900/40 bg-[#120e1c] text-amber-200/70 hover:border-purple-500/50'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {unlocked ? (
                            <Sparkles className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
                          )}
                          <span className="font-medium">{ws.name}</span>
                        </span>
                        <span className="font-mono text-[11px]">
                          {unlocked ? 'Warp →' : `(${ws.position.x},${ws.position.y})`}
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-amber-900/40 bg-[#120e1c] px-3 py-2 text-[11px] text-amber-200/75">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Click any town or diamond to inspect roster &amp; warp
            </span>
            <span className="font-mono text-amber-300">{world.dungeonZones.length} Dungeons</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorldMapOverview;
