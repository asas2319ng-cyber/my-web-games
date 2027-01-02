import { z } from 'zod';

export const RngStateSchema = z.object({
  s0: z.number().int().nonnegative(),
  s1: z.number().int().nonnegative(),
  s2: z.number().int().nonnegative(),
  s3: z.number().int().nonnegative(),
});

export type RngState = z.infer<typeof RngStateSchema>;

export interface WeightedEntry<T> {
  readonly item: T;
  readonly weight: number;
}

function hashSeedString(input: string): number {
  // FNV-1a 32-bit hash for deterministic string-to-uint32 conversion
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function splitMix32Next(seedRef: { value: number }): number {
  seedRef.value = (seedRef.value + 0x9e3779b9) >>> 0;
  let z = seedRef.value;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

function rotl32(value: number, shift: number): number {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

function seedToState(seed: string | number): RngState {
  const initialUint32 =
    typeof seed === 'number'
      ? Math.trunc(seed) >>> 0
      : hashSeedString(seed);

  const ref = { value: initialUint32 };
  const s0 = splitMix32Next(ref);
  const s1 = splitMix32Next(ref);
  const s2 = splitMix32Next(ref);
  const s3 = splitMix32Next(ref);

  if ((s0 | s1 | s2 | s3) === 0) {
    return { s0: 0x9e3779b9, s1: 0x243f6a88, s2: 0xb7e15162, s3: 0xdeadbeef };
  }
  return { s0, s1, s2, s3 };
}

/**
 * Deterministic Xoshiro128** PRNG for all Living World simulation systems.
 * Replaces Math.random() everywhere in core, world, and simulation layers.
 */
export class SeededRNG {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  constructor(seed: string | number) {
    const initial = seedToState(seed);
    this.s0 = initial.s0;
    this.s1 = initial.s1;
    this.s2 = initial.s2;
    this.s3 = initial.s3;
  }

  static fromState(state: RngState): SeededRNG {
    const rng = new SeededRNG(0);
    rng.restoreState(state);
    return rng;
  }

  nextUint32(): number {
    const result = Math.imul(rotl32(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;

    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;

    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl32(this.s3, 11);

    return result;
  }

  /** Returns a uniform float in [0, 1). */
  nextFloat(): number {
    return this.nextUint32() / 0x100000000;
  }

  /** Returns a uniform integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new RangeError(`nextInt bounds must be integers: received [${min}, ${max}].`);
    }
    if (min > max) {
      throw new RangeError(`nextInt min (${min}) cannot exceed max (${max}).`);
    }
    if (min === max) {
      return min;
    }
    const span = max - min + 1;
    return min + Math.floor(this.nextFloat() * span);
  }

  /** Picks one item uniformly from a non-empty readonly array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array.');
    }
    const index = this.nextInt(0, items.length - 1);
    const chosen = items[index];
    if (chosen === undefined) {
      throw new Error('Unexpected out-of-bounds pick.');
    }
    return chosen;
  }

  /** Picks one item proportionally to its positive weight. */
  weightedPick<T>(entries: readonly WeightedEntry<T>[]): T {
    if (entries.length === 0) {
      throw new Error('Cannot weightedPick from an empty array.');
    }

    let totalWeight = 0;
    for (const entry of entries) {
      if (!Number.isFinite(entry.weight) || entry.weight < 0) {
        throw new RangeError(`Weight must be a finite non-negative number: ${entry.weight}`);
      }
      totalWeight += entry.weight;
    }

    if (totalWeight <= 0) {
      throw new RangeError('Total weight must be greater than zero.');
    }

    const roll = this.nextFloat() * totalWeight;
    let cumulative = 0;
    for (const entry of entries) {
      cumulative += entry.weight;
      if (roll < cumulative) {
        return entry.item;
      }
    }

    const fallback = entries[entries.length - 1];
    if (fallback === undefined) {
      throw new Error('Unexpected empty weightedPick fallback.');
    }
    return fallback.item;
  }

  /**
   * Derives a deterministic independent child RNG from the current state and salt
   * without advancing the parent stream.
   */
  fork(salt: string | number): SeededRNG {
    const saltStr = String(salt);
    const composite = `${this.s0}:${this.s1}:${this.s2}:${this.s3}:${saltStr}`;
    return new SeededRNG(composite);
  }

  getState(): RngState {
    return {
      s0: this.s0,
      s1: this.s1,
      s2: this.s2,
      s3: this.s3,
    };
  }

  restoreState(state: RngState): void {
    const parsed = RngStateSchema.parse(state);
    if ((parsed.s0 | parsed.s1 | parsed.s2 | parsed.s3) === 0) {
      throw new Error('Xoshiro128** state cannot be all zeroes.');
    }
    this.s0 = parsed.s0 >>> 0;
    this.s1 = parsed.s1 >>> 0;
    this.s2 = parsed.s2 >>> 0;
    this.s3 = parsed.s3 >>> 0;
  }
}
