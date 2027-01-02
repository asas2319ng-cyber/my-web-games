import { describe, expect, it } from 'vitest';
import {
  CoreEventMap,
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  EventBus,
  LateWarningPayload,
  OvernightPassPayload,
  REAL_SECONDS_PER_10_GAME_MINUTES,
  SimulationClock,
} from '@/core';

describe('SimulationClock', () => {
  it('initializes at Day 1/28 Spring Year 1, 06:00, RUNNING at fixed 1x pace', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus);
    const snap = clock.getSnapshot();

    expect(snap.day).toBe(1);
    expect(snap.daysPerSeason).toBe(28);
    expect(snap.season).toBe('Spring');
    expect(snap.year).toBe(1);
    expect(snap.totalDaysElapsed).toBe(0);
    expect(snap.formattedTime).toBe('06:00');
    expect(snap.status).toBe('RUNNING');
  });

  it('advances 10 in-game minutes per 7 real seconds and respects PAUSED state', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus);

    clock.advanceRealTime(REAL_SECONDS_PER_10_GAME_MINUTES);
    expect(clock.getSnapshot().formattedTime).toBe('06:10');

    clock.pause('tab_hidden');
    expect(clock.getStatus()).toBe('PAUSED');
    clock.advanceRealTime(REAL_SECONDS_PER_10_GAME_MINUTES * 5);
    expect(clock.getSnapshot().formattedTime).toBe('06:10');

    clock.resume('user');
    clock.advanceRealTime(REAL_SECONDS_PER_10_GAME_MINUTES * 2);
    expect(clock.getSnapshot().formattedTime).toBe('06:30');
  });

  it('rolls Day 28 -> Day 1 of the next season across Spring, Summer, Autumn', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus, {
      initialDay: DAYS_PER_SEASON,
      initialSeason: 'Spring',
      initialYear: 1,
    });

    const summerDay1 = clock.requestSleepTransition();
    expect(summerDay1.day).toBe(1);
    expect(summerDay1.season).toBe('Summer');
    expect(summerDay1.year).toBe(1);
    expect(summerDay1.formattedTime).toBe('06:00');
    expect(summerDay1.totalDaysElapsed).toBe(1);

    for (let i = 0; i < DAYS_PER_SEASON; i += 1) {
      clock.advanceDayHeadless();
    }
    expect(clock.getSnapshot().season).toBe('Autumn');
    expect(clock.getSnapshot().day).toBe(1);
    expect(clock.getSnapshot().year).toBe(1);
  });

  it('rolls Winter Day 28 -> Spring Day 1 of the next year and spans 112 days per year', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus, {
      initialDay: 28,
      initialSeason: 'Winter',
      initialYear: 1,
    });

    const overnightEvents: OvernightPassPayload[] = [];
    const wakeTimes: string[] = [];
    bus.on('ON_OVERNIGHT_PASS', (payload) => overnightEvents.push(payload));
    bus.on('ON_MORNING_WAKE', ({ clock: wakeClock }) => wakeTimes.push(wakeClock.formattedTime));

    const nextYear = clock.requestSleepTransition();
    expect(nextYear.day).toBe(1);
    expect(nextYear.season).toBe('Spring');
    expect(nextYear.year).toBe(2);
    expect(nextYear.formattedTime).toBe('06:00');
    expect(overnightEvents).toHaveLength(1);
    expect(overnightEvents[0]).toMatchObject({
      fromDay: 28,
      fromSeason: 'Winter',
      fromYear: 1,
      toDay: 1,
      toSeason: 'Spring',
      toYear: 2,
      reason: 'sleep',
    });
    expect(wakeTimes).toEqual(['06:00']);

    // Verify 112 days = exactly 1 full year
    const fullYearClock = new SimulationClock(new EventBus<CoreEventMap>());
    for (let i = 0; i < DAYS_PER_YEAR; i += 1) {
      fullYearClock.advanceDayHeadless();
    }
    const year2Start = fullYearClock.getSnapshot();
    expect(year2Start.year).toBe(2);
    expect(year2Start.season).toBe('Spring');
    expect(year2Start.day).toBe(1);
    expect(year2Start.totalDaysElapsed).toBe(112);
  });

  it('emits ON_LATE_WARNING at 00:00 and 01:00 and ON_PASS_OUT at 02:00 followed by overnight wake at 06:00', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus);

    const warnings: LateWarningPayload[] = [];
    const eventOrder: string[] = [];

    bus.on('ON_LATE_WARNING', (payload) => {
      warnings.push(payload);
      eventOrder.push(`WARN:${payload.formattedTime}`);
    });
    bus.on('ON_PASS_OUT', ({ clock: passOutClock }) => {
      eventOrder.push(`PASS_OUT:${passOutClock.formattedTime}`);
    });
    bus.on('ON_OVERNIGHT_PASS', ({ reason }) => {
      eventOrder.push(`OVERNIGHT:${reason}`);
    });
    bus.on('ON_MORNING_WAKE', ({ clock: wakeClock, reason }) => {
      eventOrder.push(`WAKE:${wakeClock.formattedTime}:${reason}`);
    });

    // Advance from 06:00 to 02:00 (20 in-game hours = 1200 game minutes = 840 real seconds)
    // Step in small 7-second chunks (10 game minutes each) to test real ticking behavior
    for (let i = 0; i < 120; i += 1) {
      clock.advanceRealTime(REAL_SECONDS_PER_10_GAME_MINUTES);
    }

    expect(warnings).toHaveLength(2);
    expect(warnings[0]?.hour).toBe(0);
    expect(warnings[0]?.formattedTime).toBe('00:00');
    expect(warnings[1]?.hour).toBe(1);
    expect(warnings[1]?.formattedTime).toBe('01:00');

    expect(eventOrder).toEqual([
      'WARN:00:00',
      'WARN:01:00',
      'PASS_OUT:02:00',
      'OVERNIGHT:pass_out',
      'WAKE:06:00:pass_out',
    ]);

    const afterPassOut = clock.getSnapshot();
    expect(afterPassOut.day).toBe(2);
    expect(afterPassOut.season).toBe('Spring');
    expect(afterPassOut.year).toBe(1);
    expect(afterPassOut.formattedTime).toBe('06:00');
    expect(afterPassOut.totalDaysElapsed).toBe(1);
  });

  it('serializes and restores clock state cleanly', () => {
    const bus = new EventBus<CoreEventMap>();
    const clock = new SimulationClock(bus, {
      initialDay: 14,
      initialSeason: 'Autumn',
      initialYear: 3,
      initialMinuteOfDay: 23 * 60 + 50, // 23:50
    });
    clock.advanceRealTime(REAL_SECONDS_PER_10_GAME_MINUTES); // hits 00:00 warning
    const saved = clock.getState();

    const restored = new SimulationClock(new EventBus<CoreEventMap>());
    restored.restoreState(saved);
    expect(restored.getState()).toEqual(saved);
    expect(restored.getSnapshot().formattedTime).toBe('00:00');
  });
});
