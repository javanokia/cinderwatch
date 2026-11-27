import * as THREE from 'three';
import type { DamageType, Footman, HeroState, Monster, MonsterDef, TowerEntity, Vec4Tuple } from '@/core/types';
import { G } from '@/core/state';
import { CAM } from '@/core/camera';
import { PI, TAU, angDamp, clamp, damp, dist2, lerp, rnd, rr, sat, swapRemove } from '@/core/util';
import { sfx } from '@/audio/sfx';
import { FX, LT, addFlame, fxBolt, fxDust, fxEmbers, fxExplosion, fxPart, fxSmoke, fxSparks, fxTimed, lightFlash, removeFlame } from '@/render/fx';
import { ROAD_HALF, PATH_STEP } from '@/world/layout';
import { pathAt, pathNear } from '@/world/terrain';
import { KIT, RIGOUT, SPEC, addDebris, rigBat, rigHuman, rigRat, rigSlime, shatter } from '@/entities/rig';
import { rigSpider, rigToad, rigWisp, rigWolf, rigWraith } from '@/entities/bestiary';
import { getUpgradeBonuses } from '@/gameplay/campaign';
import { damageHero, grantHeroXp } from '@/gameplay/hero';
import { UI } from '@/ui/hud';
import { DATA } from '@/data';
import { computeDamage } from './formulas';

export { computeDamage };

export const MON: Record<string, MonsterDef> = DATA.monsters;

const _tv = new THREE.Vector3();
const _tq = new THREE.Quaternion();
const _tm = new THREE.Matrix4();
const _ts = new THREE.Vector3(1, 1, 1);
const _ap = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _fp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

export interface SpawnOptions {
  hpMul?: number;
  s?: number;
  lat?: number;
  spdMul?: number;
  radMul?: number;
  pop?: number;
}

export function spawnMonster(type: string, o: SpawnOptions = {}): Monster {
  const B = G.B;
  const def = MON[type];
  const hpMul = o.hpMul || 1;
  const bt = B.bio.tints;
  const lat = o.lat === undefined ? rr(-0.85, 0.85) : o.lat;
  const m: Monster = {
    type,
    def,
    hp: def.hp * hpMul,
    maxHp: def.hp * hpMul,
    s: o.s === undefined ? 0.7 + rnd() * 0.5 : o.s,
    lat,
    home: lat,
    lane: lat,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    ph: rnd() * 6,
    mv: 1,
    vf: def.spd,
    spdNow: def.spd,
    spdMul: rr(0.93, 1.07) * (o.spdMul || 1),
    slowT: 0,
    slowF: 0,
    shredT: 0,
    shredF: 0,
    poisonT: 0,
    poisonDps: 0,
    rootT: 0,
    flash: 0,
    flinch: 0,
    atk: -1,
    cd: rr(0.1, 0.5),
    foe: null,
    prog: 0,
    vis: false,
    dead: false,
    dying: 0,
    ks: 0,
    kl: 0,
    hop: rnd(),
    rad: def.rad * (o.radMul || 1),
    mass: def.mass,
    hitH: def.hitH,
    scale: def.scale * rr(0.95, 1.05),
    fly: !!def.fly,
    torch: false,
    flame: null,
    tint: (bt && bt[type]) || def.tint || null,
    men: 0,
    struck: false,
    step: 0,
    alive: true,
    lI: 0,
    lx: 0,
    ly: 0,
    lz: 0,
    lseed: rnd() * 9,
    vx: 0,
    vz: 0,
    pop: o.pop || 0,
    haste: 0,
    hitAt: -9,
    beat: rnd() * 6,
    eth: false,
    gT: rnd() * 4,
    cast: 0,
    sumN: 0,
    sumT: def.summon ? def.summon.every * rr(0.45, 0.7) : 0,
    stT: def.stomp ? def.stomp.every * 0.6 : 0,
    rage: false,
  };
  if (type === 'skel' && rnd() < 0.26) {
    m.torch = true;
    m.flame = addFlame({ x: 0, y: -50, z: 0, size: 0.36, embers: 0.45, glow: 0.8 });
    m.lI = 30;
  }
  if (type === 'bomber') {
    m.torch = true;
    m.flame = addFlame({ x: 0, y: -50, z: 0, size: 0.3, embers: 0.7, glow: 0.7 });
    m.lI = 26;
  }
  if (type === 'skel') m.tint = rnd() < 0.3 ? [0.9, 0.86, 0.74] : null;
  if (def.glow) {
    m.glowL = true;
    m.lI = def.glow;
    m.lCol = B.bio.wispHex || 0xb0a0ff;
  }
  if (m.fly) {
    const c = B.cave;
    m.x = c.x + rr(-0.5, 0.5);
    m.z = c.z + rr(-1, 1);
    m.y = c.y + 2.2;
    m.s = c.s + rr(0, 0.6);
    m.alt = rr(def.alt![0], def.alt![1]);
    m.side = rr(-1.1, 1.1) * (def.glow ? 1.4 : 1);
    m.vis = true;
  } else {
    const p = pathAt(B, m.s, _ap);
    m.x = p.x - p.tz * m.lat;
    m.z = p.z + p.tx * m.lat;
    m.y = p.y;
  }
  if (m.vis) UI.sawMonster(type);
  G.mons.push(m);
  return m;
}

export function removeMonster(m: Monster): void {
  m.dead = true;
  m.alive = false;
  if (m.flame) {
    removeFlame(m.flame);
    m.flame = null;
  }
  if (m.foe) m.foe = null;
}

export function slowMonster(m: Monster, f: number, t: number): void {
  if (m.def.boss) {
    f *= DATA.combat.bossSlowFactorMul;
    t *= DATA.combat.bossSlowDurMul;
  }
  if (m.def.slowRes) f *= 1 - m.def.slowRes;
  m.slowF = Math.max(m.slowF, f);
  m.slowT = Math.max(m.slowT, t);
}

export interface HitDamageOptions {
  dmgType?: DamageType;
  pierce?: number;
  shred?: number;
  crit?: boolean;
  silent?: boolean;
}

export function pushFloat(x: number, y: number, z: number, text: string, color: string, scale = 1): void {
  if (G.floats.length >= 40) G.floats.shift();
  G.floats.push({ x, y, z, text, color, t: 0, dur: 0.85, scale });
}

export function hitMonster(
  m: Monster,
  dmg: number,
  kind: string,
  dx: number,
  dz: number,
  tower: TowerEntity | null,
  opts?: HitDamageOptions
): boolean {
  if (m.dead || m.hp <= 0) return false;
  const cbt = DATA.combat;
  const dmgType: DamageType =
    opts?.dmgType ??
    (kind === 'zap' || kind === 'beam' || kind === 'burn' || kind === 'meteor'
      ? 'magic'
      : kind === 'poison' || kind === 'true'
        ? 'true'
        : 'physical');
  if (m.eth) {
    if (dmgType === 'physical') {
      if (!opts?.silent && rnd() < 0.5) fxTimed(0, m.x + rr(-0.2, 0.2), m.y + m.hitH + rr(-0.2, 0.3), m.z + rr(-0.2, 0.2), 0.5, 0.5, 0.5, 0.9, 1.8, 0.7, 0.18);
      return false;
    }
    dmg *= cbt.ethMagicMul;
  }
  if (opts?.shred && opts.shred > 0) {
    m.shredF = Math.max(m.shredF, opts.shred);
    m.shredT = Math.max(m.shredT, cbt.shredDur);
  }
  const finalDmg = computeDamage(dmg, dmgType, m.def.physArmor, m.def.magicRes, {
    pierce: opts?.pierce,
    shredF: m.shredT > 0 ? m.shredF : 0,
  });
  if (!opts?.silent && finalDmg < dmg * 0.65 && rnd() < 0.65) {
    if (dmgType === 'physical') fxSparks(m.x, m.y + m.hitH, m.z, 3, 3, 2.4, 2.2, 1.6, { size: 0.05 });
    else fxTimed(0, m.x, m.y + m.hitH, m.z, 0.7, 0.7, 0.45, 0.95, 2.1, 0.65, 0.22);
  }
  const wasFull = m.hp >= m.maxHp * 0.999;
  m.hp -= finalDmg;
  if (!opts?.silent) {
    m.flash = 1;
    m.flinch = m.def.boss ? Math.max(m.flinch, 0.25) : 1;
    m.hitAt = G.t;
  }
  const kbRaw =
    kind === 'blast' ? cbt.knockback.blast : kind === 'sword' ? cbt.knockback.sword : kind === 'arrow' ? cbt.knockback.arrow : cbt.knockback.default;
  const kb = kbRaw / Math.sqrt(m.mass);
  if (!m.fly && (dx || dz)) {
    const p = pathAt(G.B, m.s, _ap);
    m.ks += (dx * p.tx + dz * p.tz) * kb;
    m.kl += (-dx * p.tz + dz * p.tx) * kb;
  }
  if (tower) {
    tower.dealt += finalDmg;
    tower.recent += finalDmg;
  }
  if (opts?.crit && finalDmg >= 1) {
    pushFloat(m.x, m.y + m.hitH + 0.55, m.z, `-${Math.round(finalDmg)}!`, '#ffcf56', 1.15);
  } else if (wasFull && m.hp <= 0 && !opts?.silent && m.maxHp >= 18) {
    pushFloat(m.x, m.y + m.hitH + 0.55, m.z, `-${Math.round(finalDmg)}`, '#ffe290', 1.05);
  }
  if (m.hp <= 0) {
    killMonster(m, kind, dx, dz, tower);
    return true;
  }
  return false;
}

export function dropCoins(x: number, y: number, z: number, bounty: number, n: number): void {
  G.gold += bounty;
  if (bounty >= 3) pushFloat(x, y + 0.85, z, `+${Math.round(bounty)}`, '#ffd764', 0.95);
  const each = bounty / n;
  for (let i = 0; i < n; i++) {
    _tm.compose(_tv.set(x + rr(-0.15, 0.15), y + 0.3, z + rr(-0.15, 0.15)), _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(), _ts.set(1, 1, 1));
    const d = addDebris(KIT.coin, _tm, null, rr(-1.6, 1.6), rr(3.6, 6.2), rr(-1.6, 1.6), rr(8, 16), 3, { coin: rr(0.5, 0.8), bounce: 0.5 });
    if (d) d.value = each;
    else UI.goldShown += each;
  }
}

export function blastAround(m: Monster, ex: { r: number; dmg: number; men: number }): void {
  fxExplosion(m.x, m.y + 0.3, m.z, 0.62);
  sfx('explode', m.x, m.z, 0.8, rnd());
  for (const o of G.mons) {
    if (o === m || o.dead || o.fly || o.hp <= 0) continue;
    const d = Math.hypot(o.x - m.x, o.z - m.z);
    if (d < ex.r + o.rad) hitMonster(o, ex.dmg * (1 - 0.5 * d / (ex.r + o.rad)), 'blast', (o.x - m.x) / (d || 1), (o.z - m.z) / (d || 1), null);
  }
  for (const f of G.men) {
    if (f.dead) continue;
    const d = Math.hypot(f.x - m.x, f.z - m.z);
    if (d < ex.r) {
      f.hp -= ex.men * G.dmgMul * 0.6;
      f.flash = 1;
      f.flinch = 1;
      if (f.hp <= 0) killFootman(f, (f.x - m.x) / (d || 1), (f.z - m.z) / (d || 1));
    }
  }
}

export function killMonster(m: Monster, kind: string, dx: number, dz: number, tower: TowerEntity | null): void {
  const B = G.B;
  const def = m.def;
  const t = m.type;
  const dth = def.death;
  if (tower) tower.kills++;
  if (def.boss) {
    m.dying = 1.9;
    m.hp = 0;
    m.foe = null;
    G.slowmo = 1.4;
    sfx('roar', m.x, m.z, 1, 1);
    return;
  }
  G.slain++;
  G.totalSlain++;
  G.waveKills++;
  const ix = (dx || 0) * 2.2;
  const iz = (dz || 0) * 2.2;
  const up = kind === 'blast' ? 1.7 : 1;
  const sc = m.scale;
  if (dth === 'bones') {
    shatter(e => rigMonster(e as Monster), m, [ix, 1.2 * up, iz], { spread: kind === 'blast' ? 2.6 : 1.5, up });
    sfx('boneRattle', m.x, m.z, 0.8, rnd());
    fxDust(m.x, m.y + 0.1, m.z, 3, 0.6, { a: 0.35 });
  } else if (dth === 'fur') {
    shatter(e => rigMonster(e as Monster), m, [ix, 2.2 * up, iz], { spread: 1.2, life: 0.6 });
    sfx('ratSqueal', m.x, m.z, 0.55, rnd());
    fxDust(m.x, m.y + 0.1, m.z, 2, 0.4, { a: 0.3 });
  } else if (dth === 'bat') {
    shatter(e => rigMonster(e as Monster), m, [ix + m.vx * 0.5, 0.5, iz + m.vz * 0.5], { spread: 1.0, life: 0.7 });
    sfx('batScreech', m.x, m.z, 0.6, rnd());
  } else if (dth === 'flesh') {
    shatter(e => rigMonster(e as Monster), m, [ix, 1.6 * up, iz], { spread: 1.5, life: 0.7, up });
    sfx('squelch', m.x, m.z, 0.7, 0.5);
    fxDust(m.x, m.y + 0.1, m.z, 3 + Math.round(sc * 2), 0.5 * sc + 0.3, { a: 0.35 });
    FX.decals?.add(B.heightAt, m.x, m.z, 0.5 * sc + 0.3, 0.03, 0.012, 0.012, 0.6, 16);
  } else if (dth === 'bug') {
    shatter(e => rigMonster(e as Monster), m, [ix, 1.8 * up, iz], { spread: 1.6, life: 0.55 });
    sfx('squelch', m.x, m.z, 0.5, 0.9);
    FX.decals?.add(B.heightAt, m.x, m.z, 0.35 * sc + 0.15, 0.02, 0.03, 0.012, 0.6, 14);
    for (let i = 0; i < 3; i++) fxSmoke(m.x, m.y + 0.15, m.z, rr(-1, 1), rr(0.4, 1), rr(-1, 1), rr(0.3, 0.6), 0.25 * sc, 0.4, 0.14, 0.22, 0.1, 0.45, { drag: 3 });
  } else if (dth === 'rock') {
    shatter(e => rigMonster(e as Monster), m, [ix + m.vx * 0.4, 1.4 * up, iz + m.vz * 0.4], { spread: 1.8, life: 0.9 });
    sfx('hammer', m.x, m.z, 1, rnd());
    fxDust(m.x, m.y + 0.2, m.z, 6 + Math.round(sc * 3), 0.7 * sc, { speed: 2.4 });
    for (let i = 0; i < 5; i++) {
      _tm.compose(_tv.set(m.x + rr(-0.3, 0.3) * sc, m.y + rr(0.2, 1) * sc, m.z + rr(-0.3, 0.3) * sc), _tq.identity(), _ts.setScalar(rr(0.6, 1.2)));
      addDebris(KIT.rubble, _tm, m.tint, rr(-2.5, 2.5) + ix, rr(2, 4.5), rr(-2.5, 2.5) + iz, rr(3, 9), rr(2.5, 4));
    }
  } else if (dth === 'ghost') {
    shatter(e => rigMonster(e as Monster), m, [ix * 0.4, 2.2, iz * 0.4], { spread: 0.8, life: 0.45 });
    sfx('batScreech', m.x, m.z, 0.45, 0.1);
    fxTimed(5, m.x, m.y + 0.8, m.z, 2.4, 2.4, 0.5, 1.1, 2.2, 0.9, 0.3);
    for (let i = 0; i < 6; i++) fxSmoke(m.x + rr(-0.2, 0.2), m.y + rr(0.2, 1.2), m.z + rr(-0.2, 0.2), rr(-0.5, 0.5), rr(0.6, 1.6), rr(-0.5, 0.5), rr(0.6, 1.1), 0.4, 0.7, 0.3, 0.42, 0.6, 0.4, { drag: 1.5, rise: 0.3 });
  } else if (dth === 'wisp') {
    const c = m.tint || [1, 1, 1];
    fxTimed(5, m.x, m.y, m.z, 1.5, 1.5, c[0] * 2, c[1] * 2, c[2] * 2, 0.9, 0.22);
    fxSparks(m.x, m.y, m.z, 7, 3.2, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, { size: 0.05, grav: 2 });
    sfx('ignite', m.x, m.z, 0.35, rnd());
  } else {
    const big = t === 'slime';
    const n = big ? 14 : 7;
    for (let i = 0; i < n; i++) {
      _tm.compose(_tv.set(m.x + rr(-0.2, 0.2) * sc, m.y + rr(0.1, 0.5) * sc, m.z + rr(-0.2, 0.2) * sc), _tq.identity(), _ts.setScalar(rr(0.8, 1.8) * sc));
      addDebris(KIT.goo, _tm, null, rr(-3, 3) + ix, rr(2, 5.5), rr(-3, 3) + iz, 0, 2, { goo: 1 });
    }
    FX.decals?.add(B.heightAt, m.x, m.z, 0.95 * sc + 0.2, 0.012, 0.034, 0.014, 0.75, 22);
    fxTimed(4, m.x, m.y + 0.08, m.z, 2.6 * sc, 2.6 * sc, 0.25, 0.8, 0.2, 0.6, 0.3, { ground: true });
    for (let i = 0; i < 5; i++) fxSmoke(m.x, m.y + 0.3, m.z, rr(-1, 1), rr(0.5, 1.5), rr(-1, 1), rr(0.4, 0.8), 0.35 * sc, 0.5, 0.12, 0.3, 0.12, 0.5, { drag: 3 });
    sfx('squelch', m.x, m.z, 0.8, big ? 0.8 : 0.2);
  }
  if (def.split && G.mons.length < 90) {
    const [ty, n] = def.split;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) * 2 - 1 : 0;
      spawnMonster(ty, { s: Math.max(0.5, m.s - 0.15 - 0.1 * Math.abs(u)), lat: clamp(m.lat + u * 0.34, -0.95, 0.95), hpMul: m.maxHp / def.hp, pop: 1 }).kl = u * 2.2;
    }
  }
  if (m.torch && m.flame) fxEmbers(m.flame.x, m.flame.y, m.flame.z, 8, 0.15);
  const bounty = Math.round(def.bounty * G.bountyMul);
  dropCoins(m.x, m.y + m.hitH * 0.6, m.z, bounty, clamp(Math.round(def.bounty / 3), 1, 6));
  grantHeroXp(Math.max(DATA.hero.xp.minKillXp, def.bounty * DATA.hero.xp.bountyXpMul));
  removeMonster(m);
  if (def.explode) blastAround(m, def.explode);
}

export function finishBoss(m: Monster): void {
  G.slain++;
  G.totalSlain++;
  G.waveKills++;
  shatter(e => rigMonster(e as Monster), m, [0, 2.5, 0], { spread: 3.4, up: 1.5, life: 1.5, hold: 0.25 });
  fxDust(m.x, m.y + 0.2, m.z, 26, 2.4, { speed: 4.5, life: 1.6 });
  fxExplosion(m.x, m.y + 1, m.z, 0.9);
  FX.shake = 1.2;
  FX.decals?.add(G.B.heightAt, m.x, m.z, 2.6, 0.02, 0.017, 0.015, 0.8, 60);
  sfx('bossDie', m.x, m.z, 1.2, 1);
  dropCoins(m.x, m.y + 1.4, m.z, Math.round(m.def.bounty * G.bountyMul), 26);
  grantHeroXp(DATA.hero.xp.onBossKill);
  G.bossDown = true;
  removeMonster(m);
}

const SKEL_EYE: Vec4Tuple = [0.058, 0.185, 0.152, 0.07];
const OGRE_EYE: Vec4Tuple = [0.055, 0.125, 0.15, 0.06];
const BUG_EYE: Vec4Tuple = [0.05, 0.055, 0.19, 0.035];

type RigFn = (m: Monster) => THREE.Matrix4;

const RIGS: Record<string, RigFn> = {
  skel(m) { m.weapon = KIT.item.sword; m.shamble = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  knight(m) { m.weapon = KIT.item.sword; m.wScale = 1.2; m.shield = KIT.item.shieldR; (m as Monster & { helm?: boolean; plate?: boolean }).helm = true; (m as Monster & { plate?: boolean }).plate = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  giant(m) { m.weapon = KIT.item.greatsword; m.wScale = 1.1; m.heavy = true; return rigHuman(KIT.giant, SPEC.skel, m); },
  ogre(m) { m.weapon = KIT.item.club; m.wScale = 1.2; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  rat: m => rigRat(m),
  bat: m => rigBat(m),
  slime: m => rigSlime(m),
  slimelet: m => rigSlime(m),
  ghoul(m) { m.claw = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  brute(m) { m.weapon = KIT.item.club; m.wScale = 1.1; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  jotun(m) { m.weapon = KIT.item.iceclub; m.wScale = 1.3; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  golem(m) { m.heavy = true; return rigHuman(KIT.golem, SPEC.golem, m); },
  colossus(m) { m.heavy = true; return rigHuman(KIT.golem, SPEC.golem, m); },
  necro(m) { m.weapon = KIT.item.staff; m.staff = true; m.hood = true; m.robe = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  drummer(m) { m.weapon = KIT.item.stick; m.drum = true; m.standard = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  bomber(m) { m.keg = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  mummy(m) { m.shamble = true; m.wraps = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  king(m) { m.weapon = KIT.item.khopesh; m.wScale = 1.25; m.heavy = true; m.crown = true; m.wraps = true; return rigHuman(KIT.giant, SPEC.skel, m); },
  spider: m => rigSpider(m),
  scarab: m => rigSpider(m),
  brood: m => rigSpider(m),
  queen: m => rigSpider(m),
  wolf: m => rigWolf(m),
  wraith: m => rigWraith(m),
  toad: m => rigToad(m),
  wisp: m => rigWisp(m),
  gargoyle: m => rigBat(m, KIT.garg, 0.1, 0.06),
};

export function rigMonster(m: Monster): THREE.Matrix4 {
  return RIGS[m.type](m);
}

const EYES: Record<string, Vec4Tuple | null> = {
  skel: SKEL_EYE,
  knight: SKEL_EYE,
  giant: [0.058, 0.185, 0.152, 0.075],
  ogre: OGRE_EYE,
  rat: [0.05, 0.03, 0.42, 0.05],
  bat: [0.04, 0.03, 0.16, 0.05],
  slime: [0.13, 0.2, 0.44, 0.08],
  slimelet: [0.13, 0.2, 0.44, 0.08],
  ghoul: OGRE_EYE,
  brute: OGRE_EYE,
  jotun: OGRE_EYE,
  golem: [0.04, 0.1, 0.17, 0.05],
  colossus: [0.04, 0.1, 0.17, 0.05],
  necro: SKEL_EYE,
  drummer: SKEL_EYE,
  bomber: SKEL_EYE,
  mummy: SKEL_EYE,
  king: [0.058, 0.185, 0.152, 0.075],
  spider: BUG_EYE,
  scarab: BUG_EYE,
  brood: [0.05, 0.055, 0.19, 0.022],
  queen: [0.05, 0.055, 0.19, 0.016],
  wolf: [0.05, 0.27, 0.63, 0.04],
  wraith: [0.045, 1.04, 0.17, 0.055],
  toad: [0.125, 0.345, 0.285, 0.035],
  gargoyle: [0.045, 0.15, 0.28, 0.045],
  wisp: null,
};

export function drawMonster(m: Monster, t: number): void {
  const M = rigMonster(m);
  const ey = EYES[m.type];
  const c = m.def.eye;
  const sc = m.scale;
  const tw = 0.8 + 0.2 * Math.sin(t * 9 + m.lseed * 7);
  const ty = m.type;
  if (ey) {
    for (const sg of [-1, 1]) {
      _tv.set(sg * ey[0], ey[1], ey[2]).applyMatrix4(M);
      FX.add.push(_tv.x, _tv.y, _tv.z, ey[3] * sc * 1.5, ey[3] * sc * 1.5, 0, 0, c[0], c[1], c[2], tw, 0, 0, 0, 0);
    }
    _tv.set(0, ey[1], ey[2]).applyMatrix4(M);
    FX.add.push(_tv.x, _tv.y, _tv.z, ey[3] * sc * 9, ey[3] * sc * 9, 0, 0, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, 0.5 * tw, 2, 0, 0, 0);
  }
  if (ty === 'wisp') {
    const k = m.tint || [1, 1, 1];
    FX.add.push(m.x, m.y, m.z, 0.26, 0.26, 0, 0, k[0] * 2.2, k[1] * 2.2, k[2] * 2.2, tw, 0, 0, 0, 0);
    FX.add.push(m.x, m.y, m.z, 1.5, 1.5, 0, 0, k[0] * 0.5, k[1] * 0.5, k[2] * 0.5, 0.5 * tw, 2, 0, 0, 0);
    m.lx = m.x;
    m.ly = m.y;
    m.lz = m.z;
    if (rnd() < 0.3) fxPart(m.x + rr(-0.05, 0.05), m.y + rr(-0.05, 0.05), m.z + rr(-0.05, 0.05), -m.vx * 0.2, rr(-0.2, 0.2), -m.vz * 0.2, rr(0.3, 0.6), 0.05, k[0] * 1.6, k[1] * 1.6, k[2] * 1.6, { drag: 1 });
  } else if (ty === 'wraith') {
    const a = m.eth ? 0.5 + 0.2 * Math.sin(t * 23) : 0.16;
    FX.add.push(m.x, m.y + 0.75 * sc, m.z, 2.3 * sc, 2.6 * sc, 0, 0, 0.25, 0.55, 1.2, a, 2, 0, 0, 0);
    if (m.eth && rnd() < 0.3) fxPart(m.x + rr(-0.25, 0.25), m.y + rr(0.1, 1.3), m.z + rr(-0.25, 0.25), 0, rr(0.3, 0.9), 0, rr(0.3, 0.6), 0.05, 0.5, 1.0, 2.0, { drag: 0.5 });
  } else if (ty === 'necro' || ty === 'queen' || ty === 'king') {
    if (m.cast > 0) {
      const g = ty === 'necro' ? [0.4, 1.6, 0.6] : ty === 'queen' ? [1.2, 0.5, 1.6] : [0.4, 1.5, 1.3];
      FX.add.push(m.x, m.y + m.hitH * 1.6, m.z, 3.2 * m.cast * sc, 3.2 * m.cast * sc, 0, 0, g[0], g[1], g[2], 0.28 * m.cast, 2, 0, 0, 0);
    }
  } else if (ty === 'colossus' && rnd() < (m.rage ? 0.5 : 0.12)) {
    fxPart(m.x + rr(-0.7, 0.7), m.y + rr(0.6, 3), m.z + rr(-0.7, 0.7), rr(-0.3, 0.3), rr(0.6, 1.8), rr(-0.3, 0.3), rr(0.6, 1.2), rr(0.05, 0.08), 2.6, 0.9, 0.15, { drag: 0.3, wob: 1, rise: 0.3 });
  }
  if (m.torch && m.flame) {
    const p = RIGOUT.torch;
    m.flame.x = p.x;
    m.flame.y = p.y;
    m.flame.z = p.z;
    m.lx = p.x;
    m.ly = p.y + 0.2;
    m.lz = p.z;
  }
  if (m.slowT > 0 && rnd() < 0.2) {
    const a = rnd() * TAU;
    fxBolt([m.x, m.y + m.hitH, m.z], [m.x + Math.cos(a) * m.rad * 1.4, m.y + m.hitH + rr(-0.3, 0.4), m.z + Math.sin(a) * m.rad * 1.4], 0.08, [0.4, 0.65, 1.3], 0.028);
  }
  if (m.vis || m.fly) {
    const physArmor = m.shredT > 0 ? Math.max(0, m.def.physArmor * (1 - m.shredF)) : m.def.physArmor;
    G.hbars.push({
      x: m.x,
      y: m.y + m.def.top * sc / m.def.scale + 0.22,
      z: m.z,
      f: sat(m.hp / m.maxHp),
      boss: !!m.def.boss,
      man: false,
      monsterType: m.def.boss ? m.type : null,
      physArmor,
      magicRes: m.def.magicRes,
    });
  }
}

export interface SpawnFootmanOptions {
  s?: number;
  lat?: number;
  slot?: number;
  hp?: number;
  dmg?: number;
  tempLife?: number;
  isReinforce?: boolean;
}

export function spawnFootman(tower: TowerEntity | null, opts?: SpawnFootmanOptions): Footman {
  const B = G.B;
  const lvl = tower ? tower.lvl : 0;
  const up = getUpgradeBonuses(G.upgrades);
  const lvlCap = Math.min(2, lvl);
  const br = tower?.branch ? DATA.towers.branches[tower.branch] : null;
  const baseHp = br?.hp ?? tower?.def.hp?.[lvlCap] ?? opts?.hp ?? DATA.combat.footman.defaultHp;
  const baseDmg = br ? br.dmg : (tower?.def.dmg[lvlCap] ?? opts?.dmg ?? DATA.combat.footman.defaultDmg);
  const hpVal = opts?.hp ?? Math.round(baseHp * (tower ? up.barracksHpMul : 1));
  const dmgVal = opts?.dmg ?? baseDmg;
  const door = tower ? tower.w(tower.mounts.door!, {}) : pathAt(B, opts?.s ?? B.L * 0.5, _fp);
  let slot = opts?.slot ?? 0;
  if (tower) {
    const used = tower.men.map(f => f.slot);
    slot = 0;
    while (used.includes(slot)) slot++;
  }
  const f: Footman = {
    isMan: true,
    tower,
    slot,
    rallyS: tower ? tower.rallyS : opts?.s ?? B.L * 0.5,
    x: door.x,
    y: door.y,
    z: door.z,
    yaw: tower ? tower.yaw : Math.atan2(-((door as { tx?: number }).tx || 0), -((door as { tz?: number }).tz || 1)),
    ph: 0,
    mv: 0,
    atk: -1,
    flinch: 0,
    flash: 0,
    hp: hpVal,
    maxHp: hpVal,
    dmg: dmgVal,
    rad: 0.26,
    mass: 7,
    s: tower ? tower.pad.s : opts?.s ?? B.L * 0.5,
    lat: opts?.lat ?? 0,
    onRoad: !tower,
    state: tower ? 'march' : 'ready',
    target: null,
    cd: rr(0.2, 0.6),
    torch: !!tower && slot === 0,
    gone: false,
    dead: false,
    vf: 0,
    scale: tower ? 0.9 + lvl * 0.05 : 0.95,
    struck: false,
    alive: true,
    lI: tower && slot === 0 ? 32 : 0,
    lx: 0,
    ly: 0,
    lz: 0,
    lseed: rnd() * 9,
    flame: null,
    leave: false,
    lvlUp: false,
    weapon: null,
    shield: null,
    age: 0,
    foes: 0,
    hitAt: -9,
    tempLife: opts?.tempLife,
    isReinforce: opts?.isReinforce,
  };
  if (f.torch) f.flame = addFlame({ x: door.x, y: -50, z: door.z, size: 0.34, embers: 0.45, glow: 0.8 });
  if (tower) tower.men.push(f);
  G.men.push(f);
  return f;
}

export function killFootman(f: Footman, dx: number, dz: number): void {
  f.dead = true;
  f.alive = false;
  f.gone = true;
  if (f.flame) {
    fxEmbers(f.flame.x, f.flame.y, f.flame.z, 6, 0.1);
    removeFlame(f.flame);
    f.flame = null;
  }
  f.weapon = KIT.item.blade;
  if (!f.torch) f.shield = KIT.item.shieldH;
  shatter(e => rigHuman(KIT.foot, SPEC.foot, e), f, [(dx || 0) * 1.6, 0.8, (dz || 0) * 1.6], { spread: 0.9, life: 0.8 });
  fxDust(f.x, f.y + 0.1, f.z, 3, 0.5, { a: 0.35 });
  sfx('footmanDie', f.x, f.z, 0.8);
}

export function slotPos(f: Footman, out: { x: number; y: number; z: number; tx: number; tz: number }) {
  const B = G.B;
  const tw = f.tower;
  const n = tw ? tw.def.n![tw.lvl] : 2;
  const lat = (n === 2 ? [-0.48, 0.48] : [-0.66, 0, 0.66])[f.slot % n] || 0;
  const rs = tw ? tw.rallyS : (f.rallyS ?? f.s);
  const p = pathAt(B, rs, out);
  p.x += -p.tz * lat;
  p.z += p.tx * lat;
  return p;
}

export function footmanThink(f: Footman, dt: number): void {
  const B = G.B;
  const tw = f.tower;
  const fm = DATA.combat.footman;
  f.age += dt;
  if (f.tempLife !== undefined) {
    f.tempLife -= dt;
    if (f.tempLife <= 0) f.leave = true;
  }
  if (f.lvlUp && tw) {
    f.lvlUp = false;
    const d = tw.def;
    const up = getUpgradeBonuses(G.upgrades);
    const r = f.hp / f.maxHp;
    const br = tw.branch ? DATA.towers.branches[tw.branch] : null;
    const baseHp = br?.hp ?? d.hp![Math.min(2, tw.lvl)];
    const baseDmg = br ? br.dmg : d.dmg[Math.min(2, tw.lvl)];
    f.maxHp = Math.round(baseHp * up.barracksHpMul);
    f.hp = f.maxHp * Math.max(r, 0.6);
    f.dmg = baseDmg;
    f.scale = 0.9 + Math.min(3, tw.lvl) * 0.05;
  }
  if (tw && !tw.alive) f.leave = true;
  let gx: number;
  let gz: number;
  let face: number | null = null;
  const speed = fm.speed;
  let fighting = false;
  const rally = slotPos(f, _fp);
  const rs = tw ? tw.rallyS : (f.rallyS ?? f.s);
  if (f.leave) {
    f.gone = true;
    f.alive = false;
    if (f.flame) {
      removeFlame(f.flame);
      f.flame = null;
    }
    fxDust(f.x, f.y + 0.3, f.z, 4, 0.6);
    return;
  }
  let m = f.target;
  if (m && (m.dead || m.hp <= 0 || Math.abs(m.s - rs) > fm.leashRange || m.dying)) {
    if (m.foe === f) m.foe = null;
    m.men = Math.max(0, m.men - 1);
    m = f.target = null;
  }
  if (!m && f.state !== 'march') {
    let best: Monster | null = null;
    let bd = 1e9;
    for (const q of G.mons) {
      if (q.dead || q.fly || q.hp <= 0 || !q.vis || q.dying || q.def.ghost) continue;
      if (Math.abs(q.s - rs) > fm.engageRange) continue;
      const d = dist2(f.x, f.z, q.x, q.z) + q.men * 6;
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    if (best) {
      m = f.target = best;
      best.men++;
    }
  }
  if (m) {
    const p = pathAt(B, m.s, _ap);
    const reach = m.rad + f.rad + 0.14;
    gx = m.x + p.tx * reach;
    gz = m.z + p.tz * reach;
    const d = Math.hypot(m.x - f.x, m.z - f.z);
    face = Math.atan2(m.x - f.x, m.z - f.z);
    if (d < reach + 0.3) {
      fighting = true;
      if (!m.foe && !m.def.slip) m.foe = f;
      if (d < reach + 0.12) {
        gx = f.x;
        gz = f.z;
      }
    }
  } else {
    gx = rally.x;
    gz = rally.z;
    if (f.state === 'march' && Math.hypot(gx - f.x, gz - f.z) < 0.2) f.state = 'ready';
  }
  const dx = gx - f.x;
  const dz = gz - f.z;
  const dl = Math.hypot(dx, dz);
  if (dl > 0.06) {
    const st = Math.min(dl, speed * dt);
    f.x += dx / dl * st;
    f.z += dz / dl * st;
    f.ph += st * 6.2;
    f.mv = damp(f.mv, 1, 12, dt);
    if (!fighting) face = Math.atan2(dx, dz);
  } else {
    f.mv = damp(f.mv, 0, 10, dt);
    if (!m) {
      const p = pathAt(B, rs, _ap);
      face = Math.atan2(-p.tx, -p.tz);
    }
  }
  if (face !== null) f.yaw = angDamp(f.yaw, face, 12, dt);
  f.cd -= dt;
  if (f.atk >= 0) {
    f.atk += dt / 0.58;
    if (f.atk >= 0.5 && !f.struck) {
      f.struck = true;
      if (m && !m.dead && Math.hypot(m.x - f.x, m.z - f.z) < m.rad + f.rad + 0.75) strike(f, m, f.dmg, true);
    }
    if (f.atk >= 1) {
      f.atk = -1;
      f.cd = rr(0.3, 0.5);
    }
  } else if (fighting && f.cd <= 0) {
    f.atk = 0;
    f.struck = false;
  }
  f.flash = Math.max(0, f.flash - dt * 7);
  f.flinch = Math.max(0, f.flinch - dt * 4.5);
  const palTraits = DATA.towers.branches.paladin.traits;
  const healMul = tw?.branch === 'paladin' ? (palTraits.healRate ?? fm.paladinHealRate) : fm.baseHealRate;
  if (!fighting && !m && !f.dead && f.hp < f.maxHp && G.t - (f.hitAt ?? -9) > fm.healDelay) {
    f.hp = Math.min(f.maxHp, f.hp + f.maxHp * healMul * dt);
  }
  const q = pathNear(B, f.x, f.z, f.s, 20);
  f.s = q.s;
  f.lat = q.lat;
  f.onRoad = Math.abs(q.lat) < ROAD_HALF + 0.3;
  f.y = f.onRoad ? B.py[q.i] + 0.03 : B.heightAt(f.x, f.z);
}

const _barbHits = new WeakMap<Footman, number>();

export function strike(a: Footman | Monster, b: Monster | Footman | HeroState, dmg: number, byMan: boolean): void {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l = Math.hypot(dx, dz) || 1;
  const mx = (a.x + b.x) / 2;
  const mz = (a.z + b.z) / 2;
  const mA = a as Monster;
  const big = !byMan && !!(mA.def && mA.def.boss);
  const my = a.y + (byMan ? 0.85 : (mA.hitH || 0.7) * (big ? 0.6 : 1)) + 0.1;
  const rx = Math.cos(CAM.yaw);
  const rz = -Math.sin(CAM.yaw);
  const se = Math.sin(CAM.elev);
  const ux = -se * Math.sin(CAM.yaw);
  const uz = -se * Math.cos(CAM.yaw);
  const rot = Math.atan2(dx * ux + dz * uz, dx * rx + dz * rz);
  const blade = byMan || (!byMan && mA.def && mA.def.blade) || big;
  if (blade) fxTimed(7, mx, my, mz, big ? 4.2 : 1.55, big ? 4.2 : 1.55, byMan ? 2.2 : 2.0, byMan ? 2.2 : 1.7, byMan ? 2.4 : 1.3, 0.9, 0.2, { rot });
  if (byMan) {
    const man = a as Footman;
    const target = b as Monster;
    const metal = !!target.def.armor || (target.def.death === 'bones' && rnd() < 0.4);
    fxSparks(target.x - dx / l * target.rad, my, target.z - dz / l * target.rad, metal ? 7 : 3, 3.6, 3, 2.3, 1.2, { size: 0.055, grav: 7 });
    sfx(metal ? 'clash' : 'slash', mx, mz, 0.7, rnd());
    hitMonster(target, dmg, 'sword', dx / l, dz / l, man.tower, { dmgType: 'physical' });
    if (man.tower?.branch === 'barbarian') {
      const bt = DATA.towers.branches.barbarian.traits;
      const every = bt.cleaveEvery ?? DATA.combat.footman.barbCleaveEvery;
      const mul = bt.cleaveMul ?? DATA.combat.footman.barbCleaveMul;
      const rSq = bt.cleaveRadiusSq ?? DATA.combat.footman.barbCleaveRadiusSq;
      const cnt = (_barbHits.get(man) || 0) + 1;
      _barbHits.set(man, cnt);
      if (cnt % every === 0) {
        fxTimed(4, man.x, man.y + 0.1, man.z, 3.8, 3.8, 2.3, 0.7, 0.35, 0.85, 0.32, { ground: true });
        for (const o of G.mons) {
          if (o !== target && !o.dead && !o.fly && o.dying <= 0 && dist2(o.x, o.z, man.x, man.z) < rSq) {
            hitMonster(o, dmg * mul, 'sword', (o.x - man.x) * 0.5, (o.z - man.z) * 0.5, man.tower, { dmgType: 'physical' });
          }
        }
      }
    }
    if (man.tower) man.tower.recent += dmg * 0.5;
  } else if ('isHero' in b && b.isHero) {
    damageHero(b, dmg, dx / l, dz / l);
  } else {
    const target = b as Footman;
    const up = getUpgradeBonuses(G.upgrades);
    const fm = DATA.combat.footman;
    if (big) {
      fxDust(target.x, target.y + 0.1, target.z, 10, 1.4, { speed: 3 });
      FX.shake = Math.min(1.2, FX.shake + 0.5);
      sfx('bossStep', target.x, target.z, 1, 1);
      fxTimed(4, target.x, target.y + 0.08, target.z, 4.5, 4.5, 1.2, 0.9, 0.6, 0.5, 0.35, { ground: true });
    }
    const hitList = big ? G.men.filter(f => !f.dead && Math.hypot(f.x - target.x, f.z - target.z) < 1.5) : [target];
    const palArmor = DATA.towers.branches.paladin.traits.armor ?? fm.paladinArmor;
    for (const f of hitList) {
      const arm = clamp((f.tower?.branch === 'paladin' ? palArmor : 0) + up.barracksArmor, 0, fm.maxArmor);
      f.hp -= dmg * (1 - arm);
      f.flash = 1;
      f.flinch = 1;
      f.hitAt = G.t;
      if (!f.torch && rnd() < 0.65) {
        fxSparks(f.x - dx / l * 0.2, my, f.z - dz / l * 0.2, 5, 3.2, 3, 2.3, 1.3, { size: 0.055, grav: 7 });
        if (f === target) sfx('clash', mx, mz, 0.6, rnd());
      } else if (f === target) sfx('slash', mx, mz, 0.55, rnd());
      if (f.hp <= 0) killFootman(f, dx / l, dz / l);
    }
  }
}

export function drawFootman(f: Footman): void {
  f.weapon = KIT.item.blade;
  f.shield = f.torch ? null : KIT.item.shieldH;
  f.wScale = 1;
  rigHuman(KIT.foot, SPEC.foot, f);
  if (f.torch && f.flame) {
    const p = RIGOUT.torch;
    f.flame.x = p.x;
    f.flame.y = p.y;
    f.flame.z = p.z;
    f.lx = p.x;
    f.ly = p.y + 0.2;
    f.lz = p.z;
  }
  if (f.hp < f.maxHp) G.hbars.push({ x: f.x, y: f.y + 1.55 * f.scale, z: f.z, f: sat(f.hp / f.maxHp), boss: false, man: true });
}

type RoadUnit = Monster | Footman | HeroState;
const _units: RoadUnit[] = [];

function isFootman(u: RoadUnit): u is Footman {
  return 'isMan' in u && u.isMan === true;
}

function isHero(u: RoadUnit): u is HeroState {
  return 'isHero' in u && u.isHero === true;
}

export function updateUnits(dt: number): void {
  const B = G.B;
  const mons = G.mons;
  const men = G.men;
  const L = B.L;
  const maxLatBase = ROAD_HALF + 0.04;
  for (let i = men.length - 1; i >= 0; i--) {
    const f = men[i];
    if (f.gone) {
      swapRemove(men, i);
      continue;
    }
    footmanThink(f, dt);
    if (f.gone) swapRemove(men, i);
  }
  _units.length = 0;
  for (const m of mons) {
    m.haste = 0;
    if (!m.dead && !m.fly && !m.def.ghost) _units.push(m);
  }
  for (const d of mons) {
    if (!d.dead && d.def.aura && d.vis && !d.dying) {
      for (const m of mons) if (m !== d && !m.dead && !m.fly && !m.def.boss && Math.abs(m.s - d.s) < d.def.aura[0]) m.haste = d.def.aura[1];
    }
  }
  for (const f of men) if (!f.dead && f.onRoad) _units.push(f);
  if (G.hero && !G.hero.dead && G.hero.onRoad) _units.push(G.hero);
  const U = _units;
  const nu = U.length;
  for (const m of mons) {
    if (m.dead) continue;
    m.flash = Math.max(0, m.flash - dt * 7);
    m.flinch = Math.max(0, m.flinch - dt * 4.2);
    if (m.slowT > 0) {
      m.slowT -= dt;
      if (m.slowT <= 0) m.slowF = 0;
    }
    if (m.shredT > 0) {
      m.shredT -= dt;
      if (m.shredT <= 0) m.shredF = 0;
    }
    if (m.rootT > 0) m.rootT = Math.max(0, m.rootT - dt);
    if (m.poisonT > 0) {
      m.poisonT -= dt;
      hitMonster(m, m.poisonDps * dt, 'poison', 0, 0, null, { dmgType: 'true', silent: true });
      if (m.dead) continue;
    }
    if (m.fly) {
      updateBat(m, dt);
      continue;
    }
    const def = m.def;
    const maxLat = Math.max(0, maxLatBase - m.rad * 0.7);
    if (m.dying > 0) {
      m.dying -= dt;
      m.flinch = 0.5 + 0.5 * Math.sin(m.dying * 22);
      m.mv = 0;
      m.atk = -1;
      m.y -= dt * 0.12;
      if (rnd() < dt * 14) fxDust(m.x + rr(-0.8, 0.8), m.y + rr(0.4, 2.6), m.z + rr(-0.8, 0.8), 1, 0.7, { a: 0.4 });
      if (m.dying <= 0) finishBoss(m);
      continue;
    }
    if (m.foe && (m.foe.dead || (!('isHero' in m.foe) && m.foe.gone))) m.foe = null;
    if (def.explode && m.foe) {
      m.hp = 0;
      killMonster(m, 'blast', 0, 0, null);
      continue;
    }
    if (def.regen && m.hp < m.maxHp && G.t - m.hitAt > 2.2) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * def.regen * dt);
    if (def.ghost) {
      m.gT = (m.gT + dt) % (def.ghost[0] + def.ghost[1]);
      m.eth = m.gT < def.ghost[0];
    }
    if (def.aura) {
      const b0 = m.beat;
      m.beat += dt * 7.5;
      if (m.vis && Math.floor(m.beat / TAU) !== Math.floor(b0 / TAU)) fxTimed(4, m.x, m.y + 0.08, m.z, def.aura[0] * 1.5, def.aura[0] * 1.5, 1.4, 0.5, 0.2, 0.22, 0.5, { ground: true });
    }
    if (m.cast > 0) m.cast = Math.max(0, m.cast - dt * 1.1);
    if (def.summon && m.vis) {
      m.sumT -= dt;
      if (m.sumT <= 0 && m.sumN < def.summon.max && mons.length < DATA.waves.scaling.maxSummonMonsters) {
        const sm = def.summon;
        m.sumT = sm.every;
        m.sumN++;
        m.cast = 1;
        sfx('ignite', m.x, m.z, 0.7, 0.3);
        for (let i = 0; i < sm.n; i++) {
          const q = spawnMonster(sm.type, { s: Math.max(0.5, m.s - 0.6 - 0.3 * i - (def.boss ? 1.2 : 0)), lat: clamp(m.lat + (i - (sm.n - 1) / 2) * 0.8 + rr(-0.1, 0.1), -0.9, 0.9), hpMul: (m.maxHp / def.hp) * sm.hp, pop: 1 });
          fxTimed(4, q.x, q.y + 0.08, q.z, 1.8, 1.8, 0.4, 1.6, 0.7, 0.6, 0.5, { ground: true });
          fxDust(q.x, q.y + 0.1, q.z, 4, 0.6, { a: 0.4, c: [0.2, 0.34, 0.24] });
        }
      }
    }
    if (def.stomp && m.vis) {
      m.stT -= dt;
      if (m.stT <= 0) {
        const sp = def.stomp;
        m.stT = sp.every;
        FX.shake = Math.min(1.2, FX.shake + 0.8);
        sfx('bossStep', m.x, m.z, 1.2, 1);
        sfx('roar', m.x, m.z, 0.6, 0.4);
        fxTimed(4, m.x, m.y + 0.08, m.z, sp.r * 2, sp.r * 2, 0.6, 1.2, 2.2, 0.8, 0.7, { ground: true });
        fxDust(m.x, m.y + 0.1, m.z, 16, 1.8, { speed: 4, c: [0.6, 0.7, 0.85] });
        lightFlash(m.x, m.y + 1.5, m.z, 0x8fc8ff, 300, 0.5, 16);
        for (const tw of G.towers) {
          if (tw.alive && tw.state === 'active' && dist2(tw.x, tw.z, m.x, m.z) < sp.r * sp.r) {
            tw.stun = sp.stun;
            fxTimed(5, tw.x, tw.y + 2, tw.z, 3, 3, 0.6, 1.2, 2.4, 0.9, 0.3);
          }
        }
      }
    }
    let want = def.spd * m.spdMul * (1 - m.slowF) * (1 + m.haste);
    let hopMul = 1;
    if (def.frenzy) want *= 1 + def.frenzy * (1 - m.hp / m.maxHp);
    if (def.enrage && m.hp < m.maxHp * def.enrage[0]) {
      want *= def.enrage[1];
      if (!m.rage) {
        m.rage = true;
        sfx('roar', m.x, m.z, 1, 0.9);
        fxEmbers(m.x, m.y + 2, m.z, 40, 1.2);
        FX.shake = Math.min(1.2, FX.shake + 0.6);
      }
    }
    if (def.hop) {
      if (!m.foe) m.hop = (m.hop + dt * def.hop[0] * (1 - m.slowF * 0.6)) % 1;
      hopMul = (m.hop > 0.22 && m.hop < 0.62) ? def.hop[1] : 0.1;
    }
    let v = m.rootT > 0 ? 0 : want * hopMul;
    let obstacle: RoadUnit | null = null;
    let og = 9;
    if (def.boss) {
      if (!m.foe) for (const f of men) if (!f.dead && f.onRoad && f.s > m.s - 0.3 && f.s - m.s < 1.9 && Math.abs(f.lat - m.lat) < 1.4) { m.foe = f; break; }
      if (m.foe) v *= DATA.combat.bossBlockedSpeedMul;
    } else if (m.foe) v = 0;
    else if (!def.ghost) {
      for (let j = 0; j < nu; j++) {
        const o = U[j];
        if (o === m || (def.slip && isFootman(o))) continue;
        const ds = o.s - m.s;
        if (ds <= 0 || ds > 1.7 + m.rad + o.rad) continue;
        if (Math.abs(o.lat - m.lat) > (m.rad + o.rad) * 0.92) continue;
        const gap = ds - (m.rad + o.rad);
        const lim = Math.max(0, (o.vf || 0) + gap * 2.6);
        if (lim < v) {
          v = lim;
          obstacle = o;
          og = gap;
        }
      }
    }
    if (!m.foe && obstacle && (isFootman(obstacle) || isHero(obstacle)) && og < 0.3 && obstacle.foes < DATA.combat.maxBlockersPerFoe) m.foe = obstacle as Footman;
    if (obstacle && v < want * 0.55 && !m.foe) {
      if (m.laneT === undefined || m.laneT <= 0) {
        m.laneT = 0.35;
        const first = rnd() < 0.5 ? 1 : -1;
        for (const d of [first * 0.5, -first * 0.5, first * 1.0, -first * 1.0]) {
          const cand = clamp(m.lat + d, -maxLat, maxLat);
          if (Math.abs(cand - m.lat) < 0.2) continue;
          let free = true;
          for (let j = 0; j < nu && free; j++) {
            const o = U[j];
            if (o === m) continue;
            const ds = o.s - m.s;
            if (ds < -0.5 - o.rad || ds > 1.3 + o.rad) continue;
            if (Math.abs(o.lat - cand) < (m.rad + o.rad) * 0.97) free = false;
          }
          if (free) {
            m.lane = cand;
            break;
          }
        }
      } else m.laneT -= dt;
    } else if (!obstacle) m.lane = damp(m.lane, m.home, 0.25, dt);
    m.vf = v;
    m.spdNow = damp(m.spdNow, want * (m.foe ? (def.boss ? 0.55 : 0) : 1), 3, dt);
    const kd = Math.exp(-7 * dt);
    m.s += (v - m.ks * 0) * dt + m.ks * dt;
    m.lat += m.kl * dt;
    m.ks *= kd;
    m.kl *= kd;
    m.lat += clamp(m.lane - m.lat, -1.3 * dt, 1.3 * dt);
    m.lat = clamp(m.lat, -maxLat, maxLat);
    m.s = Math.max(0.3, m.s);
    const moved = v * dt;
    if (def.death === 'fur' || def.death === 'bug') m.ph += moved * (def.boss ? 2.4 : def.death === 'bug' ? 9 / Math.sqrt(m.scale) : 7.5 / m.scale);
    else if (def.boss) m.ph += moved * 6.0 / m.scale * 1.15;
    else m.ph += moved * 5.6 / (m.scale || 1);
    m.mv = damp(m.mv, sat(v / (want * 0.5 + 0.01)), 10, dt);
    m.cd -= dt;
    if (m.atk >= 0) {
      m.atk += dt / def.atkT * 1.7;
      if (m.atk >= 0.5 && !m.struck) {
        m.struck = true;
        const f = m.foe;
        if (f && !f.dead && Math.hypot(f.x - m.x, f.z - m.z) < m.rad + f.rad + (def.boss ? 1.4 : 0.8)) strike(m, f, def.dmg * G.dmgMul, false);
      }
      if (m.atk >= 1) {
        m.atk = -1;
        m.cd = def.atkT * rr(0.35, 0.5);
      }
    } else if (m.foe && m.cd <= 0) {
      m.atk = 0;
      m.struck = false;
      if (def.boss) sfx('roar', m.x, m.z, 0.5, 0.7);
    }
    if (def.boss && v > 0.05) {
      const st = Math.floor(m.ph / PI);
      if (st !== m.step) {
        m.step = st;
        const p = pathAt(B, m.s, _ap);
        const sd = (st & 1) ? 1 : -1;
        const fxp = m.x - p.tz * sd * 0.5;
        const fzp = m.z + p.tx * sd * 0.5;
        fxDust(fxp, m.y + 0.05, fzp, 7, 1.0, { speed: 2.2 });
        FX.shake = Math.min(1.1, FX.shake + 0.4);
        sfx('bossStep', m.x, m.z, 1, 0.6);
        FX.decals?.add(B.heightAt, fxp, fzp, 0.55, 0.02, 0.017, 0.015, 0.5, 9);
      }
    }
    if (m.s >= L - 0.35) {
      leak(m);
      continue;
    }
  }
  for (const u of U) if (isFootman(u) || isHero(u)) u.foes = 0;
  for (const m of mons) if (!m.dead && m.foe) m.foe.foes++;
  for (const m of mons) {
    if (m.dead || m.fly) continue;
    const p = pathAt(B, m.s, _ap);
    m.x = p.x - p.tz * m.lat;
    m.z = p.z + p.tx * m.lat;
    m.y = p.y + 0.02 - (m.dying > 0 ? (1.9 - m.dying) * 0.15 : 0);
    m._tx = p.tx;
    m._tz = p.tz;
    m._x0 = m.x;
    m._z0 = m.z;
  }
  for (let i = 0; i < nu; i++) {
    const a = U[i];
    if (a.dead) continue;
    for (let j = i + 1; j < nu; j++) {
      const b = U[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const rs = a.rad + b.rad;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rs * rs || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const ov = (rs - d) * 0.6;
      const ma = isFootman(a) ? (a.target ? 9 : 4) : isHero(a) ? 14 : a.mass;
      const mb = isFootman(b) ? (b.target ? 9 : 4) : isHero(b) ? 14 : b.mass;
      const wa = mb / (ma + mb);
      const wb = ma / (ma + mb);
      a.x -= dx / d * ov * wa;
      a.z -= dz / d * ov * wa;
      b.x += dx / d * ov * wb;
      b.z += dz / d * ov * wb;
    }
  }
  for (const m of mons) {
    if (m.dead || m.fly) continue;
    const dx = m.x - m._x0!;
    const dz = m.z - m._z0!;
    const maxLat = Math.max(0, maxLatBase - m.rad * 0.7);
    if (dx || dz) {
      m.s = Math.max(0.3, m.s + clamp(dx * m._tx! + dz * m._tz!, -0.12, 0.12));
      m.lat = clamp(m.lat + (-dx * m._tz! + dz * m._tx!), -maxLat, maxLat);
    }
    const p = pathAt(B, m.s, _ap);
    m.x = p.x - p.tz * m.lat;
    m.z = p.z + p.tx * m.lat;
    let yaw = Math.atan2(p.tx, p.tz);
    if (m.foe) yaw = Math.atan2(m.foe.x - m.x, m.foe.z - m.z);
    m.yaw = angDamp(m.yaw, yaw, m.def.boss ? 4 : 9, dt);
    m.prog = m.s / L;
    if (!m.vis && m.s > B.cave.s + 1.7) {
      m.vis = true;
      UI.sawMonster(m.type);
    }
    if (m.pop > 0) m.pop = Math.max(0, m.pop - dt * 3);
  }
}

export function updateBat(m: Monster, dt: number): void {
  const B = G.B;
  const b = B.beacon;
  const def = m.def;
  const v = def.spd * m.spdMul * (1 - m.slowF);
  m.s = Math.min(B.L, m.s + v * dt);
  const f = clamp(m.s / PATH_STEP, 0, B.n - 1.001);
  const i = Math.floor(f);
  const u = f - i;
  const dxp = B.ax[i + 1] - B.ax[i];
  const dzp = B.az[i + 1] - B.az[i];
  const dl = Math.hypot(dxp, dzp) || 1;
  const lat = m.side! + Math.sin(G.t * (def.glow ? 2.6 : 1.7) + m.lseed * 3) * (def.glow ? 0.7 : 0.45);
  const e = sat((m.s - (B.L - 6)) / 6);
  const e2 = e * e * (3 - 2 * e);
  const tx = lerp(lerp(B.ax[i], B.ax[i + 1], u) - dzp / dl * lat, b.x, e2);
  const tz = lerp(lerp(B.az[i], B.az[i + 1], u) + dxp / dl * lat, b.z, e2);
  let vx = (tx - m.x) * 4;
  let vz = (tz - m.z) * 4;
  const sp = Math.hypot(vx, vz);
  const cap = v * 2.2 + 0.5;
  if (sp > cap) {
    vx *= cap / sp;
    vz *= cap / sp;
  }
  m.vx = damp(m.vx, vx, 8, dt);
  m.vz = damp(m.vz, vz, 8, dt);
  m.x += m.vx * dt;
  m.z += m.vz * dt;
  const ground = B.heightAt(m.x, m.z);
  const k = sat((m.s - B.cave.s - 1.5) / 2.5);
  let top = Math.max(B.topAt(m.x, m.z), B.topAt(m.x + m.vx * 0.45, m.z + m.vz * 0.45));
  for (const t of G.towers) if (t.alive && dist2(t.x, t.z, m.x + m.vx * 0.3, m.z + m.vz * 0.3) < 3.2) top = Math.max(top, t.y + (t.mounts ? t.mounts.top : 2.5) + 0.4);
  let wantY = Math.max(ground + m.alt!, lerp(ground + m.alt!, top + (def.glow ? 0.45 : 0.7), k)) + (def.glow ? Math.sin(G.t * 2.3 + m.lseed * 5) * 0.3 : 0);
  wantY = lerp(wantY, b.y - 0.2, e2 * e2);
  m.y = damp(m.y, wantY, wantY > m.y ? 5 : 2.2, dt);
  if (sp > 0.05) m.yaw = angDamp(m.yaw, Math.atan2(m.vx, m.vz), 8, dt);
  m.ph += dt * def.flap!;
  m.prog = m.s / B.L * 0.98;
  if (e >= 1 && (dist2(b.x, b.z, m.x, m.z) < 0.8 || (m.endT = (m.endT || 0) + dt) > 3)) leak(m);
}

export function leak(m: Monster): void {
  const B = G.B;
  const n = m.def.lives;
  G.lives = Math.max(0, G.lives - n);
  G.leaks++;
  G.waveLeaks++;
  G.leakTypes[m.type] = (G.leakTypes[m.type] || 0) + n;
  LT.beaconGutter = 1;
  UI.hurt = 1;
  if (m.fly) {
    fxSparks(m.x, m.y, m.z, 14, 5, 3, 1.4, 0.4);
    fxSmoke(m.x, m.y, m.z, 0, 1, 0, 1.2, 0.5, 0.8, 0.2, 0.2, 0.2, 0.6);
  } else {
    for (let i = 0; i < 6; i++) fxSmoke(m.x + rr(-0.3, 0.3), m.y + rr(0.2, 1), m.z + rr(-0.3, 0.3), rr(-0.4, 0.4), rr(0.2, 0.8), rr(-0.4, 0.4), rr(0.6, 1.2), 0.5, 0.7, 0.05, 0.05, 0.07, 0.7, { drag: 2 });
  }
  fxEmbers(B.beacon.x, B.beacon.y, B.beacon.z, 26, 0.5);
  sfx('leak', B.gate.x, B.gate.z, 1);
  removeMonster(m);
}
