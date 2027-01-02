import { create } from 'zustand';
import {
  ClockSnapshot,
  ClockStatus,
  Season,
  SimulationEngine,
  createWorldId,
} from '@/core';

export interface ChronicleEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly kind: 'overnight' | 'morning' | 'warning' | 'pass_out' | 'status' | 'world';
  readonly message: string;
}

const SEASONAL_WEATHER_POOL: Record<Season, readonly string[]> = {
  Spring: ['Gentle Blossom Breeze', 'Sunlit Dew Morning', 'Soft Petal Drizzle'],
  Summer: ['Golden Clear Sky', 'Warm Meadow Sun', 'Distant Thunderheads'],
  Autumn: ['Crisp Amber Wind', 'Misty Orchard Dawn', 'Falling Maple Leaves'],
  Winter: ['Quiet Frost Morning', 'Silver Snow Flurries', 'Starlit Chill'],
};

const MAX_CHRONICLE_ENTRIES = 16;

export interface SimulationStoreState {
  readonly worldId: string;
  readonly seed: string;
  readonly clock: ClockSnapshot;
  readonly weather: string;
  readonly overnightPassesRun: number;
  readonly lastPauseReason: string | null;
  readonly chronicle: readonly ChronicleEntry[];
  readonly stepFrame: (deltaRealSeconds: number) => void;
  readonly togglePause: () => void;
  readonly pauseForTabHide: () => void;
  readonly sleepToNextMorning: () => void;
  readonly logWorldEvent: (message: string) => void;
}

function createBootstrappedEngine(seed: string): SimulationEngine {
  return new SimulationEngine({
    seed,
    clock: {
      initialDay: 1,
      initialSeason: 'Spring',
      initialYear: 1,
      initialStatus: 'RUNNING',
    },
  });
}

const INITIAL_SEED = 'living-world-v3-hearth';
const engine = createBootstrappedEngine(INITIAL_SEED);
const worldId = createWorldId('world:hearthvale-v3');

export function getSimulationEngine(): SimulationEngine {
  return engine;
}

let nextEntryId = 1;

function appendEntry(
  list: readonly ChronicleEntry[],
  entry: Omit<ChronicleEntry, 'id'>
): readonly ChronicleEntry[] {
  const created: ChronicleEntry = { id: nextEntryId, ...entry };
  nextEntryId += 1;
  return [created, ...list].slice(0, MAX_CHRONICLE_ENTRIES);
}

export const useSimulationStore = create<SimulationStoreState>((set, get) => {
  // Register a deterministic Overnight System to prove the sleep-cycle pipeline end-to-end
  engine.registerOvernightSystem({
    id: 'meadow-weather-forecast',
    priority: 10,
    onOvernight: ({ transition, rng }) => {
      const nextWeather = rng.pick(SEASONAL_WEATHER_POOL[transition.toSeason]);
      set((state) => ({
        weather: nextWeather,
        overnightPassesRun: state.overnightPassesRun + 1,
        chronicle: appendEntry(state.chronicle, {
          timestamp: `Y${transition.toYear} ${transition.toSeason} D${transition.toDay}`,
          kind: 'overnight',
          message: `Overnight pass completed (${transition.reason}): forecast set to ${nextWeather}.`,
        }),
      }));
    },
  });

  engine.events.on('ON_LATE_WARNING', ({ formattedTime, clock }) => {
    set((state) => ({
      clock,
      chronicle: appendEntry(state.chronicle, {
        timestamp: `Y${clock.year} ${clock.season} D${clock.day} ${formattedTime}`,
        kind: 'warning',
        message: `It is ${formattedTime} — the lantern grows dim. Head to bed before 02:00.`,
      }),
    }));
  });

  engine.events.on('ON_PASS_OUT', ({ clock }) => {
    set((state) => ({
      clock,
      chronicle: appendEntry(state.chronicle, {
        timestamp: `Y${clock.year} ${clock.season} D${clock.day} 02:00`,
        kind: 'pass_out',
        message: 'Exhaustion struck at 02:00! Carried home safely for overnight recovery.',
      }),
    }));
  });

  engine.events.on('ON_MORNING_WAKE', ({ clock, reason }) => {
    set((state) => ({
      clock,
      chronicle: appendEntry(state.chronicle, {
        timestamp: `Y${clock.year} ${clock.season} D${clock.day} ${clock.formattedTime}`,
        kind: 'morning',
        message:
          reason === 'pass_out'
            ? `Woke up groggy at 06:00 on Day ${clock.day} of ${clock.season}. Morning autosave ready.`
            : `Good morning! Day ${clock.day}/${clock.daysPerSeason}, ${clock.season} Year ${clock.year} begins.`,
      }),
    }));
  });

  engine.events.on('ON_CLOCK_STATUS_CHANGE', ({ status, reason }) => {
    const nextStatus: ClockStatus = status;
    set((state) => ({
      clock: engine.clock.getSnapshot(),
      lastPauseReason: nextStatus === 'PAUSED' ? reason : null,
      chronicle: appendEntry(state.chronicle, {
        timestamp: `Y${state.clock.year} ${state.clock.season} D${state.clock.day} ${state.clock.formattedTime}`,
        kind: 'status',
        message:
          nextStatus === 'PAUSED'
            ? reason === 'tab_hidden'
              ? 'Auto-paused safely because the tab or device screen was hidden.'
              : 'Simulation paused.'
            : 'Simulation resumed at fixed 1x pace.',
      }),
    }));
  });

  const initialClock = engine.clock.getSnapshot();
  const initialWeather = engine.rng.fork('initial-weather').pick(SEASONAL_WEATHER_POOL.Spring);

  return {
    worldId,
    seed: INITIAL_SEED,
    clock: initialClock,
    weather: initialWeather,
    overnightPassesRun: 0,
    lastPauseReason: null,
    chronicle: [
      {
        id: 0,
        timestamp: `Y1 Spring D1 06:00`,
        kind: 'morning',
        message: `Welcome to Living World (${worldId}). Fixed 1x pace active.`,
      },
    ],
    stepFrame: (deltaRealSeconds: number) => {
      if (get().clock.status !== 'RUNNING') {
        return;
      }
      engine.step(deltaRealSeconds);
      const nextSnapshot = engine.clock.getSnapshot();
      const prev = get().clock;
      if (
        nextSnapshot.formattedTime !== prev.formattedTime ||
        nextSnapshot.day !== prev.day ||
        nextSnapshot.season !== prev.season ||
        nextSnapshot.year !== prev.year ||
        nextSnapshot.status !== prev.status
      ) {
        set({ clock: nextSnapshot });
      }
    },
    togglePause: () => {
      if (engine.clock.getStatus() === 'RUNNING') {
        engine.pause('user');
      } else {
        engine.resume('user');
      }
    },
    pauseForTabHide: () => {
      if (engine.clock.getStatus() === 'RUNNING') {
        engine.pause('tab_hidden');
      }
    },
    sleepToNextMorning: () => {
      engine.requestSleepTransition();
    },
    logWorldEvent: (message: string) => {
      set((state) => ({
        chronicle: appendEntry(state.chronicle, {
          timestamp: `Y${state.clock.year} ${state.clock.season} D${state.clock.day} ${state.clock.formattedTime}`,
          kind: 'world',
          message,
        }),
      }));
    },
  };
});
