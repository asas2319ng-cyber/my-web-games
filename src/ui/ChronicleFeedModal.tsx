import { useState } from 'react';
import { CloudSun, Crown, MessageSquareHeart, ScrollText } from 'lucide-react';
import { GUILD_TYPES } from '@/data/schemas/npcPhase3Schema';
import { useSimulationStore } from '@/app/store/useSimulationStore';
import { useWorldStore } from '@/app/store/useWorldStore';

type FeedFilter = 'all' | 'social' | 'world';

export function ChronicleFeedModal() {
  const [filter, setFilter] = useState<FeedFilter>('all');

  const clock = useSimulationStore((s) => s.clock);
  const weather = useSimulationStore((s) => s.weather);
  const tomorrowWeather = useSimulationStore((s) => s.tomorrowWeather);
  const overnightPassesRun = useSimulationStore((s) => s.overnightPassesRun);
  const chronicle = useSimulationStore((s) => s.chronicle);

  const getNearestSettlement = useWorldStore((s) => s.getNearestSettlement);
  const getCurrentReputationSummary = useWorldStore((s) => s.getCurrentReputationSummary);

  const rep = getCurrentReputationSummary();
  const filteredEntries = chronicle.filter((entry) => {
    if (filter === 'social') return entry.kind === 'social' || entry.kind === 'overnight';
    if (filter === 'world') return entry.kind !== 'social';
    return true;
  });

  return (
    <div className="flex flex-col gap-4" data-testid="chronicle-feed-modal">
      {/* Weather & Forecast + Standing Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-700/45 bg-[#141020] p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold tracking-wider text-amber-200 uppercase">
            <CloudSun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            Weather & Almanac
          </div>
          <p className="mt-1.5 text-amber-100">
            Today: <strong className="text-amber-300">{weather}</strong>
          </p>
          <p className="mt-0.5 text-amber-200/80">
            Tomorrow&apos;s Forecast: <strong className="text-sky-300">{tomorrowWeather}</strong>
          </p>
          <p className="mt-1 text-[11px] text-amber-200/65">
            Days Elapsed: {clock.totalDaysElapsed} · Overnight Passes: {overnightPassesRun}
          </p>
        </div>

        <div className="rounded-xl border border-amber-700/45 bg-[#141020] p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold tracking-wider text-amber-200 uppercase">
            <Crown className="h-4 w-4 text-violet-300" aria-hidden="true" />
            Reputation · {getNearestSettlement()}
          </div>
          <p className="mt-1.5 text-amber-100">
            Local: <strong className="text-emerald-300">{rep.settlementLabel}</strong> (
            {rep.settlementScore}) · Kingdom:{' '}
            <strong className="text-amber-300">{rep.kingdomLabel}</strong> ({rep.kingdomScore})
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
            {GUILD_TYPES.map((g) => (
              <span
                key={g}
                className="rounded border border-amber-800/45 bg-[#1c162b] px-2 py-0.5 text-amber-200/85"
              >
                {g}: {rep.guildScores[g]}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div role="group" aria-label="Feed filters" className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `All Entries (${chronicle.length})` },
            { id: 'social', label: 'Social Activity Feed' },
            { id: 'world', label: 'World & Calendar Log' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            aria-pressed={filter === tab.id}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              filter === tab.id
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                : 'border-amber-900/45 bg-[#141020] text-amber-200/70 hover:bg-amber-500/10'
            }`}
          >
            {tab.id === 'social' ? (
              <MessageSquareHeart className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Feed List */}
      <ul
        role="list"
        aria-live="polite"
        className="flex max-h-[45dvh] flex-col gap-2 overflow-y-auto pr-1 text-xs leading-relaxed"
      >
        {filteredEntries.length === 0 ? (
          <li className="rounded-xl border border-amber-900/40 bg-[#141020] px-4 py-3 text-amber-200/70">
            No entries in this category yet. Chat with villagers or rest overnight to watch the
            living chronicle grow.
          </li>
        ) : (
          filteredEntries.map((entry) => (
            <li
              key={entry.id}
              className={`rounded-xl border px-3.5 py-2.5 ${
                entry.kind === 'social'
                  ? 'border-emerald-700/45 bg-emerald-950/25'
                  : entry.kind === 'warning' || entry.kind === 'pass_out'
                    ? 'border-rose-700/45 bg-rose-950/25'
                    : 'border-amber-900/40 bg-[#141020]'
              }`}
            >
              <div className="mb-0.5 flex items-center justify-between font-mono text-[11px] text-amber-300/80">
                <span>{entry.timestamp}</span>
                <span className="uppercase">{entry.kind}</span>
              </div>
              <p className="text-amber-100/90">{entry.message}</p>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export default ChronicleFeedModal;
