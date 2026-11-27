import { describe, expect, it } from 'vitest';
import { EN, ZH_CN } from '@/i18n';
import { BIOMES } from '@/world/biome';
import { TOWER, TOWER_KINDS } from '@/gameplay/towers';
import { MON } from '@/gameplay/monsters';

describe('i18n coverage & logic decoupling', () => {
  it('provides zh-CN and en translations for all biomes, towers, and monsters', () => {
    for (const bio of BIOMES) {
      expect(ZH_CN.biomes[bio.key]).toBeTruthy();
      expect(EN.biomes[bio.key]).toBeTruthy();
      expect('name' in bio).toBe(false);
    }

    for (const kind of TOWER_KINDS) {
      expect(ZH_CN.towers[kind].name).toBeTruthy();
      expect(ZH_CN.towers[kind].desc).toHaveLength(2);
      expect(EN.towers[kind].name).toBeTruthy();
      expect(EN.towers[kind].desc).toHaveLength(2);
      expect('name' in TOWER[kind]).toBe(false);
      expect('desc' in TOWER[kind]).toBe(false);
    }

    for (const type of Object.keys(MON)) {
      expect(ZH_CN.monsters[type]?.name).toBeTruthy();
      expect(EN.monsters[type]?.name).toBeTruthy();
      expect('name' in MON[type]).toBe(false);
      expect('tip' in MON[type]).toBe(false);
      if (EN.monsters[type]?.tip) {
        expect(ZH_CN.monsters[type]?.tip).toBeTruthy();
      }
    }
  });
});
