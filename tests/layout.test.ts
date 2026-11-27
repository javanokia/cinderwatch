import { describe, expect, it } from 'vitest';
import { ROAD_HALF, genLayout } from '@/world/layout';

describe('world/layout', () => {
  it('generates identical board layouts for the same seed', () => {
    const a = genLayout(4);
    const b = genLayout(4);
    expect(a).toEqual(b);
  });

  it('creates valid path, pads, stream crossing, and keep coordinates', () => {
    const lay = genLayout(4);
    expect(lay).not.toBeNull();
    if (!lay) return;
    expect(lay.pts.length).toBeGreaterThan(20);
    expect(lay.L).toBeGreaterThan(25);
    expect(lay.pads.length).toBeGreaterThanOrEqual(8);
    expect(lay.pads.length).toBeLessThanOrEqual(12);
    expect(lay.stream.length).toBeGreaterThan(10);
    expect(lay.cross.s).toBeGreaterThan(4);
    expect(lay.cross.s).toBeLessThan(lay.L - 4);
    expect(Number.isFinite(lay.gate.x)).toBe(true);
    expect(Number.isFinite(lay.cave.x)).toBe(true);
    for (const p of lay.pads) {
      expect(p.cov).toBeGreaterThan(0);
      expect(Math.hypot(p.x - lay.gate.x, p.z - lay.gate.z)).toBeGreaterThan(ROAD_HALF);
    }
  });
});
