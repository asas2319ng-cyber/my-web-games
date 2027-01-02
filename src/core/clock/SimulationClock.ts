import { z } from 'zod';
import { EventBus } from '@/core/events/EventBus';

export const DAYS_PER_SEASON = 28;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = (typeof SEASONS)[number];

export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length; // 112 days/year
export const DAY_START_MINUTE = 6 * 60; // 06:00 (360)
export const MIDNIGHT_WARNING_MINUTE = 24 * 60; // 00:00 (1440)
export const ONE_AM_WARNING_MINUTE = 25 * 60; // 01:00 (1500)
export const PASS_OUT_MINUTE = 26 * 60; // 02:00 (1560)

/** Fixed 1x pace: 10 in-game minutes every 7 real seconds. */
export const IN_GAME_MINUTES_PER_10_STEP = 10;
export const REAL_SECONDS_PER_10_GAME_MINUTES = 7;
export const GAME_MINUTES_PER_REAL_SECOND =
  IN_GAME_MINUTES_PER_10_STEP / REAL_SECONDS_PER_10_GAME_MINUTES;

const THRESHOLD_EPSILON = 1e-9;

export type ClockStatus = 'RUNNING' | 'PAUSED';
export type SleepTransitionReason = 'sleep' | 'pass_out' | 'headless';

export const ClockStateSchema = z.object({
  day: z.number().int().min(1).max(DAYS_PER_SEASON),
  season: z.enum(SEASONS),
  year: z.number().int().min(1),
  totalDaysElapsed: z.number().int().min(0),
  minuteOfDay: z.number().min(DAY_START_MINUTE).max(PASS_OUT_MINUTE),
  status: z.enum(['RUNNING', 'PAUSED']),
  warnedMidnight: z.boolean(),
  warnedOneAm: z.boolean(),
});

export type ClockState = z.infer<typeof ClockStateSchema>;

export interface ClockSnapshot {
  readonly day: number;
  readonly daysPerSeason: number;
  readonly season: Season;
  readonly year: number;
  readonly totalDaysElapsed: number;
  readonly minuteOfDay: number;
  readonly formattedTime: string;
  readonly status: ClockStatus;
  readonly dayProgress: number;
}

export interface ClockTickPayload {
  readonly deltaRealSeconds: number;
  readonly deltaGameMinutes: number;
  readonly clock: ClockSnapshot;
}

export interface LateWarningPayload {
  readonly hour: 0 | 1;
  readonly formattedTime: '00:00' | '01:00';
  readonly clock: ClockSnapshot;
}

export interface PassOutPayload {
  readonly clock: ClockSnapshot;
}

export interface OvernightPassPayload {
  readonly fromDay: number;
  readonly fromSeason: Season;
  readonly fromYear: number;
  readonly toDay: number;
  readonly toSeason: Season;
  readonly toYear: number;
  readonly totalDaysElapsed: number;
  readonly reason: SleepTransitionReason;
}

export interface MorningWakePayload {
  readonly clock: ClockSnapshot;
  readonly reason: SleepTransitionReason;
}

export interface ClockStatusChangePayload {
  readonly status: ClockStatus;
  readonly reason: string;
}

export interface CoreEventMap {
  ON_CLOCK_TICK: ClockTickPayload;
  ON_LATE_WARNING: LateWarningPayload;
  ON_PASS_OUT: PassOutPayload;
  ON_OVERNIGHT_PASS: OvernightPassPayload;
  ON_MORNING_WAKE: MorningWakePayload;
  ON_CLOCK_STATUS_CHANGE: ClockStatusChangePayload;
}

export interface SimulationClockOptions {
  readonly initialDay?: number;
  readonly initialSeason?: Season;
  readonly initialYear?: number;
  readonly initialMinuteOfDay?: number;
  readonly initialStatus?: ClockStatus;
  readonly realSecondsPer10GameMinutes?: number;
}

export function formatMinuteOfDay(minuteOfDay: number): string {
  const wholeMinutes = Math.floor(minuteOfDay + THRESHOLD_EPSILON);
  const normalized = ((wholeMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function getNextCalendarDate(
  day: number,
  season: Season,
  year: number
): { day: number; season: Season; year: number } {
  if (day < DAYS_PER_SEASON) {
    return { day: day + 1, season, year };
  }

  const currentSeasonIndex = SEASONS.indexOf(season);
  const nextSeasonIndex = (currentSeasonIndex + 1) % SEASONS.length;
  const nextSeason = SEASONS[nextSeasonIndex] ?? 'Spring';
  const nextYear = nextSeasonIndex === 0 ? year + 1 : year;

  return {
    day: 1,
    season: nextSeason,
    year: nextYear,
  };
}

/**
 * Fixed 1x simulation clock with a 28-day seasonal calendar (112 days/year),
 * 06:00-02:00 daily loop, late-night warnings, 02:00 pass-out, and sleep-to-advance-day.
 * Intentionally has NO speed multiplier (only RUNNING and PAUSED states).
 */
export class SimulationClock {
  private readonly eventBus: EventBus<CoreEventMap>;
  private readonly gameMinutesPerRealSecond: number;

  private day: number;
  private season: Season;
  private year: number;
  private totalDaysElapsed: number;
  private minuteOfDay: number;
  private status: ClockStatus;
  private warnedMidnight: boolean;
  private warnedOneAm: boolean;

  constructor(eventBus: EventBus<CoreEventMap>, options: SimulationClockOptions = {}) {
    this.eventBus = eventBus;

    const secondsPer10Min =
      options.realSecondsPer10GameMinutes ?? REAL_SECONDS_PER_10_GAME_MINUTES;
    if (!Number.isFinite(secondsPer10Min) || secondsPer10Min <= 0) {
      throw new RangeError('realSecondsPer10GameMinutes must be a positive finite number.');
    }
    this.gameMinutesPerRealSecond = IN_GAME_MINUTES_PER_10_STEP / secondsPer10Min;

    const initialDay = options.initialDay ?? 1;
    if (!Number.isInteger(initialDay) || initialDay < 1 || initialDay > DAYS_PER_SEASON) {
      throw new RangeError(`initialDay must be an integer between 1 and ${DAYS_PER_SEASON}.`);
    }

    const initialYear = options.initialYear ?? 1;
    if (!Number.isInteger(initialYear) || initialYear < 1) {
      throw new RangeError('initialYear must be an integer >= 1.');
    }

    const initialMinute = options.initialMinuteOfDay ?? DAY_START_MINUTE;
    if (
      !Number.isFinite(initialMinute) ||
      initialMinute < DAY_START_MINUTE ||
      initialMinute > PASS_OUT_MINUTE
    ) {
      throw new RangeError(
        `initialMinuteOfDay must be within [${DAY_START_MINUTE}, ${PASS_OUT_MINUTE}].`
      );
    }

    this.day = initialDay;
    this.season = options.initialSeason ?? 'Spring';
    this.year = initialYear;
    this.totalDaysElapsed = 0;
    this.minuteOfDay = initialMinute;
    this.status = options.initialStatus ?? 'RUNNING';
    this.warnedMidnight = initialMinute >= MIDNIGHT_WARNING_MINUTE;
    this.warnedOneAm = initialMinute >= ONE_AM_WARNING_MINUTE;
  }

  getStatus(): ClockStatus {
    return this.status;
  }

  pause(reason = 'user'): void {
    if (this.status === 'PAUSED') {
      return;
    }
    this.status = 'PAUSED';
    this.eventBus.emit('ON_CLOCK_STATUS_CHANGE', { status: 'PAUSED', reason });
  }

  resume(reason = 'user'): void {
    if (this.status === 'RUNNING') {
      return;
    }
    this.status = 'RUNNING';
    this.eventBus.emit('ON_CLOCK_STATUS_CHANGE', { status: 'RUNNING', reason });
  }

  /**
   * Advances simulation time at fixed 1x pace when RUNNING.
   * Fires ON_LATE_WARNING at 00:00 and 01:00, and ON_PASS_OUT + overnight pass at 02:00.
   */
  advanceRealTime(deltaRealSeconds: number): void {
    if (this.status !== 'RUNNING') {
      return;
    }
    if (!Number.isFinite(deltaRealSeconds) || deltaRealSeconds <= 0) {
      return;
    }

    const deltaGameMinutes = deltaRealSeconds * this.gameMinutesPerRealSecond;
    const targetMinute = this.minuteOfDay + deltaGameMinutes;

    if (!this.warnedMidnight && targetMinute >= MIDNIGHT_WARNING_MINUTE - THRESHOLD_EPSILON) {
      this.warnedMidnight = true;
      this.minuteOfDay = MIDNIGHT_WARNING_MINUTE;
      this.eventBus.emit('ON_LATE_WARNING', {
        hour: 0,
        formattedTime: '00:00',
        clock: this.getSnapshot(),
      });
    }

    if (!this.warnedOneAm && targetMinute >= ONE_AM_WARNING_MINUTE - THRESHOLD_EPSILON) {
      this.warnedOneAm = true;
      this.minuteOfDay = ONE_AM_WARNING_MINUTE;
      this.eventBus.emit('ON_LATE_WARNING', {
        hour: 1,
        formattedTime: '01:00',
        clock: this.getSnapshot(),
      });
    }

    if (targetMinute >= PASS_OUT_MINUTE - THRESHOLD_EPSILON) {
      this.minuteOfDay = PASS_OUT_MINUTE;
      this.eventBus.emit('ON_PASS_OUT', { clock: this.getSnapshot() });
      this.performOvernightTransition('pass_out');
      return;
    }

    this.minuteOfDay = targetMinute;
    this.eventBus.emit('ON_CLOCK_TICK', {
      deltaRealSeconds,
      deltaGameMinutes,
      clock: this.getSnapshot(),
    });
  }

  /**
   * Transitions the world overnight to 06:00 of the next morning,
   * firing ON_OVERNIGHT_PASS followed by ON_MORNING_WAKE.
   */
  requestSleepTransition(): ClockSnapshot {
    return this.performOvernightTransition('sleep');
  }

  /**
   * Headless day-advance helper permitted ONLY inside Vitest / automated simulation suites.
   * Never expose as a speed-up button in playable UI.
   */
  advanceDayHeadless(): ClockSnapshot {
    return this.performOvernightTransition('headless');
  }

  getSnapshot(): ClockSnapshot {
    const daySpan = PASS_OUT_MINUTE - DAY_START_MINUTE;
    const progress = Math.min(1, Math.max(0, (this.minuteOfDay - DAY_START_MINUTE) / daySpan));

    return {
      day: this.day,
      daysPerSeason: DAYS_PER_SEASON,
      season: this.season,
      year: this.year,
      totalDaysElapsed: this.totalDaysElapsed,
      minuteOfDay: this.minuteOfDay,
      formattedTime: formatMinuteOfDay(this.minuteOfDay),
      status: this.status,
      dayProgress: progress,
    };
  }

  getState(): ClockState {
    return {
      day: this.day,
      season: this.season,
      year: this.year,
      totalDaysElapsed: this.totalDaysElapsed,
      minuteOfDay: this.minuteOfDay,
      status: this.status,
      warnedMidnight: this.warnedMidnight,
      warnedOneAm: this.warnedOneAm,
    };
  }

  restoreState(state: ClockState): void {
    const parsed = ClockStateSchema.parse(state);
    this.day = parsed.day;
    this.season = parsed.season;
    this.year = parsed.year;
    this.totalDaysElapsed = parsed.totalDaysElapsed;
    this.minuteOfDay = parsed.minuteOfDay;
    this.status = parsed.status;
    this.warnedMidnight = parsed.warnedMidnight;
    this.warnedOneAm = parsed.warnedOneAm;
  }

  private performOvernightTransition(reason: SleepTransitionReason): ClockSnapshot {
    const fromDay = this.day;
    const fromSeason = this.season;
    const fromYear = this.year;

    const nextDate = getNextCalendarDate(this.day, this.season, this.year);
    this.day = nextDate.day;
    this.season = nextDate.season;
    this.year = nextDate.year;
    this.totalDaysElapsed += 1;
    this.minuteOfDay = DAY_START_MINUTE;
    this.warnedMidnight = false;
    this.warnedOneAm = false;

    this.eventBus.emit('ON_OVERNIGHT_PASS', {
      fromDay,
      fromSeason,
      fromYear,
      toDay: this.day,
      toSeason: this.season,
      toYear: this.year,
      totalDaysElapsed: this.totalDaysElapsed,
      reason,
    });

    const morningSnapshot = this.getSnapshot();
    this.eventBus.emit('ON_MORNING_WAKE', {
      clock: morningSnapshot,
      reason,
    });

    return morningSnapshot;
  }
}
