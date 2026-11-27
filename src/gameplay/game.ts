import type { Board, BoardPiece, GameMode, GamePhase, Pad, TowerBranch, TowerEntity, TowerKind, WavePreviewItem, WaveQueueEntry } from '@/core/types';
import { G } from '@/core/state';
import { HASH, clamp, damp, dist2, easeOut, lerp, rnd, rr, sat } from '@/core/util';
import { sfx } from '@/audio/sfx';
import { AU } from '@/audio/synth';
import { R } from '@/render/post';
import { toyBridge } from '@/platform/toyBridge';
import { FX, LT, addFlame, clearFX, fxDust, fxEmbers, fxSmoke, lightFlash, removeFlame } from '@/render/fx';
import { BIOME, BIOMES, setBiomeLook, updateBiomeLook } from '@/world/biome';
import { PATH_STEP } from '@/world/layout';
import { buildBoard, disposeBoard, setBoardCasting } from '@/world/terrain';
import { KIT, SPEC, clearDebris, rigHuman, shatter } from '@/entities/rig';
import { UI } from '@/ui/hud';
import { DATA } from '@/data';
import { CAMPAIGN_STAGES, calcStageStars, saveCampaignProgress } from './campaign';
import { calcBossHpMul, calcMonsterHpMul, calcWaveBudget, calcWaveEndGold, calcWavePace } from './formulas';
import { commandHero, initHero } from './hero';
import { MON, removeMonster, rigMonster, spawnMonster } from './monsters';
import { canCastSpell, castMeteor, castReinforce, reduceSpellCooldowns, resetSpells } from './spells';
import { BRANCH_DEF, TOWER, TOWER_BRANCHES, TOWER_KINDS, Tower, towerCost } from './towers';

export function summarizeWave(q: WaveQueueEntry[]): WavePreviewItem[] {
  const map = new Map<string, number>();
  for (const e of q) map.set(e.type, (map.get(e.type) || 0) + 1);
  return Array.from(map.entries()).map(([type, count]) => ({ type, count }));
}

export function isBossWaveIdx(k: number): boolean {
  return G.mode === 'campaign' ? k === G.stageWaves : k === DATA.campaign.endless.wavesPerLevel;
}

export function prepareNextWave(kNext: number): void {
  G.nextQueue = buildWave(kNext, G.level, isBossWaveIdx(kNext));
}

export function waveNumber(): number {
  const w = G.phase === 'rise' ? 1 : Math.max(1, G.k);
  const wpl = DATA.campaign.endless.wavesPerLevel;
  return G.mode === 'campaign' ? w : G.level * wpl + w;
}

function recordWaveScore(): number {
  const w = G.phase === 'rise' ? 1 : Math.max(1, G.k);
  const wpl = DATA.campaign.endless.wavesPerLevel;
  return G.mode === 'endless' ? G.level * wpl + w : G.stageIdx * wpl + w;
}

export const ROSTER: Record<string, [number, number, number, number, number, number]> = Object.fromEntries(
  Object.entries(DATA.waves.roster).map(([k, v]) => [k, [v.cost, v.min, v.max, v.gap, v.unlock, v.weight]])
);

export function waveMenu(k: number, level: number): Array<[string, number]> {
  const w = level * DATA.campaign.endless.wavesPerLevel + k;
  const bio = G.B.bio;
  const menu: Array<[string, number]> = [];
  for (const ty in ROSTER) {
    const r = ROSTER[ty];
    const mul = bio.mobs[ty] === undefined ? 1 : bio.mobs[ty];
    const un = Math.min(r[4], bio.early[ty] || 99);
    const wt = r[5] ? r[5] * mul : (bio.mobs[ty] || 0);
    if (w >= un && wt > 0) menu.push([ty, wt * (w === un && w > 1 ? 2.2 : 1)]);
  }
  return menu;
}

export function bossType(): string {
  const b = G.B.bio.boss;
  return b[Math.floor(G.level / BIOMES.length) % b.length];
}

export function buildWave(k: number, level: number, isBossOverride?: boolean): WaveQueueEntry[] {
  const q: WaveQueueEntry[] = [];
  const sc = DATA.waves.scaling;
  const boss = isBossOverride !== undefined ? isBossOverride : isBossWaveIdx(k);
  let budget = calcWaveBudget(k, level, G.press, boss);
  let heavy = 0;
  let air = budget * sc.airBudgetRatio;
  const hpMul = calcMonsterHpMul(k, level, G.press);
  const menu = waveMenu(k, level);
  const tot = menu.reduce((a, b) => a + b[1], 0);
  const pace = calcWavePace(level, G.press);
  let t = 0.6;
  if (boss) q.push({ t: 2.2, type: bossType(), hpMul: calcBossHpMul(level, G.press) });
  while (budget > 0) {
    let r = rnd() * tot;
    let type = 'skel';
    for (const [ty, w] of menu) {
      r -= w;
      if (r <= 0) {
        type = ty;
        break;
      }
    }
    let Rw = ROSTER[type];
    if (Rw[0] > budget + 5 || (Rw[0] >= 30 && heavy >= 1 + (level >> 1)) || (MON[type].fly && air <= 0)) {
      type = 'skel';
      Rw = ROSTER.skel;
    }
    if (Rw[0] >= 30) heavy++;
    const n = Math.floor(rr(Rw[1], Rw[2] + 0.999));
    const gap = Rw[3];
    for (let i = 0; i < n && budget > 0; i++) {
      q.push({ t, type, hpMul });
      t += gap * rr(0.8, 1.25) * pace;
      budget -= Rw[0];
      if (MON[type].fly) air -= Rw[0];
    }
    t += rr(1.1, 2.3) * (boss ? 1.4 : 1) * pace;
  }
  q.sort((a, b) => a.t - b.t);
  return q;
}

export function syncProgress(immediate = false): void {
  void toyBridge.saveCloudState(
    {
      bestWave: G.best,
      totalSlain: G.totalSlain,
      muted: AU.muted,
      updatedAt: Date.now(),
      stageStars: G.stageStars,
      upgrades: G.upgrades,
      endlessUnlocked: G.endlessUnlocked,
    },
    immediate
  );
  void toyBridge.submitBestWave(G.best);
}

export function startWave(): void {
  const stageTotal = G.mode === 'campaign' ? G.stageWaves : 5;
  G.k = G.k % stageTotal + 1;
  G.wave = waveNumber();
  const boss = isBossWaveIdx(G.k);
  G.queue = G.nextQueue.length ? G.nextQueue : buildWave(G.k, G.level, boss);
  G.nextQueue = [];
  const rec = recordWaveScore();
  if (rec > G.best) {
    G.best = rec;
    try {
      localStorage.setItem('cinderwatch.best', '' + G.best);
    } catch (_e) {
      // Ignore storage errors
    }
    syncProgress(false);
  }
  G.waveT = 0;
  G.spawning = true;
  G.bossWave = boss;
  G.waveKills = 0;
  G.waveLeaks = 0;
  G.bossDown = false;
  G.trickle = 6;
  G.trickleN = 0;
  sfx(G.bossWave ? 'hornBoss' : 'horn', G.B.cave.x, G.B.cave.z, 1.1);
  UI.bannerKey(
    G.bossWave ? { key: 'bossWave', wave: waveNumber(), bossType: bossType() } : { key: 'wave', wave: waveNumber() },
    G.bossWave ? 3.6 : 2.2,
    G.bossWave
  );
}

export function endWave(): void {
  const l = G.waveLeaks;
  const pr = DATA.waves.pressure;
  if (l === 0) G.press *= pr.zeroLeakMul;
  else if (l >= pr.highLeakCount) G.press *= pr.highLeakMul;
  else if (l >= pr.midLeakCount) G.press *= pr.midLeakMul;
  if (G.lives <= pr.lowLivesThreshold) G.press *= pr.lowLivesMul;
  G.press = clamp(G.press, pr.min, pr.max);
  G.gold += calcWaveEndGold(G.k, G.level);
  if (!G.bossWave) {
    const total = G.mode === 'campaign' ? G.stageWaves : DATA.campaign.endless.wavesPerLevel;
    prepareNextWave((G.k % total) + 1);
  }
}

export function updateWaves(dt: number): void {
  if (G.phase !== 'play') return;
  const sc = DATA.waves.scaling;
  if (G.spawning) {
    G.waveT += dt;
    while (G.queue.length && G.queue[0].t <= G.waveT) {
      if (G.mons.length > sc.maxActiveMonsters) break;
      const e = G.queue.shift()!;
      spawnMonster(e.type, { hpMul: e.hpMul });
    }
    if (!G.queue.length) {
      G.bossAlive = G.mons.some(m => m.def.boss && !m.dead);
      if (G.bossWave && G.bossAlive) {
        G.trickle -= dt;
        if (G.trickle <= 0 && G.trickleN < sc.bossTrickleMax) {
          G.trickleN++;
          G.trickle = rr(sc.bossTrickleMinDelay, sc.bossTrickleMaxDelay);
          const tm = waveMenu(G.k, G.level).filter(e => ROSTER[e[0]][0] < 13);
          const ty = tm[Math.floor(rnd() * tm.length)][0];
          const n = Math.max(1, Math.min(5, Math.round(8 / ROSTER[ty][0])));
          const hpMul = (1 + 0.5) * (1 + 0.22 * G.level);
          for (let i = 0; i < n; i++) G.queue.push({ t: G.waveT + i * 0.4, type: ty, hpMul });
        }
      } else {
        G.spawning = false;
        endWave();
        G.nextIn = G.bossWave ? -1 : sc.nextWaveDelay;
        G.clearT = 0;
      }
    }
  } else if (G.bossWave) {
    G.clearT += dt;
    if (!G.mons.some(m => !m.dead) || G.clearT > 40) {
      setPhase(G.mode === 'campaign' ? 'victory' : 'clear');
    }
  } else {
    G.nextIn -= dt;
    if (G.nextIn <= 0) startWave();
  }
  if (G.lives <= 0 && G.phase === 'play') setPhase('defeat');
}

export function callWaveEarly(): boolean {
  if (G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > 0.4) {
    G.gold += Math.round(G.nextIn * DATA.combat.earlyCallGoldPerSec);
    reduceSpellCooldowns(G.nextIn);
    G.nextIn = 0.05;
    return true;
  }
  return false;
}

export function padCoverage(pad: Pad, range: number): number {
  const B = G.B;
  let c = 0;
  const r2 = range * range;
  for (let i = 0; i < B.n; i += 2) if (dist2(pad.x, pad.z, B.px[i], B.pz[i]) < r2) c += PATH_STEP * 2;
  return c;
}

export function buildTower(pad: Pad, kind: TowerKind, byPlayer: boolean): Tower | null {
  const cost = towerCost(kind, 0);
  if (pad.tower || G.gold < cost || G.phase !== 'play') return null;
  G.gold -= cost;
  UI.goldShown = Math.min(UI.goldShown, G.gold);
  const t = new Tower(pad, kind, G.B.pads.indexOf(pad));
  G.towers.push(t);
  UI.ping(pad.x, pad.y, pad.z, byPlayer);
  return t;
}

export function upgradeTower(t: TowerEntity, byPlayer = false): boolean {
  if (!t || t.lvl >= 2 || t.state !== 'active' || G.phase !== 'play') return false;
  const c = towerCost(t.kind, t.lvl + 1);
  if (G.gold < c) return false;
  G.gold -= c;
  UI.goldShown = Math.min(UI.goldShown, G.gold);
  t.upgrade();
  UI.ping(t.x, t.y, t.z, byPlayer);
  return true;
}

export function specializeTower(t: TowerEntity, branch: TowerBranch, byPlayer = true): boolean {
  if (!t || t.lvl !== 2 || t.branch || t.state !== 'active' || G.phase !== 'play') return false;
  const bdef = BRANCH_DEF[branch];
  if (!bdef || bdef.base !== t.kind || G.gold < bdef.cost) return false;
  if (!t.specialize?.(branch)) return false;
  G.gold -= bdef.cost;
  UI.goldShown = Math.min(UI.goldShown, G.gold);
  UI.ping(t.x, t.y, t.z, byPlayer);
  return true;
}

export function startStage(stageIdx: number, mode: GameMode = 'campaign'): void {
  const st = CAMPAIGN_STAGES[clamp(stageIdx, 0, CAMPAIGN_STAGES.length - 1)];
  G.mode = mode;
  G.stageIdx = st.idx;
  G.stageWaves = st.waves;
  G.level = st.idx;
  G.boardSeed = st.seed;
  G.boardIndex = st.idx;
  BIOME.start = 0;
  UI.closeMenu();
  if (G.B) setPhase('crumble');
  else setPhase('rise');
}

export function sellTower(t: TowerEntity): boolean {
  if (!t || !t.alive || G.phase !== 'play') return false;
  const refund = Math.round(t.spent * DATA.combat.sellRefundRatio);
  G.gold += refund;
  t.sell();
  const i = G.towers.indexOf(t);
  if (i >= 0) G.towers.splice(i, 1);
  return true;
}

export const AI = { think: 0.15, wait: 0, last: '' };

type AiOption =
  | { sc: number; cost: number; act: 'build'; kind: TowerKind; pad: Pad }
  | { sc: number; cost: number; act: 'up'; t: TowerEntity }
  | { sc: number; cost: number; act: 'spec'; t: TowerEntity; branch: TowerBranch };

export function aiThink(dt: number): void {
  if (G.phase !== 'play' || UI.playerActive()) return;
  const aiCfg = DATA.waves.ai;
  AI.think -= dt;
  if (AI.think > 0) return;
  AI.think = aiCfg.thinkInterval;
  const B = G.B;
  const towers = G.towers.filter(t => t.alive);
  const empty = B.pads.filter(p => !p.tower);
  const N = towers.length;
  const cnt: Record<TowerKind, number> = { archer: 0, bombard: 0, spire: 0, guard: 0 };
  for (const t of towers) cnt[t.kind]++;
  const ideal = aiCfg.idealMix;
  const lt = G.leakTypes;
  let air = 0;
  let armor = 0;
  let swarm = 0;
  for (const ty in lt) {
    const c = MON[ty].cat;
    if (c === 'air') air += lt[ty];
    else if (c === 'armor') armor += lt[ty];
    else if (c === 'swarm') swarm += lt[ty];
  }
  // Live frontline threats for smart spells, hero positioning & Tier-4 branch selection
  let leadMon: (typeof G.mons)[number] | null = null;
  let leadGround: (typeof G.mons)[number] | null = null;
  let bossMon: (typeof G.mons)[number] | null = null;
  let liveCount = 0;
  for (const m of G.mons) {
    if (m.dead || m.dying > 0 || (!m.vis && !m.fly)) continue;
    liveCount++;
    if (m.def.boss) bossMon = m;
    if (m.def.fly) air += 0.25;
    if (m.def.physArmor >= 0.35) armor += 0.35;
    if (!leadMon || m.prog > leadMon.prog) leadMon = m;
    if (!m.fly && (!leadGround || m.prog > leadGround.prog)) leadGround = m;
  }

  // Hero positioning: advance hero toward the furthest visible ground enemy
  if (G.hero && !G.hero.dead && leadGround) {
    if (dist2(G.hero.rallyX, G.hero.rallyZ, leadGround.x, leadGround.z) > 16) {
      commandHero(leadGround.x, leadGround.z);
    }
  }

  // Active spells: Meteor on dense wave/Boss; Reinforce on unblocked threat
  const meteorTgt = bossMon || (liveCount >= aiCfg.meteorMinEnemies ? leadMon : null);
  if (meteorTgt && canCastSpell('meteor')) {
    castMeteor(meteorTgt.x, meteorTgt.z);
  }
  if (leadGround && !leadGround.foe && leadGround.prog > aiCfg.reinforceMinProg && canCastSpell('reinforce')) {
    castReinforce(leadGround.x, leadGround.z);
  }

  const gatePress = sat(G.leaks / 8);
  const opts: AiOption[] = [];
  for (const kind of TOWER_KINDS) {
    const def = TOWER[kind];
    let need = ideal[kind] * (N + 1.6) - cnt[kind] + 0.35;
    if (kind === 'archer') need += air * 0.2 + (N === 0 ? 1 : 0);
    if (kind === 'spire') need += air * 0.12 + armor * 0.1;
    if (kind === 'bombard') need += armor * 0.08 + swarm * 0.06 + (N >= 2 && cnt.bombard === 0 ? 0.5 : 0);
    if (kind === 'guard') need += swarm * 0.04 + (N >= 1 && cnt.guard === 0 ? 0.9 : 0);
    if (need <= 0) continue;
    for (const pad of empty) {
      const cov = padCoverage(pad, def.range[0]) / (def.range[0] * 2);
      let sc = need * (0.55 + cov * 0.5);
      const rel = pad.s / B.L;
      if (N < 2) sc *= 1 - Math.abs(rel - 0.42) * 0.9;
      sc *= 1 + gatePress * (rel - 0.5) * 0.8;
      let syn = 0;
      for (const t of towers) {
        const d = Math.hypot(t.x - pad.x, t.z - pad.z);
        if (kind === 'guard' && t.kind !== 'guard' && d < t.range + 1.5) syn += 0.16;
        if (kind !== 'guard' && t.kind === 'guard' && d < def.range[0] + 1) syn += 0.2;
        if (t.kind === kind && d < 6) syn -= 0.12;
      }
      if (kind === 'guard') {
        sc *= 0.8 + 0.5 * rel;
        for (const t of towers) if (t.kind === 'guard' && Math.abs(t.pad.s - pad.s) < 9) syn -= 0.5;
      }
      sc *= 1 + syn;
      opts.push({ sc, cost: towerCost(kind, 0), act: 'build', kind, pad });
    }
  }
  for (const t of towers) {
    if (t.state !== 'active') continue;
    const use = sat(t.recent / 60);
    if (t.lvl < 2) {
      const c = towerCost(t.kind, t.lvl + 1);
      let sc = (0.5 + use * 0.9 + (t.lvl === 0 ? 0.12 : 0)) * (N >= 4 ? 1.25 : 0.7) * (empty.length === 0 ? 1.6 : 1) * (110 / c);
      if (t.kind === 'archer') sc *= 1 + air * 0.06;
      if (t.kind === 'spire') sc *= 1 + armor * 0.05;
      opts.push({ sc, cost: c, act: 'up', t });
    } else if (t.lvl === 2 && !t.branch) {
      const pair = TOWER_BRANCHES[t.kind];
      const pickFirst =
        t.kind === 'archer'
          ? armor < 2 && t.idx % 2 === 0
          : t.kind === 'guard'
            ? t.idx % 2 === 0
            : t.kind === 'spire'
              ? armor < 3 && t.idx % 2 === 0
              : air > 1.5;
      const branch = pickFirst ? pair[0] : pair[1];
      const bdef = BRANCH_DEF[branch];
      const sc = (0.95 + use * 0.85) * (N >= 4 ? 1.3 : 0.75) * (150 / bdef.cost);
      opts.push({ sc, cost: bdef.cost, act: 'spec', t, branch });
    }
  }
  if (opts.length) {
    opts.sort((a, b) => b.sc - a.sc);
    let pick: AiOption | undefined = opts[0];
    if (pick.cost > G.gold) {
      AI.wait += 0.5;
      pick = opts.find(o => o.cost <= G.gold && o.sc > opts[0].sc * (AI.wait > 9 ? 0.45 : 0.8));
    }
    if (pick) {
      AI.wait = 0;
      if (pick.act === 'build') buildTower(pick.pad, pick.kind, false);
      else if (pick.act === 'up') upgradeTower(pick.t, false);
      else specializeTower(pick.t, pick.branch, false);
      AI.think = N < 3 ? 0.12 : 0.8;
    }
  }
  if (!G.spawning && !G.bossWave && G.nextIn > aiCfg.earlyCallMinNextIn && N >= aiCfg.earlyCallMinTowers && G.gold < aiCfg.earlyCallMaxGold) {
    callWaveEarly();
  }
}

export function setPhase(p: GamePhase): void {
  G.phase = p;
  G.phaseT = 0;
  if (p === 'clear') {
    const rec = recordWaveScore();
    if (rec > G.best) {
      G.best = rec;
      try {
        localStorage.setItem('cinderwatch.best', '' + G.best);
      } catch (_e) {
        // Ignore storage errors
      }
    }
    G.advance = true;
    UI.bannerKey({ key: 'clear' }, 3.2, false);
    UI.closeMenu();
    syncProgress(true);
  }
  if (p === 'victory') {
    G.victoryStars = calcStageStars(G.lives, G.maxLives);
    G.stageStars[G.stageIdx] = Math.max(G.stageStars[G.stageIdx] || 0, G.victoryStars);
    if (G.stageIdx >= 4) G.endlessUnlocked = true;
    saveCampaignProgress({
      stageStars: G.stageStars,
      upgrades: G.upgrades,
      endlessUnlocked: G.endlessUnlocked,
    });
    const rec = recordWaveScore();
    if (rec > G.best) {
      G.best = rec;
      try {
        localStorage.setItem('cinderwatch.best', '' + G.best);
      } catch (_e) {
        // Ignore storage errors
      }
    }
    UI.bannerKey({ key: 'clear' }, 3.2, true);
    UI.closeMenu();
    syncProgress(true);
    sfx('horn', G.B.beacon.x, G.B.beacon.z, 1.1, 0.8);
  }
  if (p === 'defeat') {
    const rec = recordWaveScore();
    if (rec > G.best) {
      G.best = rec;
      try {
        localStorage.setItem('cinderwatch.best', '' + G.best);
      } catch (_e) {
        // Ignore storage errors
      }
    }
    UI.bannerKey({ key: 'defeat' }, 4.2, true);
    UI.closeMenu();
    syncProgress(true);
    sfx('beaconOut', G.B.beacon.x, G.B.beacon.z, 1.2);
    fxEmbers(G.B.beacon.x, G.B.beacon.y, G.B.beacon.z, 60, 0.8);
    for (let i = 0; i < 14; i++) fxSmoke(G.B.beacon.x + rr(-0.4, 0.4), G.B.beacon.y + rr(0, 1), G.B.beacon.z + rr(-0.4, 0.4), rr(-0.3, 0.3), rr(0.8, 2), rr(-0.3, 0.3), rr(2, 4), 1, 2, 0.2, 0.2, 0.22, 0.6, { drag: 0.5, rise: 0.2 });
  }
  if (p === 'crumble') startCrumble();
  if (p === 'rise') startRise();
}

export function startCrumble(): void {
  const B = G.B;
  for (const m of G.mons) {
    if (!m.dead) {
      shatter(e => rigMonster(e as typeof m), m, [0, 1, 0], { spread: 1.2, life: 1 });
      removeMonster(m);
    }
  }
  for (const f of G.men) {
    if (!f.dead) {
      f.weapon = KIT.item.blade;
      shatter(e => rigHuman(KIT.foot, SPEC.foot, e), f, [0, 1, 0], { spread: 1, life: 1 });
      f.dead = f.gone = true;
      f.alive = false;
      if (f.flame) removeFlame(f.flame);
    }
  }
  G.mons.length = 0;
  G.men.length = 0;
  G.arrows.length = 0;
  G.shells.length = 0;
  G.stuck.length = 0;
  G.floats.length = 0;
  G.nextQueue.length = 0;
  G.selectedMonster = null;
  resetSpells();
  for (const t of G.towers as Tower[]) {
    t.em.alive = false;
    LT.emitters[t.idx] = null;
    removeFlame(t.flame);
    removeFlame(t.flame2);
    t.flame = t.flame2 = null;
    t.archers.length = 0;
    t.alive = false;
    t.state = 'gone';
    let best: BoardPiece | null = null;
    let bd = 1e9;
    for (const p of B.pieces) {
      if (p.kind === 'chunk') {
        const d = dist2(p.cx, p.cz, t.x, t.z);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
    }
    if (best) best.mesh.attach(t.group);
  }
  if (B.flames) {
    for (const f of B.flames) removeFlame(f);
    B.flames.length = 0;
  }
  for (const p of B.pieces) {
    p.t = 0;
    p.delay = 0.25 + rnd() * 0.9 + sat((36 - (p.cx + p.cz)) / 72) * 1.3 + (p.kind !== 'chunk' ? 0.2 : 0);
    p.vy = 0;
  }
  FX.groundAt = () => -500;
  clearFX();
  setBoardCasting(B, true);
  sfx('crumble', 0, 0, 1.3);
  FX.shake = 1.2;
}

export function startRise(): void {
  if (G.B) {
    for (const t of G.towers) t.clearModel(false);
    G.towers.length = 0;
    clearDebris();
    disposeBoard(G.B);
  }
  for (let i = 0; i < LT.emitters.length; i++) LT.emitters[i] = null;
  const seed = G.mode === 'endless' ? G.boardSeed++ : G.boardSeed;
  const idx = G.mode === 'endless' ? G.boardIndex++ : G.boardIndex;
  const B = G.B = buildBoard(seed, idx);
  R.scene.add(B.group);
  activateBoard(B, false);
  setBoardCasting(B, true);
  for (const p of B.pieces) {
    p.t = 0;
    p.delay = sat((p.cx + p.cz + 36) / 72) * 1.7 + rnd() * 0.25 + (p.kind === 'chunk' ? 0 : 2.0 + rnd() * 0.3);
    p.mesh.visible = false;
  }
  sfx('rise', 0, 0, 1.2);
  UI.bannerKey({ key: 'biome', biomeKey: B.bio.key }, 3.6, false);
}

export function activateBoard(B: Board, lit: boolean): void {
  B.flames = [];
  const b = B.beacon;
  B.beaconFlame = addFlame({ x: b.x, y: b.y - 0.12, z: b.z, size: 2.3, layers: 3, embers: 2.6, glow: 1.1, smoke: 5, on: lit ? 1 : 0 });
  B.flames.push(B.beaconFlame);
  for (const f of B.fires) B.flames.push(addFlame(Object.assign({ x: f.x, y: f.y, z: f.z, size: f.size, embers: 0.5, glow: 0.8, on: lit ? 1 : 0 }, f.fx)));
  LT.beaconPos = b;
  LT.beaconOn = lit ? 1 : 0;
  LT.beaconLevel = 1;
  LT.envSrc = B.env.slice(0, LT.env.length);
  LT.envK = lit ? 1 : 0;
  setBiomeLook(B, lit);
  FX.groundAt = B.heightAt;
  G.padCov = null;
}

export function beginBattle(first: boolean): void {
  const B = G.B;
  const sc = DATA.waves.scaling;
  G.maxLives = DATA.campaign.maxLives;
  G.lives = G.maxLives;
  const st = CAMPAIGN_STAGES[G.stageIdx];
  const end = DATA.campaign.endless;
  G.gold = st ? st.startGold : (end.startGoldBase + end.startGoldPerLevel * G.level);
  G.bountyMul = 1 + sc.bountyMulPerLevel * G.level;
  G.dmgMul = sc.monsterDmgBase + sc.monsterDmgPerLevel * G.level;
  G.press = lerp(G.press, 1, DATA.waves.pressure.stageResetLerp);
  UI.goldShown = G.gold;
  G.k = 0;
  G.wave = 1;
  G.leaks = 0;
  G.leakTypes = {};
  G.spawning = false;
  G.bossWave = false;
  G.nextIn = HASH.ff ? 0.9 : first ? sc.nextWaveDelayFirst : sc.nextWaveDelay;
  G.queue = [];
  G.floats.length = 0;
  G.selectedMonster = null;
  resetSpells();
  initHero();
  prepareNextWave(1);
  AI.think = 0.15;
  AI.wait = 0;
  if (HASH.ff) {
    const n = 4 + Math.min(3, G.level);
    for (let i = 0; i < n; i++) spawnMonster(i === n - 1 && G.level > 0 ? 'knight' : 'skel', { s: B.cave.s + 2.2 + i * 1.15, lat: rr(-0.7, 0.7), hpMul: 1 + 0.22 * G.level });
  }
  G.phase = 'play';
  G.phaseT = 0;
}

export function updatePhase(dt: number): void {
  G.phaseT += dt;
  const B = G.B;
  const t = G.phaseT;
  updateBiomeLook(dt);
  LT.envK = damp(LT.envK, G.phase === 'crumble' ? 0 : (G.phase === 'rise' && t < 2.4 ? 0 : 1), 2, dt);
  LT.beaconMul = damp(LT.beaconMul, B.bio.beacon || 1, 2, dt);
  const want = G.phase === 'defeat' ? 0 : (G.phase === 'rise' ? (t > (B.igniteAt || 0) ? 1 : 0) : 1);
  LT.beaconOn = damp(LT.beaconOn, want, want ? 3 : 1.6, dt);
  LT.beaconLevel = damp(LT.beaconLevel, G.lives / G.maxLives, 3, dt);
  if (B.beaconFlame) {
    const f = B.beaconFlame;
    const lv = LT.beaconLevel;
    f.on = LT.beaconOn;
    f.size = 2.35 * (0.42 + 0.58 * lv) * (1 - 0.32 * LT.beaconGutter);
    f.embers = 1 + 2 * lv + 6 * LT.beaconGutter;
  }
  if (B.flames) for (let i = 1; i < B.flames.length; i++) B.flames[i].on = LT.beaconOn;
  if (G.phase === 'clear') {
    if (t > 2.6) setPhase('crumble');
  } else if (G.phase === 'victory') {
    // Victory modal waits for explicit player action
  } else if (G.phase === 'defeat') {
    for (const tw of G.towers as Tower[]) {
      tw.em.on = damp(tw.em.on, 0, 1.5 + tw.idx * 0.15, dt);
      if (tw.flame) tw.flame.on = tw.em.on;
      if (tw.flame2) tw.flame2.on = tw.em.on;
    }
    if (!UI.playerActive() && t > 4.4) {
      G.level = 0;
      G.press = Math.max(0.8, G.press * 0.85);
      G.run++;
      setPhase('crumble');
    }
  } else if (G.phase === 'crumble') {
    let done = true;
    for (const p of B.pieces) {
      const u = t - p.delay;
      if (u < 0) {
        p.mesh.position.set(p.cx + rr(-0.03, 0.03) * sat(t * 2), p.cy, p.cz + rr(-0.03, 0.03) * sat(t * 2));
        done = false;
        continue;
      }
      const y = p.cy - 9 * u * u - u * 1.2;
      p.mesh.position.set(p.cx, y, p.cz);
      p.mesh.rotation.set(p.spin.x * u * 0.5, p.spin.y * u * 0.25, p.spin.z * u * 0.5);
      if (!p.dusted) {
        p.dusted = true;
        fxDust(p.cx, 0, p.cz, 5, 2.2, { speed: 2.5, life: 1.4 });
        FX.shake = Math.min(1, FX.shake + 0.12);
      }
      if (y > -60) done = false;
      else p.mesh.visible = false;
    }
    if (done || t > 5.2) {
      if (G.advance) {
        G.level++;
        G.advance = false;
      }
      setPhase('rise');
    }
  } else if (G.phase === 'rise') {
    let done = true;
    for (const p of B.pieces) {
      const u = (t - p.delay) / (p.kind === 'chunk' ? 1.15 : 0.8);
      if (u < 0) {
        done = false;
        continue;
      }
      p.mesh.visible = true;
      if (u >= 1) {
        p.mesh.position.set(p.cx, p.cy, p.cz);
        p.mesh.rotation.set(0, 0, 0);
        if (!p.set) {
          p.set = true;
          if (p.kind !== 'chunk') {
            fxDust(p.cx, p.cy + 0.2, p.cz, 12, 2.2, { speed: 3 });
            FX.shake = Math.min(1, FX.shake + 0.3);
            sfx('hammer', p.cx, p.cz, 1, 0.1);
          }
        }
        continue;
      }
      done = false;
      const e = easeOut(u);
      const k = 1 - e;
      if (p.kind === 'chunk') {
        p.mesh.position.set(p.cx, p.cy - 30 * k, p.cz);
        p.mesh.rotation.set(p.spin.x * k * 0.7, p.spin.y * k * 0.5, p.spin.z * k * 0.7);
      } else {
        const d = 1 - u * u;
        p.mesh.position.set(p.cx, p.cy + 16 * d, p.cz);
        p.mesh.rotation.set(0, 0, 0);
      }
    }
    if (done && !B.igniteAt) B.igniteAt = t + 0.25;
    if (B.igniteAt && t > B.igniteAt && !B.lit) {
      B.lit = true;
      sfx('ignite', B.beacon.x, B.beacon.z, 1.3, 1);
      lightFlash(B.beacon.x, B.beacon.y + 1, B.beacon.z, 0xffa050, 2600, 0.7, 60);
      fxEmbers(B.beacon.x, B.beacon.y, B.beacon.z, 50, 0.6);
      FX.shake = 0.5;
    }
    if (B.lit && B.igniteAt && t > B.igniteAt + 0.7) {
      setBoardCasting(B, false);
      beginBattle(false);
    }
  }
}
