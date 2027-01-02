import { describe, expect, it } from 'vitest';
import {
  SimulationEngine,
  createDungeonId,
  createFactionId,
  createGrimoireId,
  createGuildId,
  createItemId,
  createNpcId,
  createQuestId,
  createRegionId,
  createSettlementId,
  createSpellId,
  createWorldId,
  createAnimalId,
} from '@/core';

describe('SimulationEngine and Branded IDs', () => {
  it('runs registered TickSystems in priority order only while RUNNING', () => {
    const engine = new SimulationEngine({ seed: 'engine-tick-test' });
    const log: string[] = [];

    engine.registerTickSystem({
      id: 'late-system',
      priority: 20,
      onTick: () => log.push('late'),
    });
    engine.registerTickSystem({
      id: 'early-system',
      priority: 5,
      onTick: () => log.push('early'),
    });

    engine.step(1);
    expect(log).toEqual(['early', 'late']);

    engine.pause('user');
    engine.step(5);
    expect(log).toEqual(['early', 'late']);

    engine.resume('user');
    engine.step(1);
    expect(log).toEqual(['early', 'late', 'early', 'late']);

    engine.dispose();
  });

  it('runs OvernightSystems in priority order strictly before ON_MORNING_WAKE with deterministic RNG', () => {
    const engineA = new SimulationEngine({ seed: 'overnight-determinism' });
    const engineB = new SimulationEngine({ seed: 'overnight-determinism' });

    const orderA: string[] = [];
    const rollsA: number[] = [];
    const rollsB: number[] = [];

    engineA.registerOvernightSystem({
      id: 'economy',
      priority: 20,
      onOvernight: ({ rng }) => {
        orderA.push('economy');
        rollsA.push(rng.nextInt(1, 1000));
      },
    });
    engineA.registerOvernightSystem({
      id: 'crops',
      priority: 10,
      onOvernight: ({ rng }) => {
        orderA.push('crops');
        rollsA.push(rng.nextInt(1, 1000));
      },
    });
    engineA.events.on('ON_MORNING_WAKE', () => {
      orderA.push('morning_wake');
    });

    engineB.registerOvernightSystem({
      id: 'economy',
      priority: 20,
      onOvernight: ({ rng }) => {
        rollsB.push(rng.nextInt(1, 1000));
      },
    });
    engineB.registerOvernightSystem({
      id: 'crops',
      priority: 10,
      onOvernight: ({ rng }) => {
        rollsB.push(rng.nextInt(1, 1000));
      },
    });

    engineA.requestSleepTransition();
    engineB.requestSleepTransition();

    expect(orderA).toEqual(['crops', 'economy', 'morning_wake']);
    expect(rollsA).toEqual(rollsB);

    engineA.dispose();
    engineB.dispose();
  });

  it('constructs all 12 branded IDs and rejects empty values', () => {
    expect(createWorldId('w1')).toBe('w1');
    expect(createRegionId('r1')).toBe('r1');
    expect(createSettlementId('s1')).toBe('s1');
    expect(createNpcId('n1')).toBe('n1');
    expect(createItemId('i1')).toBe('i1');
    expect(createSpellId('sp1')).toBe('sp1');
    expect(createGrimoireId('gr1')).toBe('gr1');
    expect(createDungeonId('d1')).toBe('d1');
    expect(createGuildId('g1')).toBe('g1');
    expect(createQuestId('q1')).toBe('q1');
    expect(createAnimalId('a1')).toBe('a1');
    expect(createFactionId('f1')).toBe('f1');

    expect(() => createWorldId('   ')).toThrow();
    expect(() => createNpcId('')).toThrow();
  });
});
