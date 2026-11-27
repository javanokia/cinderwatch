import campaignJson from './campaign.json';
import combatJson from './combat.json';
import heroJson from './hero.json';
import monstersJson from './monsters.json';
import spellsJson from './spells.json';
import towersJson from './towers.json';
import wavesJson from './waves.json';
import type { GameDataBundle } from './schema';
import { validateGameData } from './validate';

export type * from './schema';
export { validateGameData };

const BASE_DATA: GameDataBundle = {
  combat: combatJson as unknown as GameDataBundle['combat'],
  towers: towersJson as unknown as GameDataBundle['towers'],
  monsters: monstersJson as unknown as GameDataBundle['monsters'],
  hero: heroJson as unknown as GameDataBundle['hero'],
  spells: spellsJson as unknown as GameDataBundle['spells'],
  campaign: campaignJson as unknown as GameDataBundle['campaign'],
  waves: wavesJson as unknown as GameDataBundle['waves'],
};

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function deepMergeInto<T extends Record<string, unknown>>(target: T, patch: Record<string, unknown>): T {
  for (const [k, v] of Object.entries(patch)) {
    const cur = target[k];
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      cur &&
      typeof cur === 'object' &&
      !Array.isArray(cur)
    ) {
      deepMergeInto(cur as Record<string, unknown>, v as Record<string, unknown>);
    } else if (v !== undefined) {
      (target as Record<string, unknown>)[k] = deepClone(v);
    }
  }
  return target;
}

export const DATA: GameDataBundle = deepClone(BASE_DATA);

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<unknown> ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

/** Applies live balance overrides into DATA while keeping nested references stable. */
export function patchBalance(patch: DeepPartial<GameDataBundle>): GameDataBundle {
  return deepMergeInto(DATA as unknown as Record<string, unknown>, patch as Record<string, unknown>) as unknown as GameDataBundle;
}

/** Restores DATA to the original immutable JSON bundle. */
export function resetBalance(): GameDataBundle {
  return deepMergeInto(DATA as unknown as Record<string, unknown>, deepClone(BASE_DATA) as unknown as Record<string, unknown>) as unknown as GameDataBundle;
}
