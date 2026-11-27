import { describe, expect, it } from 'vitest';
import { G } from '@/core/state';
import { BIOMES } from '@/world/biome';
import { buildWave, waveMenu, waveNumber } from '@/gameplay/game';
import { MON } from '@/gameplay/monsters';
import type { Board } from '@/core/types';

describe('gameplay/waves', () => {
  it('builds monotonic sorted waves and spawns boss on wave 5 in endless mode', () => {
    G.B = { bio: BIOMES[0] } as unknown as Board;
    G.mode = 'endless';
    G.level = 0;
    G.k = 1;
    G.phase = 'play';
    G.press = 1;

    expect(waveNumber()).toBe(1);
    const menu1 = waveMenu(1, 0);
    expect(menu1.length).toBeGreaterThan(0);

    const w1 = buildWave(1, 0);
    expect(w1.length).toBeGreaterThan(0);
    for (let i = 1; i < w1.length; i++) {
      expect(w1[i].t).toBeGreaterThanOrEqual(w1[i - 1].t);
    }

    const w5 = buildWave(5, 0);
    const bossEntry = w5.find(e => MON[e.type]?.boss);
    expect(bossEntry).toBeDefined();
    expect(bossEntry?.type).toBe(BIOMES[0].boss[0]);
  });

  it('spawns campaign boss only on each stage final wave and counts stage-local waves', () => {
    G.mode = 'campaign';
    G.level = 1;
    G.stageIdx = 1;
    G.stageWaves = 7;
    G.k = 5;
    G.phase = 'play';
    G.B = { bio: BIOMES[1] } as unknown as Board;

    expect(waveNumber()).toBe(5);
    const midWave = buildWave(5, 1);
    expect(midWave.some(e => MON[e.type]?.boss)).toBe(false);

    const finalWave = buildWave(7, 1);
    expect(finalWave.some(e => MON[e.type]?.boss)).toBe(true);
  });
});
