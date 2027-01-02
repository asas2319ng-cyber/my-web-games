import { create } from 'zustand';
import {
  ClockSnapshot,
  ClockState,
  ClockStatus,
  Season,
  SimulationEngine,
  createWorldId,
} from '@/core';

export interface ChronicleEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly kind:
    | 'overnight'
    | 'morning'
    | 'warning'
    | 'pass_out'
    | 'status'
    | 'world'
    | 'social';
  readonly message: string;
}

const SEASONAL_WEATHER_POOL: Record<Season, readonly string[]> = {
  Spring: ['Gentle Blossom Breeze', 'Sunlit Dew Morning', 'Soft Petal Drizzle'],
  Summer: ['Golden Clear Sky', 'Warm Meadow Sun', 'Distant Thunderheads'],
  Autumn: ['Crisp Amber Wind', 'Misty Orchard Dawn', 'Falling Maple Leaves'],
  Winter: ['Quiet Frost Morning', 'Silver Snow Flurries', 'Starlit Chill'],
};

const MAX_CHRONICLE_ENTRIES = 48;

export interface SimulationStoreState {
  readonly worldId: string;
  readonly seed: string;
  readonly clock: ClockSnapshot;
  readonly weather: string;
  readonly tomorrowWeather: string;
  readonly overnightPassesRun: number;
  readonly lastPauseReason: string | null;
  readonly chronicle: readonly ChronicleEntry[];
  readonly stepFrame: (deltaRealSeconds: number) => void;
  readonly togglePause: () => void;
  readonly pauseForTabHide: () => void;
  readonly pauseForDialogue: () => void;
  readonly resumeFromDialogue: () => void;
  readonly pauseForModal: () => void;
  readonly resumeFromModal: () => void;
  readonly syncRegionalWeather: (todayDisplay: string, tomorrowDisplay: string) => void;
  readonly sleepToNextMorning: () => void;
  readonly restoreClockState: (state: ClockState) => void;
  readonly logWorldEvent: (message: string) => void;
  readonly logSocialEvent: (message: string) => void;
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
let shouldResumeAfterDialogue = false;
let shouldResumeAfterModal = false;

function appendEntry(
  list: readonly ChronicleEntry[],
  entry: Omit<ChronicleEntry, 'id'>
): readonly ChronicleEntry[] {
  const created: ChronicleEntry = { id: nextEntryId, ...entry };
  nextEntryId += 1;
  return [created, ...list].slice(0, MAX_CHRONICLE_ENTRIES);
}

export const useSimulationStore = create<SimulationStoreState>((set, get) => {
  // Overnight Pass Counter (authoritative regional weather is driven by Phase 6 WeatherSystem)
  engine.registerOvernightSystem({
    id: 'meadow-weather-forecast',
    priority: 5,
    onOvernight: ({ transition }) => {
      set((state) => ({
        overnightPassesRun: state.overnightPassesRun + 1,
        chronicle: appendEntry(state.chronicle, {
          timestamp: `Y${transition.toYear} ${transition.toSeason} D${transition.toDay}`,
          kind: 'overnight',
          message: `Overnight pass (${transition.reason}): advancing 28-day calendar to Day ${transition.toDay}/28, ${transition.toSeason} Year ${transition.toYear}.`,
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
    // Do not clutter chronicle on routine dialogue or panel modal auto-pause/resume
    if (reason === 'dialogue' || reason === 'modal') {
      set({
        clock: engine.clock.getSnapshot(),
        lastPauseReason: nextStatus === 'PAUSED' ? reason : null,
      });
      return;
    }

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
  const weatherRng = engine.rng.fork('initial-weather');
  const initialWeather = weatherRng.pick(SEASONAL_WEATHER_POOL.Spring);
  const initialTomorrowWeather = weatherRng.pick(SEASONAL_WEATHER_POOL.Spring);

  return {
    worldId,
    seed: INITIAL_SEED,
    clock: initialClock,
    weather: initialWeather,
    tomorrowWeather: initialTomorrowWeather,
    overnightPassesRun: 0,
    lastPauseReason: null,
    chronicle: [
      {
        id: 0,
        timestamp: `Y1 Spring D1 06:00`,
        kind: 'morning',
        message: `Welcome to Living World (${worldId}). Fixed 1x pace active — tap any villager to meet them.`,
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
      shouldResumeAfterDialogue = false;
      shouldResumeAfterModal = false;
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
    pauseForDialogue: () => {
      if (engine.clock.getStatus() === 'RUNNING') {
        shouldResumeAfterDialogue = true;
        engine.pause('dialogue');
      } else {
        shouldResumeAfterDialogue = false;
      }
    },
    resumeFromDialogue: () => {
      if (shouldResumeAfterDialogue && engine.clock.getStatus() === 'PAUSED') {
        shouldResumeAfterDialogue = false;
        engine.resume('dialogue');
      } else {
        shouldResumeAfterDialogue = false;
      }
    },
    pauseForModal: () => {
      if (engine.clock.getStatus() === 'RUNNING') {
        shouldResumeAfterModal = true;
        engine.pause('modal');
      } else {
        shouldResumeAfterModal = false;
      }
    },
    resumeFromModal: () => {
      if (shouldResumeAfterModal && engine.clock.getStatus() === 'PAUSED') {
        shouldResumeAfterModal = false;
        engine.resume('modal');
      } else {
        shouldResumeAfterModal = false;
      }
    },
    syncRegionalWeather: (todayDisplay: string, tomorrowDisplay: string) => {
      set((state) =>
        state.weather === todayDisplay && state.tomorrowWeather === tomorrowDisplay
          ? state
          : {
              weather: todayDisplay,
              tomorrowWeather: tomorrowDisplay,
            }
      );
    },
    sleepToNextMorning: () => {
      engine.requestSleepTransition();
    },
    restoreClockState: (clockState: ClockState) => {
      engine.clock.restoreState(clockState);
      set({ clock: engine.clock.getSnapshot() });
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
    logSocialEvent: (message: string) => {
      set((state) => ({
        chronicle: appendEntry(state.chronicle, {
          timestamp: `Y${state.clock.year} ${state.clock.season} D${state.clock.day} ${state.clock.formattedTime}`,
          kind: 'social',
          message,
        }),
      }));
    },
  };
});
