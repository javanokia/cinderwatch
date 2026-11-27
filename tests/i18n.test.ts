import { describe, expect, it } from 'vitest';
import { EN, ZH_CN } from '@/i18n';
import { BIOMES } from '@/world/biome';
import { TOWER, TOWER_KINDS } from '@/gameplay/towers';
import { MON } from '@/gameplay/monsters';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\uFE0F/u;

function collectStrings(obj: unknown, out: string[] = []): string[] {
  if (typeof obj === 'string') out.push(obj);
  else if (Array.isArray(obj)) for (const v of obj) collectStrings(v, out);
  else if (obj && typeof obj === 'object') for (const v of Object.values(obj)) collectStrings(v, out);
  return out;
}

describe('i18n coverage & logic decoupling', () => {
  it('contains zero Emoji characters in zh-CN and en dictionaries', () => {
    for (const locale of [ZH_CN, EN]) {
      for (const s of collectStrings(locale)) {
        expect(EMOJI_RE.test(s), `Emoji found in string: ${s}`).toBe(false);
      }
      expect(EMOJI_RE.test(locale.hud.callNow(12, false))).toBe(false);
      expect(EMOJI_RE.test(locale.hud.waveFlagTip(20))).toBe(false);
      expect(EMOJI_RE.test(locale.hud.armorLabel(55))).toBe(false);
      expect(EMOJI_RE.test(locale.hud.magicResLabel(40))).toBe(false);
      expect(locale.settings.title).toBeTruthy();
      expect(locale.settings.tiltShift).toBeTruthy();
      expect(locale.settings.quality).toBeTruthy();
    }
  });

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
