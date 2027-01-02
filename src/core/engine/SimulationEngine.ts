import {
  ClockSnapshot,
  CoreEventMap,
  OvernightPassPayload,
  SimulationClock,
  SimulationClockOptions,
} from '@/core/clock/SimulationClock';
import { EventBus, Unsubscribe } from '@/core/events/EventBus';
import { SeededRNG } from '@/core/random/SeededRNG';

export interface TickContext {
  readonly deltaRealSeconds: number;
  readonly clock: ClockSnapshot;
  readonly rng: SeededRNG;
  readonly events: EventBus<CoreEventMap>;
}

export interface OvernightContext {
  readonly transition: OvernightPassPayload;
  readonly rng: SeededRNG;
  readonly events: EventBus<CoreEventMap>;
}

export interface TickSystem {
  readonly id: string;
  readonly priority?: number;
  onTick(context: TickContext): void;
}

export interface OvernightSystem {
  readonly id: string;
  readonly priority?: number;
  onOvernight(context: OvernightContext): void;
}

export interface SimulationEngineOptions {
  readonly seed: string | number;
  readonly clock?: SimulationClockOptions;
}

function sortByPriority<T extends { readonly priority?: number }>(systems: readonly T[]): T[] {
  return [...systems].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
}

/**
 * Headless core simulation orchestrator.
 * Coordinates fixed 1x daytime tick systems and sleep-cycle overnight systems
 * with zero React, DOM, or Canvas dependencies.
 */
export class SimulationEngine {
  readonly rng: SeededRNG;
  readonly events: EventBus<CoreEventMap>;
  readonly clock: SimulationClock;

  private readonly tickSystems = new Map<string, TickSystem>();
  private readonly overnightSystems = new Map<string, OvernightSystem>();
  private sortedTickSystems: TickSystem[] = [];
  private sortedOvernightSystems: OvernightSystem[] = [];
  private readonly unsubscribeOvernight: Unsubscribe;

  constructor(options: SimulationEngineOptions) {
    this.rng = new SeededRNG(options.seed);
    this.events = new EventBus<CoreEventMap>();
    this.clock = new SimulationClock(this.events, options.clock);

    // Subscribe directly to ON_OVERNIGHT_PASS so overnight systems complete before ON_MORNING_WAKE
    this.unsubscribeOvernight = this.events.on('ON_OVERNIGHT_PASS', (transition) => {
      this.runOvernightSystems(transition);
    });
  }

  registerTickSystem(system: TickSystem): Unsubscribe {
    if (this.tickSystems.has(system.id)) {
      throw new Error(`TickSystem "${system.id}" is already registered.`);
    }
    this.tickSystems.set(system.id, system);
    this.sortedTickSystems = sortByPriority(Array.from(this.tickSystems.values()));

    return () => {
      this.tickSystems.delete(system.id);
      this.sortedTickSystems = sortByPriority(Array.from(this.tickSystems.values()));
    };
  }

  registerOvernightSystem(system: OvernightSystem): Unsubscribe {
    if (this.overnightSystems.has(system.id)) {
      throw new Error(`OvernightSystem "${system.id}" is already registered.`);
    }
    this.overnightSystems.set(system.id, system);
    this.sortedOvernightSystems = sortByPriority(Array.from(this.overnightSystems.values()));

    return () => {
      this.overnightSystems.delete(system.id);
      this.sortedOvernightSystems = sortByPriority(Array.from(this.overnightSystems.values()));
    };
  }

  /**
   * Steps daytime simulation by deltaRealSeconds at fixed 1x pace.
   * No-op while clock is PAUSED.
   */
  step(deltaRealSeconds: number): void {
    if (this.clock.getStatus() !== 'RUNNING') {
      return;
    }
    if (!Number.isFinite(deltaRealSeconds) || deltaRealSeconds <= 0) {
      return;
    }

    this.clock.advanceRealTime(deltaRealSeconds);

    const snapshot = this.clock.getSnapshot();
    const context: TickContext = {
      deltaRealSeconds,
      clock: snapshot,
      rng: this.rng,
      events: this.events,
    };

    for (const system of this.sortedTickSystems) {
      system.onTick(context);
    }
  }

  requestSleepTransition(): ClockSnapshot {
    return this.clock.requestSleepTransition();
  }

  /** Test-only headless day advancement (never expose in UI). */
  advanceDayHeadless(): ClockSnapshot {
    return this.clock.advanceDayHeadless();
  }

  pause(reason = 'user'): void {
    this.clock.pause(reason);
  }

  resume(reason = 'user'): void {
    this.clock.resume(reason);
  }

  dispose(): void {
    this.unsubscribeOvernight();
    this.tickSystems.clear();
    this.overnightSystems.clear();
    this.sortedTickSystems = [];
    this.sortedOvernightSystems = [];
    this.events.clear();
  }

  private runOvernightSystems(transition: OvernightPassPayload): void {
    const overnightRng = this.rng.fork(`overnight:${transition.totalDaysElapsed}`);
    const context: OvernightContext = {
      transition,
      rng: overnightRng,
      events: this.events,
    };

    for (const system of this.sortedOvernightSystems) {
      system.onOvernight(context);
    }
  }
}
