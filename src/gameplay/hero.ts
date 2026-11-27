import { G } from '@/core/state';
import { CAM } from '@/core/camera';
import type { HeroState, Monster } from '@/core/types';
import { angDamp, clamp, damp, dist2, rnd, rr, sat } from '@/core/util';
import { sfx } from '@/audio/sfx';
import { FX, fxDust, fxEmbers, fxSparks, fxTimed, lightFlash } from '@/render/fx';
import { BH, ROAD_HALF } from '@/world/layout';
import { pathAt, pathNear } from '@/world/terrain';
import { KIT, SPEC, rigHuman } from '@/entities/rig';
import { getUpgradeBonuses } from '@/gameplay/campaign';
import { hitMonster, pushFloat } from '@/gameplay/monsters';
import { DATA } from '@/data';

const _hp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

export function initHero(): HeroState {
  const B = G.B;
  const hd = DATA.hero;
  const b = getUpgradeBonuses(G.upgrades);
  const startS = clamp(B.L - 6.5, B.cave.s + 2.5, B.L - 2.2);
  const p = pathAt(B, startS, _hp);
  const maxHp = Math.round(hd.baseHp * b.heroHpMul);
  const dmg = Math.round(hd.baseDmg * b.heroDmgMul);
  const hero: HeroState = {
    isHero: true,
    x: p.x,
    y: p.y + 0.03,
    z: p.z,
    yaw: Math.atan2(-p.tx, -p.tz),
    ph: 0,
    mv: 0,
    atk: -1,
    flinch: 0,
    flash: 0,
    hp: maxHp,
    maxHp,
    dmg,
    armor: hd.armor,
    lvl: 1,
    xp: 0,
    nextXp: hd.baseNextXp,
    rad: 0.34,
    scale: 1.24,
    alive: true,
    dead: false,
    respawnT: 0,
    skillCd: hd.skill.initialCd,
    skillMaxCd: hd.skill.maxCd,
    hitAt: -9,
    rallyX: p.x,
    rallyZ: p.z,
    rallyS: startS,
    target: null,
    struck: false,
    cd: 0.2,
    torch: false,
    flame: null,
    weapon: null,
    shield: null,
    wScale: 1.15,
    lI: 28,
    lx: p.x,
    ly: p.y + 1.1,
    lz: p.z,
    lseed: 3.7,
    foes: 0,
    onRoad: true,
    s: startS,
    lat: 0,
    vf: 0,
    helm: true,
    plate: true,
    crown: true,
    tint: [1.35, 1.08, 0.65],
  };
  G.hero = hero;
  return hero;
}

export function commandHero(wx: number, wz: number): boolean {
  const h = G.hero;
  if (!h || !G.B || G.phase !== 'play') return false;
  const x = clamp(wx, -BH + 1.2, BH - 1.2);
  const z = clamp(wz, -BH + 1.2, BH - 1.2);
  const near = pathNear(G.B, x, z, G.B.L * 0.5, G.B.n);
  h.rallyX = x;
  h.rallyZ = z;
  h.rallyS = clamp(near.s, G.B.cave.s + 1.5, G.B.L - 1.5);
  if (h.target && dist2(h.target.x, h.target.z, x, z) > 12) {
    if (h.target.foe === (h as unknown)) h.target.foe = null;
    h.target = null;
  }
  const gy = G.B.heightAt(x, z);
  fxTimed(4, x, gy + 0.12, z, 2.0, 2.0, 2.4, 1.85, 0.5, 0.9, 0.45, { ground: true });
  sfx('buildDone', x, z, 0.72, 0.8);
  return true;
}

export function grantHeroXp(amount: number, hero = G.hero): void {
  const hd = DATA.hero;
  if (!hero || hero.dead || hero.lvl >= hd.maxLevel || amount <= 0) return;
  hero.xp += amount;
  while (hero.xp >= hero.nextXp && hero.lvl < hd.maxLevel) {
    hero.xp -= hero.nextXp;
    hero.lvl++;
    hero.nextXp = Math.round(hero.nextXp * hd.xpGrowth);
    hero.maxHp += hd.hpPerLevel;
    hero.hp = hero.maxHp;
    hero.dmg += hd.dmgPerLevel;
    if (G.B && G.B.beacon) {
      fxEmbers(hero.x, hero.y + 1.1, hero.z, 22, 0.7);
      fxTimed(4, hero.x, hero.y + 0.12, hero.z, 2.6, 2.6, 2.5, 2.1, 0.6, 0.9, 0.6, { ground: true });
      lightFlash(hero.x, hero.y + 1.2, hero.z, 0xffd260, 220, 0.4, 10);
      pushFloat(hero.x, hero.y + 1.9, hero.z, `LV ${hero.lvl}`, '#ffe26a', 1.2);
      sfx('buildDone', hero.x, hero.z, 0.95, 1);
    }
  }
}

export function damageHero(h: HeroState, rawDmg: number, dx: number, dz: number): void {
  if (h.dead) return;
  const dmg = Math.max(1, rawDmg * (1 - h.armor));
  h.hp -= dmg;
  h.flash = 1;
  h.flinch = 1;
  h.hitAt = G.t;
  if (rnd() < 0.6) {
    fxSparks(h.x - dx * 0.25, h.y + 0.9, h.z - dz * 0.25, 5, 3.2, 2.8, 2.2, 1.1, { size: 0.055, grav: 7 });
    sfx('clash', h.x, h.z, 0.65, rnd());
  }
  if (h.hp <= 0) {
    const hd = DATA.hero;
    h.hp = 0;
    h.dead = true;
    h.alive = false;
    h.atk = -1;
    h.target = null;
    const b = getUpgradeBonuses(G.upgrades);
    h.respawnT = Math.max(hd.minRespawn, hd.baseRespawn - b.heroRespawnReduce);
    for (const m of G.mons) if (m.foe === (h as unknown)) m.foe = null;
    fxDust(h.x, h.y + 0.3, h.z, 10, 1.0, { speed: 2, a: 0.5 });
    sfx('footmanDie', h.x, h.z, 0.95);
  }
}

export function updateHero(dt: number): void {
  const h = G.hero;
  const B = G.B;
  if (!h || !B) return;
  if (h.dead) {
    h.respawnT -= dt;
    if (h.respawnT <= 0) {
      h.dead = false;
      h.alive = true;
      h.hp = h.maxHp;
      h.x = h.rallyX;
      h.z = h.rallyZ;
      h.y = B.heightAt(h.x, h.z);
      h.mv = 0;
      h.atk = -1;
      fxEmbers(h.x, h.y + 1.0, h.z, 18, 0.6);
      fxTimed(4, h.x, h.y + 0.12, h.z, 2.4, 2.4, 2.4, 1.9, 0.5, 0.9, 0.55, { ground: true });
      lightFlash(h.x, h.y + 1.2, h.z, 0xffd260, 200, 0.35, 10);
      sfx('horn', h.x, h.z, 0.75, 0.8);
    }
    return;
  }

  h.flash = Math.max(0, h.flash - dt * 7);
  h.flinch = Math.max(0, h.flinch - dt * 4.5);
  if (h.skillCd > 0) h.skillCd = Math.max(0, h.skillCd - dt);

  const hd = DATA.hero;
  let m = h.target;
  if (m && (m.dead || m.hp <= 0 || m.dying > 0 || dist2(m.x, m.z, h.rallyX, h.rallyZ) > hd.leashRadiusSq)) {
    if (m.foe === (h as unknown)) m.foe = null;
    m = h.target = null;
  }

  if (!m) {
    let best: Monster | null = null;
    let bd = hd.aggroRadiusSq;
    for (const q of G.mons) {
      if (q.dead || q.fly || q.hp <= 0 || !q.vis || q.dying > 0 || q.def.ghost) continue;
      const d = dist2(q.x, q.z, h.rallyX, h.rallyZ);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    if (best) m = h.target = best;
  }

  let gx = h.rallyX;
  let gz = h.rallyZ;
  let face: number | null = null;
  let fighting = false;

  if (m) {
    const reach = m.rad + h.rad + 0.25;
    const p = pathAt(B, m.s, _hp);
    gx = m.x + p.tx * reach;
    gz = m.z + p.tz * reach;
    const d = Math.hypot(m.x - h.x, m.z - h.z);
    face = Math.atan2(m.x - h.x, m.z - h.z);
    if (d < reach + 0.38) {
      fighting = true;
      if (!m.foe && !m.def.slip) m.foe = h as unknown as Monster['foe'];
      if (d < reach + 0.14) {
        gx = h.x;
        gz = h.z;
      }
    }
  }

  const dx = gx - h.x;
  const dz = gz - h.z;
  const dl = Math.hypot(dx, dz);
  const speed = hd.moveSpeed;
  if (dl > 0.08) {
    const st = Math.min(dl, speed * dt);
    h.x += (dx / dl) * st;
    h.z += (dz / dl) * st;
    h.ph += st * 5.6;
    h.mv = damp(h.mv, 1, 12, dt);
    if (!fighting) face = Math.atan2(dx, dz);
  } else {
    h.mv = damp(h.mv, 0, 10, dt);
  }
  if (face !== null) h.yaw = angDamp(h.yaw, face, 12, dt);

  // Sunfire Cleave active skill triggers when enemies cluster nearby
  if (h.skillCd <= 0 && fighting) {
    let nearCount = 0;
    for (const q of G.mons) {
      if (!q.dead && !q.fly && q.dying <= 0 && dist2(q.x, q.z, h.x, h.z) <= hd.skill.radiusSq) nearCount++;
    }
    if (nearCount >= 1) {
      h.skillCd = h.skillMaxCd;
      h.atk = 0;
      h.struck = true;
      const cleaveDmg = Math.round(h.dmg * hd.skill.dmgMul);
      fxTimed(4, h.x, h.y + 0.14, h.z, 5.2, 5.2, 2.8, 1.8, 0.35, 0.95, 0.45, { ground: true });
      fxEmbers(h.x, h.y + 0.9, h.z, 26, 1.4);
      lightFlash(h.x, h.y + 1.2, h.z, 0xffaa30, 320, 0.38, 13);
      sfx('explode', h.x, h.z, 0.85, 0.7);
      for (const q of G.mons) {
        if (q.dead || q.fly || q.dying > 0 || dist2(q.x, q.z, h.x, h.z) > hd.skill.radiusSq) continue;
        const qdx = q.x - h.x;
        const qdz = q.z - h.z;
        const ql = Math.hypot(qdx, qdz) || 1;
        hitMonster(q, cleaveDmg, 'sword', qdx / ql, qdz / ql, null, { dmgType: 'true', crit: true });
      }
      grantHeroXp(hd.skill.xpGain);
    }
  }

  h.cd -= dt;
  if (h.atk >= 0) {
    h.atk += dt / hd.atkDur;
    if (h.atk >= 0.5 && !h.struck) {
      h.struck = true;
      if (m && !m.dead && Math.hypot(m.x - h.x, m.z - h.z) < m.rad + h.rad + 0.9) {
        const mdx = m.x - h.x;
        const mdz = m.z - h.z;
        const ml = Math.hypot(mdx, mdz) || 1;
        const rx = Math.cos(CAM.yaw);
        const rz = -Math.sin(CAM.yaw);
        const se = Math.sin(CAM.elev);
        const ux = -se * Math.sin(CAM.yaw);
        const uz = -se * Math.cos(CAM.yaw);
        const rot = Math.atan2(mdx * ux + mdz * uz, mdx * rx + mdz * rz);
        fxTimed(7, (h.x + m.x) * 0.5, h.y + 0.95, (h.z + m.z) * 0.5, 2.0, 2.0, 2.6, 2.1, 0.9, 0.95, 0.22, { rot });
        fxSparks(m.x - (mdx / ml) * m.rad, h.y + 0.9, m.z - (mdz / ml) * m.rad, 6, 3.8, 3, 2.2, 1.0, { size: 0.06, grav: 7 });
        sfx('slash', h.x, h.z, 0.72, rnd());
        hitMonster(m, h.dmg, 'sword', mdx / ml, mdz / ml, null, { dmgType: 'physical' });
        grantHeroXp(hd.xp.onHit);
      }
    }
    if (h.atk >= 1) {
      h.atk = -1;
      h.cd = rr(hd.atkCdMin, hd.atkCdMax);
    }
  } else if (fighting && h.cd <= 0) {
    h.atk = 0;
    h.struck = false;
  }

  if (!fighting && !m && h.hp < h.maxHp && G.t - h.hitAt > hd.healDelay) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * hd.healRate * dt);
  }

  const q = pathNear(B, h.x, h.z, h.s, 20);
  h.s = q.s;
  h.lat = q.lat;
  h.onRoad = Math.abs(q.lat) < ROAD_HALF + 0.35;
  h.y = h.onRoad ? B.py[q.i] + 0.03 : B.heightAt(h.x, h.z);
  h.lx = h.x;
  h.ly = h.y + 1.1;
  h.lz = h.z;
}

export function drawHero(): void {
  const h = G.hero;
  if (!h || h.dead) return;
  h.weapon = KIT.item.blade;
  h.shield = KIT.item.shieldH;
  rigHuman(KIT.foot, SPEC.foot, h as unknown as Parameters<typeof rigHuman>[2]);
  FX.add.push(h.x, h.y + 0.08, h.z, 1.55, 1.55, 0, 0, 2.3, 1.75, 0.45, 0.38, 4, 0, 0.55, 1);
  G.hbars.push({
    x: h.x,
    y: h.y + 1.85 * h.scale,
    z: h.z,
    f: sat(h.hp / h.maxHp),
    boss: false,
    man: false,
    hero: true,
  });
}
