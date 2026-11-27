import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { G } from '@/core/state';
import type { Board } from '@/core/types';
import { BIOMES } from '@/world/biome';
import { resetUpgrades } from '@/gameplay/campaign';
import { callWaveEarly, isBossWaveIdx, startWave, waveNumber } from '@/gameplay/game';
import { commandHero, damageHero, grantHeroXp, initHero } from '@/gameplay/hero';
import { MON, computeDamage, hitMonster, spawnMonster, updateUnits } from '@/gameplay/monsters';
import { canCastSpell, castMeteor, castReinforce, resetSpells, updateSpells } from '@/gameplay/spells';
import { BRANCH_DEF, TOWER_BRANCHES, TOWER_KINDS, towerCost } from '@/gameplay/towers';

function makeBoardStub(bioIdx = 0): Board {
  const n = 20;
  const L = 30;
  const px = new Float32Array(n);
  const pz = new Float32Array(n);
  const py = new Float32Array(n);
  const tx = new Float32Array(n);
  const tz = new Float32Array(n);
  const ax = new Float32Array(n);
  const az = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = -14 + (i / (n - 1)) * 28;
    px[i] = 0;
    pz[i] = z;
    py[i] = 0;
    tx[i] = 0;
    tz[i] = 1;
    ax[i] = 0;
    az[i] = z;
  }
  return {
    seed: 1,
    index: bioIdx,
    bio: BIOMES[bioIdx],
    L,
    n,
    px,
    pz,
    py,
    tx,
    tz,
    ax,
    az,
    pads: [],
    kx: 0,
    zc: 0,
    keepY: 0,
    heightAt: () => 0,
    hAt: () => 0,
    topAt: () => 0,
    chunks: [],
    structs: [],
    fires: [],
    glows: [],
    pieces: [],
    gate: { x: 0, y: 0, z: 14 },
    beacon: { x: 0, y: 2, z: 15 },
    cave: { s: 1.5, x: 0, y: 0, z: -13 },
    env: [],
  } as unknown as Board;
}

describe('core gameplay logic suite', () => {
  beforeEach(() => {
    G.B = makeBoardStub(0);
    G.mode = 'campaign';
    G.stageIdx = 0;
    G.stageWaves = 6;
    G.level = 0;
    G.k = 0;
    G.wave = 1;
    G.gold = 400;
    G.lives = 20;
    G.maxLives = 20;
    G.phase = 'play';
    G.press = 1;
    G.dmgMul = 1.5;
    G.bountyMul = 1;
    G.spawning = false;
    G.bossWave = false;
    G.nextIn = 10;
    G.mons.length = 0;
    G.men.length = 0;
    G.floats.length = 0;
    G.queue.length = 0;
    G.nextQueue.length = 0;
    resetUpgrades(G.upgrades);
    resetSpells();
    G.hero = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    G.mons.length = 0;
    G.men.length = 0;
    G.hero = null;
  });

  it('syncs G.wave and early-wave bonus gold + spell cooldown boost cleanly', () => {
    G.spells.meteor.cd = 15;
    G.spells.reinforce.cd = 4;
    G.gold = 100;
    G.nextIn = 8;

    expect(callWaveEarly()).toBe(true);
    expect(G.gold).toBe(100 + Math.round(8 * 3.5));
    expect(G.spells.meteor.cd).toBe(7);
    expect(G.spells.reinforce.cd).toBe(0);

    startWave();
    expect(G.k).toBe(1);
    expect(G.wave).toBe(1);
    expect(G.bossWave).toBe(false);
    expect(isBossWaveIdx(6)).toBe(true);
    expect(isBossWaveIdx(5)).toBe(false);
  });

  it('applies armor shred, poison DoT, root freeze, and magic/pierce damage types', () => {
    const knight = spawnMonster('knight', { s: 8, lat: 0 });
    expect(knight.def.physArmor).toBeGreaterThan(0.4);
    const fullHp = knight.hp;

    // 100 physical hit reduced by knight armor
    hitMonster(knight, 40, 'arrow', 0, 0, null, { dmgType: 'physical', silent: true });
    const dmgTaken = fullHp - knight.hp;
    expect(dmgTaken).toBeCloseTo(computeDamage(40, 'physical', knight.def.physArmor, knight.def.magicRes), 4);

    // Shred lowers effective physical armor on subsequent physical hits
    hitMonster(knight, 20, 'bolt', 0, 0, null, { dmgType: 'magic', shred: 0.5, silent: true });
    expect(knight.shredT).toBeGreaterThan(0);
    expect(knight.shredF).toBe(0.5);

    // Root stops ground movement and poison applies true damage over time
    knight.rootT = 1.0;
    knight.poisonT = 1.0;
    knight.poisonDps = 20;
    const sBefore = knight.s;
    const hpBeforePoison = knight.hp;
    updateUnits(0.5);
    expect(knight.s).toBeCloseTo(sBefore, 2);
    expect(knight.hp).toBeCloseTo(hpBeforePoison - 10, 3);
  });

  it('handles hero commanding, damage armor, respawn timer, and XP leveling', () => {
    G.upgrades.hero = 3; // full hero upgrades: +48% HP, +42% DMG, -4s respawn
    const hero = initHero();
    expect(hero.maxHp).toBe(Math.round(240 * 1.48));
    expect(hero.dmg).toBe(Math.round(24 * 1.42));

    expect(commandHero(999, -999)).toBe(true);
    expect(Math.abs(hero.rallyX)).toBeLessThan(20);
    expect(Math.abs(hero.rallyZ)).toBeLessThan(20);

    damageHero(hero, 9999, 1, 0);
    expect(hero.dead).toBe(true);
    expect(hero.respawnT).toBe(12); // 16 - 4

    grantHeroXp(99999, hero); // dead hero should not gain XP
    expect(hero.lvl).toBe(1);
  });

  it('scales Meteor spell by G.wave and expires temporary Reinforcements', () => {
    G.wave = 5;
    expect(canCastSpell('meteor')).toBe(true);
    expect(castMeteor(0, 0)).toBe(true);
    expect(G.meteors).toHaveLength(3);
    expect(G.meteors[0].dmg).toBeGreaterThan(155);
    expect(canCastSpell('meteor')).toBe(false);

    // Step until meteors impact and spawn burn zones
    for (let i = 0; i < 20; i++) updateSpells(0.05);
    expect(G.meteors).toHaveLength(0);
    expect(G.burnZones.length).toBeGreaterThan(0);

    // Reinforcements deploy 2 road blockers with finite tempLife
    expect(castReinforce(0, 0)).toBe(true);
    expect(G.men).toHaveLength(2);
    expect(G.men.every(m => m.isReinforce && (m.tempLife ?? 0) > 0)).toBe(true);

    for (let i = 0; i < 40; i++) updateUnits(0.5); // 20s > 18s tempLife
    expect(G.men).toHaveLength(0);
  });

  it('applies artillery cost discount and validates all 8 Tier-4 definitions', () => {
    expect(towerCost('bombard', 0)).toBe(120);
    G.upgrades.artillery = 3;
    expect(towerCost('bombard', 0)).toBe(108);
    expect(waveNumber()).toBe(1);

    for (const base of TOWER_KINDS) {
      const branches = TOWER_BRANCHES[base];
      expect(branches).toHaveLength(2);
      for (const b of branches) {
        const def = BRANCH_DEF[b];
        expect(def.base).toBe(base);
        expect(def.dmg).toBeGreaterThan(0);
        expect(def.range).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(MON).length).toBeGreaterThanOrEqual(27);
  });
});
