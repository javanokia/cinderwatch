import { describe, expect, it } from 'vitest';
import { clamp, lerp, makeRng, n1, pnoise, sat, vnoise } from '@/core/util';

describe('core/util', () => {
  it('produces deterministic PRNG sequences for a fixed seed', () => {
    const a = makeRng(0xc1de5);
    const b = makeRng(0xc1de5);
    const seqA = Array.from({ length: 12 }, () => a());
    const seqB = Array.from({ length: 12 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seqA.every(v => v >= 0 && v < 1)).toBe(true);
  });

  it('supports rng helpers within expected bounds', () => {
    const rng = makeRng(42);
    for (let i = 0; i < 40; i++) {
      const r = rng.range(-3, 5);
      expect(r).toBeGreaterThanOrEqual(-3);
      expect(r).toBeLessThan(5);
      const n = rng.int(2, 6);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(6);
      const s = rng.sign();
      expect(s === 1 || s === -1).toBe(true);
    }
  });

  it('clamps, saturates, and interpolates cleanly', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(4, 0, 10)).toBe(4);
    expect(sat(-0.2)).toBe(0);
    expect(sat(1.8)).toBe(1);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });

  it('evaluates noise helpers deterministically in expected ranges', () => {
    expect(vnoise(1.25, -3.5)).toBe(vnoise(1.25, -3.5));
    expect(pnoise(1.25, -3.5, 4)).toBe(pnoise(1.25, -3.5, 4));
    const v = vnoise(4.2, 7.1);
    const p = pnoise(4.2, 7.1, 4);
    const k = n1(3.7);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
    expect(p).toBeGreaterThanOrEqual(0);
    expect(p).toBeLessThanOrEqual(1);
    expect(k).toBeGreaterThanOrEqual(-1);
    expect(k).toBeLessThanOrEqual(1);
  });
});
