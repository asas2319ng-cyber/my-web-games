import { describe, expect, it } from 'vitest';
import { SeededRNG } from '@/core';

describe('SeededRNG', () => {
  it('produces identical deterministic sequences for identical string and numeric seeds', () => {
    const rngA = new SeededRNG('living-world-seed-42');
    const rngB = new SeededRNG('living-world-seed-42');

    const seqA = Array.from({ length: 20 }, () => rngA.nextFloat());
    const seqB = Array.from({ length: 20 }, () => rngB.nextFloat());
    expect(seqA).toEqual(seqB);

    const numA = new SeededRNG(123456789);
    const numB = new SeededRNG(123456789);
    expect(Array.from({ length: 15 }, () => numA.nextInt(1, 100))).toEqual(
      Array.from({ length: 15 }, () => numB.nextInt(1, 100))
    );
  });

  it('produces different sequences for different seeds', () => {
    const rngA = new SeededRNG('alpha-realm');
    const rngB = new SeededRNG('beta-realm');
    const seqA = Array.from({ length: 10 }, () => rngA.nextUint32());
    const seqB = Array.from({ length: 10 }, () => rngB.nextUint32());
    expect(seqA).not.toEqual(seqB);
  });

  it('keeps nextFloat in [0, 1) and nextInt within inclusive [min, max]', () => {
    const rng = new SeededRNG('bounds-check');
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const f = rng.nextFloat();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);

      const n = rng.nextInt(-2, 3);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(-2);
      expect(n).toBeLessThanOrEqual(3);
      seen.add(n);
    }
    expect(seen.has(-2)).toBe(true);
    expect(seen.has(3)).toBe(true);
  });

  it('supports pick and weightedPick deterministically', () => {
    const items = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
    const rngA = new SeededRNG('pick-test');
    const rngB = new SeededRNG('pick-test');

    expect(Array.from({ length: 12 }, () => rngA.pick(items))).toEqual(
      Array.from({ length: 12 }, () => rngB.pick(items))
    );

    const weighted = [
      { item: 'common', weight: 90 },
      { item: 'mythic', weight: 10 },
    ] as const;

    let commonCount = 0;
    let mythicCount = 0;
    for (let i = 0; i < 1000; i += 1) {
      const picked = rngA.weightedPick(weighted);
      if (picked === 'common') commonCount += 1;
      else mythicCount += 1;
    }
    expect(commonCount).toBeGreaterThan(800);
    expect(mythicCount).toBeGreaterThan(40);
  });

  it('forks independent deterministic streams without mutating parent state', () => {
    const parentA = new SeededRNG('world-root');
    const parentB = new SeededRNG('world-root');

    const weatherChildA = parentA.fork('weather');
    const dungeonChildA = parentA.fork('dungeon');
    const weatherChildB = parentB.fork('weather');

    // Parent stream remains untouched after forking
    expect(parentA.nextUint32()).toBe(parentB.nextUint32());

    // Identical salt yields identical child stream; distinct salts diverge
    const weatherSeqA = Array.from({ length: 10 }, () => weatherChildA.nextUint32());
    const weatherSeqB = Array.from({ length: 10 }, () => weatherChildB.nextUint32());
    const dungeonSeq = Array.from({ length: 10 }, () => dungeonChildA.nextUint32());

    expect(weatherSeqA).toEqual(weatherSeqB);
    expect(weatherSeqA).not.toEqual(dungeonSeq);
  });

  it('serializes and restores exact RNG state', () => {
    const original = new SeededRNG('save-load-test');
    for (let i = 0; i < 25; i += 1) {
      original.nextFloat();
    }

    const savedState = original.getState();
    const expectedTail = Array.from({ length: 15 }, () => original.nextUint32());

    const restored = SeededRNG.fromState(savedState);
    const restoredTail = Array.from({ length: 15 }, () => restored.nextUint32());
    expect(restoredTail).toEqual(expectedTail);

    const reused = new SeededRNG('completely-different');
    reused.restoreState(savedState);
    expect(Array.from({ length: 15 }, () => reused.nextUint32())).toEqual(expectedTail);
  });
});
