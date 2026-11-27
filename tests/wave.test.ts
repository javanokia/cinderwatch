import { describe, expect, it } from 'vitest';
import { G } from '@/core/state';
import { BIOMES } from '@/world/biome';
import { buildWave, waveMenu, waveNumber } from '@/gameplay/game';
import { MON } from '@/gameplay/monsters';
import type { Board } from '@/core/types';

describe('gameplay/waves', () => {
  it('builds monotonic sorted waves and spawns a boss on wave 5', () => {
    G.B = { bio: BIOMES[0] } as unknown as Board;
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
});
