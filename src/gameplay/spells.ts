import * as THREE from 'three';
import { G } from '@/core/state';
import { clamp, dist2, rr } from '@/core/util';
import type { Footman, SpellId } from '@/core/types';
import { sfx } from '@/audio/sfx';
import { FX, fxDust, fxEmbers, fxExplosion, fxSmoke, fxTimed, lightFlash } from '@/render/fx';
import { BH } from '@/world/layout';
import { pathAt, pathNear } from '@/world/terrain';
import { getUpgradeBonuses } from '@/gameplay/campaign';
import { hitMonster, pushFloat, spawnFootman } from '@/gameplay/monsters';
import { DATA } from '@/data';
import type { MeteorSpellData, ReinforceSpellData } from '@/data';

export const SPELL_DEF: { meteor: MeteorSpellData; reinforce: ReinforceSpellData } = DATA.spells;

const _sp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

export function resetSpells(): void {
  G.spells.meteor.cd = 0;
  G.spells.meteor.maxCd = SPELL_DEF.meteor.cd;
  G.spells.meteor.active = 0;
  G.spells.reinforce.cd = 0;
  G.spells.reinforce.maxCd = SPELL_DEF.reinforce.cd;
  G.spells.reinforce.active = 0;
  G.meteors.length = 0;
  G.burnZones.length = 0;
}

export function canCastSpell(id: SpellId): boolean {
  return G.phase === 'play' && !G.paused && G.spells[id].cd <= 0;
}

export function reduceSpellCooldowns(seconds: number): void {
  const red = Math.max(0, seconds);
  if (red <= 0) return;
  G.spells.meteor.cd = Math.max(0, G.spells.meteor.cd - red);
  G.spells.reinforce.cd = Math.max(0, G.spells.reinforce.cd - red);
}

export function castMeteor(wx: number, wz: number): boolean {
  if (!canCastSpell('meteor') || !G.B) return false;
  const B = G.B;
  const def = SPELL_DEF.meteor;
  const up = getUpgradeBonuses(G.upgrades);
  const waveScale = 1 + Math.min(def.waveScaleCap, G.wave * def.waveScalePerWave);
  for (let i = 0; i < def.count; i++) {
    const ang = i === 0 ? 0 : (i * 2.1 + rr(-0.4, 0.4));
    const rad = i === 0 ? 0.1 : rr(0.75, 1.65);
    const tx = clamp(wx + Math.cos(ang) * rad, -BH + 1, BH - 1);
    const tz = clamp(wz + Math.sin(ang) * rad, -BH + 1, BH - 1);
    const ty = B.heightAt(tx, tz);
    const sx = tx + rr(-4.5, -2.5);
    const sy = ty + 15 + i * 2.2;
    const sz = tz + rr(-4.5, -2.5);
    const dur = 0.4 + i * 0.15;
    G.meteors.push({
      x: sx,
      y: sy,
      z: sz,
      tx,
      ty,
      tz,
      vx: (tx - sx) / dur,
      vy: (ty - sy) / dur,
      vz: (tz - sz) / dur,
      t: 0,
      dur,
      r: def.r * (i === 0 ? 1 : def.subRadiusMul),
      dmg: def.dmg * up.meteorDmgMul * waveScale * (i === 0 ? 1 : def.subDmgMul),
    });
  }
  const cy = B.heightAt(wx, wz);
  fxTimed(4, wx, cy + 0.1, wz, def.r * 1.9, def.r * 1.9, 1.8, 0.55, 0.15, 0.65, 0.55, { ground: true });
  sfx('ignite', wx, wz, 0.95, 0.35);
  const cd = Math.max(def.minCd, def.cd - up.meteorCdReduce);
  G.spells.meteor.cd = cd;
  G.spells.meteor.maxCd = cd;
  G.spells.meteor.active = 0.85;
  return true;
}

export function castReinforce(wx: number, wz: number): boolean {
  if (!canCastSpell('reinforce') || !G.B) return false;
  const B = G.B;
  const def = SPELL_DEF.reinforce;
  const near = pathNear(B, wx, wz, B.L * 0.5, B.n);
  const s = clamp(near.s, B.cave.s + 1.8, B.L - 1.5);
  const p = pathAt(B, s, _sp);
  for (let i = 0; i < def.count; i++) {
    const lat = i === 0 ? -0.45 : 0.45;
    const f: Footman = spawnFootman(null, {
      s,
      lat,
      slot: i,
      hp: def.baseHp + G.wave * def.hpPerWave,
      dmg: def.baseDmg + Math.floor(G.wave * def.dmgPerWave),
      tempLife: def.tempLife,
      isReinforce: true,
    });
    f.x = p.x - p.tz * lat;
    f.z = p.z + p.tx * lat;
    f.y = p.y;
    fxDust(f.x, f.y + 0.1, f.z, 6, 0.7, { a: 0.48, c: [0.75, 0.82, 0.92] });
  }
  fxTimed(4, p.x, p.y + 0.1, p.z, 3.2, 3.2, 0.5, 1.15, 1.9, 0.7, 0.55, { ground: true });
  lightFlash(p.x, p.y + 1.2, p.z, 0x7ec4ff, 220, 0.38, 10);
  sfx('horn', p.x, p.z, 0.75, 0.5);
  G.spells.reinforce.cd = def.cd;
  G.spells.reinforce.maxCd = def.cd;
  G.spells.reinforce.active = 0.65;
  return true;
}

export function updateSpells(dt: number): void {
  if (!G.B) return;
  for (const id of ['meteor', 'reinforce'] as const) {
    const sp = G.spells[id];
    if (sp.cd > 0) sp.cd = Math.max(0, sp.cd - dt);
    if (sp.active > 0) sp.active = Math.max(0, sp.active - dt);
  }
  for (let i = G.meteors.length - 1; i >= 0; i--) {
    const m = G.meteors[i];
    m.t += dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.z += m.vz * dt;
    if (Math.random() < 0.75) {
      fxEmbers(m.x, m.y, m.z, 2, 0.25);
      fxSmoke(m.x, m.y, m.z, 0, 0.5, 0, 0.7, 0.3, 0.45, 0.15, 0.08, 0.06, 0.5);
    }
    if (m.t >= m.dur) {
      G.meteors.splice(i, 1);
      fxExplosion(m.tx, m.ty + 0.3, m.tz, 1.45);
      lightFlash(m.tx, m.ty + 1.4, m.tz, 0xff7020, 320, 0.48, 15);
      sfx('explode', m.tx, m.tz, 1.05, 0.85);
      FX.shake = Math.min(1.1, FX.shake + 0.45);
      FX.decals?.add(G.B.heightAt, m.tx, m.tz, 1.9, 0.04, 0.02, 0.015, 0.78, 11);
      const def = SPELL_DEF.meteor;
      const r2 = m.r * m.r;
      for (const mon of G.mons) {
        if (mon.dead || mon.dying > 0) continue;
        const d2 = dist2(mon.x, mon.z, m.tx, m.tz);
        if (d2 > r2) continue;
        const falloff = 1 - def.falloffSlope * (Math.sqrt(d2) / m.r);
        const dmg = m.dmg * clamp(falloff, def.falloffMin, 1);
        const dx = mon.x - m.tx;
        const dz = mon.z - m.tz;
        const len = Math.hypot(dx, dz) || 1;
        hitMonster(mon, dmg, 'meteor', (dx / len) * 2.4, (dz / len) * 2.4, null, {
          dmgType: 'magic',
          shred: def.shred,
          crit: falloff > def.critFalloffThreshold,
        });
      }
      G.burnZones.push({
        x: m.tx,
        y: m.ty,
        z: m.tz,
        r: m.r * def.burnRadiusMul,
        t: def.burnDur,
        dps: def.burnDps * getUpgradeBonuses(G.upgrades).meteorBurnBonus * (1 + Math.min(def.waveScaleCap, G.wave * def.waveScalePerWave)),
        tick: 0,
      });
    }
  }
  for (let i = G.burnZones.length - 1; i >= 0; i--) {
    const bz = G.burnZones[i];
    bz.t -= dt;
    bz.tick += dt;
    if (bz.t <= 0) {
      G.burnZones.splice(i, 1);
      continue;
    }
    if (Math.random() < 0.35) {
      const a = rr(0, Math.PI * 2);
      const d = rr(0, bz.r * 0.75);
      fxEmbers(bz.x + Math.cos(a) * d, bz.y + 0.15, bz.z + Math.sin(a) * d, 1, 0.2);
    }
    const tick = SPELL_DEF.meteor.burnTick;
    if (bz.tick >= tick) {
      bz.tick -= tick;
      const r2 = bz.r * bz.r;
      for (const mon of G.mons) {
        if (mon.dead || mon.dying > 0 || mon.fly) continue;
        if (dist2(mon.x, mon.z, bz.x, bz.z) <= r2) {
          hitMonster(mon, bz.dps * tick, 'burn', 0, 0, null, { dmgType: 'magic', silent: true });
        }
      }
    }
  }
}

export function clearExpiredSelection(): void {
  if (G.selectedMonster && (G.selectedMonster.dead || G.selectedMonster.dying > 0)) {
    G.selectedMonster = null;
  }
}

export function spellBadgeColor(id: SpellId): string {
  return id === 'meteor' ? '#ff7c3a' : '#6cbcff';
}

export { THREE, pushFloat };
