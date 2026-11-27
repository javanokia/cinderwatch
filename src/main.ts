import '@/styles/main.css';
import * as THREE from 'three';
import type { GamePhase, TowerKind } from '@/core/types';
import { G } from '@/core/state';
import { CAM, applyCamera, updateCamera } from '@/core/camera';
import { type GameSettings, QUALITY_CONFIG, SETTINGS, onSettingsChange, resetAllSettings, updateSetting } from '@/core/settings';
import { C, HASH, lerp, mulC, rnd, rr, sat, swapRemove } from '@/core/util';
import { AU } from '@/audio/synth';
import { COL, L_CLOTH, L_METAL, L_WOOD, SH } from '@/render/gfx';
import { R, initRenderer, renderFrame, resizeRenderer } from '@/render/post';
import { FX, LT, type TorchOwner, applyLightQuality, collectMistLights, endFX, fxPart, fxSmoke, fxTimed, initFX, initLights, updateFX, updateLights, updateTorchLights } from '@/render/fx';
import { WX, initWeather, setWeatherDensity } from '@/render/weather';
import { BIOME, BIOMES } from '@/world/biome';
import { MAT, buildBoard, initMaterials, pathAt } from '@/world/terrain';
import { KIT, PartBatch, beginParts, endParts, initKits, updateDebris } from '@/entities/rig';
import { DATA, patchBalance, resetBalance } from '@/data';
import { MON, drawFootman, drawMonster, hitMonster, spawnMonster, updateUnits } from '@/gameplay/monsters';
import { buyUpgrade, loadCampaignProgress, resetUpgrades, saveCampaignProgress } from '@/gameplay/campaign';
import { commandHero, drawHero, updateHero } from '@/gameplay/hero';
import { clearExpiredSelection, castMeteor, castReinforce, updateSpells } from '@/gameplay/spells';
import { updateProjectiles } from '@/gameplay/towers';
import { AI, activateBoard, aiThink, beginBattle, buildTower, callWaveEarly, sellTower, setPhase, specializeTower, startStage, updatePhase, updateWaves, upgradeTower } from '@/gameplay/game';
import { toyBridge } from '@/platform/toyBridge';
import { UIX } from '@/ui/uiAssets';
import { UI } from '@/ui/hud';
import { EN, T, setLocale } from '@/i18n';

const _mm = new THREE.Matrix4();
const _mq = new THREE.Quaternion();
const _mv = new THREE.Vector3();
const _ms = new THREE.Vector3(1, 1, 1);
const _upv = new THREE.Vector3(0, 1, 0);
const _torch: TorchOwner[] = [];
const _cp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

export function step(rdt: number): void {
  G.slowmo = Math.max(0, G.slowmo - rdt);
  const dt = rdt * (G.slowmo > 0 ? lerp(1, 0.32, sat(G.slowmo / 0.35)) : 1);
  G.t += dt;
  SH.uTime.value = G.t;
  const B = G.B;
  beginParts();
  G.hbars.length = 0;
  updateFX(dt, G.t);
  const live = G.phase === 'play' || G.phase === 'defeat' || G.phase === 'clear';
  if (live) {
    updateWaves(dt);
    aiThink(dt);
    for (const t of G.towers) if (t.alive) t.update(dt);
    updateUnits(dt);
    updateHero(dt);
    updateSpells(dt);
    clearExpiredSelection();
    for (let i = G.mons.length - 1; i >= 0; i--) if (G.mons[i].dead) swapRemove(G.mons, i);
    updateProjectiles(dt);
    for (let i = G.floats.length - 1; i >= 0; i--) {
      const f = G.floats[i];
      f.t += dt;
      f.y += dt * 0.85;
      if (f.t >= f.dur) swapRemove(G.floats, i);
    }
    for (const m of G.mons) drawMonster(m, G.t);
    for (const f of G.men) if (!f.dead) drawFootman(f);
    drawHero();
    for (const m of G.meteors) {
      FX.segs.push(
        m.x,
        m.y,
        m.z,
        0.32,
        m.x - m.vx * 0.14,
        m.y - m.vy * 0.14,
        m.z - m.vz * 0.14,
        0.04,
        3.4,
        1.25,
        0.25,
        0.95
      );
      FX.add.push(m.x, m.y, m.z, 2.1, 2.1, 0, 0, 3.2, 1.15, 0.25, 0.95, 2, 0, 0, 0);
    }
    for (const bz of G.burnZones) {
      const fade = sat(bz.t / 1.2);
      FX.add.push(bz.x, bz.y + 0.08, bz.z, bz.r * 1.9, bz.r * 1.9, 0, 0, 2.2, 0.65, 0.12, 0.28 * fade, 4, 0, 0.45, 1);
    }
    if (G.phase === 'play') {
      if (!G.spawning && !G.bossWave && G.nextIn > 0) {
        const gap = 4.2;
        const offset = (G.t * 2.2) % gap;
        for (let s = B.cave.s + 1.8 + offset; s < B.L - 1.8; s += gap) {
          const p = pathAt(B, s, _cp);
          const py = p.y + 0.12;
          const rx = -p.tz;
          const rz = p.tx;
          const fade = Math.sin(sat((s - B.cave.s) / Math.max(4, B.L - B.cave.s)) * Math.PI);
          const a = (0.35 + 0.35 * fade);
          const tx = p.x + p.tx * 0.42;
          const tz = p.z + p.tz * 0.42;
          FX.segs.push(tx, py, tz, 0.09, p.x + rx * 0.45 - p.tx * 0.12, py, p.z + rz * 0.45 - p.tz * 0.12, 0.05, 2.6, 1.75, 0.55, a);
          FX.segs.push(tx, py, tz, 0.09, p.x - rx * 0.45 - p.tx * 0.12, py, p.z - rz * 0.45 - p.tz * 0.12, 0.05, 2.6, 1.75, 0.55, a);
          FX.add.push(p.x, py, p.z, 1.2, 1.2, 0, 0, 2.2, 1.4, 0.45, a * 0.35, 2, 0, 0, 0);
        }
      }
      for (const tw of G.towers) {
        if (!tw.alive || tw.kind !== 'guard') continue;
        const focused = UI.menu?.tower === tw || UI.rallyTower === tw || UI.hover?.tower === tw;
        if (!focused && Math.abs(tw.rallyS - tw.pad.s) < 0.1) continue;
        const ry = B.heightAt(tw.rallyX, tw.rallyZ);
        const pulse = focused ? 0.65 + 0.35 * Math.sin(G.t * 6) : 0.45;
        FX.segs.push(tw.rallyX, ry + 0.05, tw.rallyZ, 0.05, tw.rallyX, ry + 1.15, tw.rallyZ, 0.035, 0.6, 1.35, 2.4, pulse);
        FX.segs.push(tw.rallyX, ry + 1.05, tw.rallyZ, 0.06, tw.rallyX + 0.42, ry + 0.92, tw.rallyZ + 0.15, 0.03, 0.5, 1.4, 2.6, pulse);
        FX.add.push(tw.rallyX, ry + 0.09, tw.rallyZ, focused ? 1.85 : 1.3, focused ? 1.85 : 1.3, 0, 0, 0.45, 1.35, 2.35, 0.55 * pulse, 4, 0, 0.55, 1);
      }
      const k0 = (G.gold >= 70 ? 1 : 0.5) * (UI.manual ? 1.25 : 1);
      for (let i = 0; i < B.pads.length; i++) {
        const p = B.pads[i];
        if (p.tower) continue;
        _mm.compose(_mv.set(p.x, p.y, p.z), _mq.setFromAxisAngle(_upv, p.face + Math.sin(G.t * 1.3 + i * 2.1) * 0.3), _ms);
        KIT.marker.put(_mm, 0, null);
        const w = 0.5 + 0.5 * Math.sin(G.t * 2.1 + i * 1.7);
        const sz = 3.7 + 0.25 * w;
        const a = (0.55 + 0.45 * w) * k0;
        FX.add.push(p.x, p.y + 0.07, p.z, sz, sz, 0, 0, 2.6, 1.6, 0.55, a, 4, 0, 0.52, 1);
      }
    }
  }
  const spray = B.bio.spray;
  if (live && B.fallAt && spray === 'lava') {
    const f = B.fallAt;
    const ax = Math.abs(f.oz);
    const az = Math.abs(f.ox);
    if (rnd() < dt * 9) {
      const tau = rr(0.1, 1.1);
      const o = f.ext + f.v0 * tau;
      const sd = rr(-0.8, 0.8) * f.w;
      fxPart(f.x + f.ox * o + ax * sd, f.y - 4.5 * tau * tau, f.z + f.oz * o + az * sd, f.ox * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.2, 1.6), f.oz * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.6, 1.3), rr(0.045, 0.075), rr(1.8, 3), rr(0.6, 1.1), 0.12, { grav: 2.5, drag: 0.4, wob: 1 });
    }
    if (rnd() < dt * 5) {
      const tau = rr(0.5, 1.2);
      const o = f.ext + f.v0 * tau;
      const sd = rr(-0.7, 0.7) * f.w;
      fxSmoke(f.x + f.ox * o + ax * sd, f.y - 4.5 * tau * tau, f.z + f.oz * o + az * sd, f.ox * rr(0.1, 0.4), rr(0.5, 1.3), f.oz * rr(0.1, 0.4), rr(1.6, 2.8), rr(0.4, 0.7), 1.1, 0.16, 0.12, 0.11, 0.3, { drag: 0.5, rise: 0.2 });
    }
  }
  if (live && B.fallAt && spray === 'water') {
    const f = B.fallAt;
    const ax = Math.abs(f.oz);
    const az = Math.abs(f.ox);
    if (rnd() < dt * 16) {
      const tau = rr(0.7, 1.25);
      const o = f.ext + f.v0 * tau;
      const d = 4.5 * tau * tau;
      const sd = rr(-0.8, 0.8) * f.w;
      fxSmoke(f.x + f.ox * o + ax * sd, f.y - d, f.z + f.oz * o + az * sd, f.ox * rr(0.1, 0.5), rr(-1.6, -0.6), f.oz * rr(0.1, 0.5), rr(0.9, 1.7), rr(0.3, 0.5), 0.8, 0.9, 1.15, 1.5, 0.14, { drag: 0.5 });
    }
    if (rnd() < dt * 16) {
      const tau = rr(0.05, 0.5);
      const o = f.ext + f.v0 * tau;
      const sd = rr(-0.9, 0.9) * f.w;
      fxPart(f.x + f.ox * o + ax * sd, f.y - 4.5 * tau * tau, f.z + f.oz * o + az * sd, f.ox * rr(0.8, 1.6) + rr(-0.3, 0.3), rr(-1, 0.6) - 9 * tau, f.oz * rr(0.8, 1.6) + rr(-0.3, 0.3), rr(0.5, 0.9), rr(0.04, 0.065), 0.3, 0.42, 0.62, { grav: 9, drag: 0.2 });
    }
  }
  updateDebris(dt, FX.groundAt, d => {
    UI.coinFrom(d.p.x, d.p.y, d.p.z, d.value || 0);
    fxTimed(5, d.p.x, d.p.y, d.p.z, 0.5, 0.5, 2.4, 1.8, 0.6, 0.8, 0.12);
  });
  updatePhase(dt);
  updateCamera(dt);
  updateLights(dt, G.t, CAM.x, CAM.z);
  _torch.length = 0;
  for (const m of G.mons) if ((m.torch || m.glowL) && !m.dead && m.vis) _torch.push(m);
  for (const f of G.men) if (f.torch && !f.dead) _torch.push(f);
  for (const a of G.arrows) _torch.push(a);
  updateTorchLights(dt, _torch, CAM.x, CAM.z);
  collectMistLights();
  endParts();
  endFX();
  UI.update(rdt);
  if (AU.ready) {
    let lit = 0;
    for (const t of G.towers) if (t.alive && t.em.on > 0.5 && t.kind !== 'spire') lit++;
    AU.setAmbience(sat((0.3 + lit * 0.06) * LT.beaconOn + 0.05), sat((G.phase === 'play' ? 0.5 : 0.85) * B.bio.wind), G.bossAlive && G.phase === 'play' ? 1 : 0);
    AU.update(rdt);
  }
}

let _last = 0;
let _acc = 0;
let _frames = 0;
let _slow = 0;
let _fast = 0;
let _hold = 0;
let _back = 12;

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (now - _last < 10.5) return;
  const raw = (now - _last) / 1000;
  const rdt = Math.min(0.05, Math.max(0.001, raw));
  _last = now;
  R.frameDt = rdt;
  if (G.paused) {
    updateCamera(rdt);
    UI.update(rdt);
  } else for (let i = 0; i < G.speed; i++) step(rdt);
  R.fade = Math.min(1, R.fade + rdt * 1.6);
  applyCamera();
  renderFrame();
  UI.draw();
  if (document.hidden || raw > 0.25) {
    _acc = 0;
    _frames = 0;
    return;
  }
  _acc += raw;
  _frames++;
  if (_acc >= 2) {
    const ms = _acc / _frames * 1000;
    R.fpsText = (1000 / ms).toFixed(0) + ' fps  ' + R.iw + 'x' + R.ih + '  calls ' + R.renderer.info.render.calls + '  mons ' + G.mons.length;
    if (ms > 22.5) {
      _slow++;
      _fast = 0;
    } else {
      _slow = 0;
      _fast = ms < 18.6 ? _fast + 1 : 0;
    }
    _hold -= _acc;
    if (!HASH.noscale && !R.manualQuality) {
      if (_slow >= 3 && R.quality <= 0.55 && !R.lite) {
        R.lite = 1;
        _slow = 0;
        LT.moon.shadow.mapSize.set(1024, 1024);
        if (LT.moon.shadow.map) {
          LT.moon.shadow.map.dispose();
          LT.moon.shadow.map = null;
        }
      }
      if (_slow >= 2 && R.quality > 0.55) {
        R.quality = Math.max(0.55, R.quality - 0.15);
        resizeRenderer();
        _slow = 0;
        _hold = _back;
        _back = Math.min(480, _back * 2);
      } else if (_fast >= 3 && R.quality < 1 && _hold <= 0) {
        R.quality = Math.min(1, R.quality + 0.15);
        resizeRenderer();
        _fast = 0;
      }
    }
    _acc = 0;
    _frames = 0;
  }
}

function applyGameSettings(s: GameSettings, isBoot = false): void {
  const q = QUALITY_CONFIG[s.quality];
  const needResize = R.quality !== q.scale || R.maxW !== q.maxW;
  R.quality = q.scale;
  R.maxW = q.maxW;
  R.manualQuality = true;
  R.tiltShift = s.tiltShift;
  R.bloom = q.bloom;
  R.lite = s.quality === 'low' ? 1 : 0;
  CAM.autoFollow = s.autoCamera;
  FX.shakeK = s.shake === 'full' ? 1 : s.shake === 'low' ? 0.35 : 0;
  setLocale(s.lang);
  AU.setMuted(s.muted);
  if (LT.moon) applyLightQuality(q);
  if (WX.mesh) setWeatherDensity(q.weatherCount);
  if (!isBoot && needResize) resizeRenderer();
}

function boot(): void {
  applyGameSettings(SETTINGS, true);
  initRenderer();
  initMaterials();
  resizeRenderer();
  initLights();
  initFX();
  initWeather();
  initKits();
  applyLightQuality(QUALITY_CONFIG[SETTINGS.quality]);
  setWeatherDensity(QUALITY_CONFIG[SETTINGS.quality].weatherCount);
  onSettingsChange(s => applyGameSettings(s, false));
  UI.init();
  KIT.marker = new PartBatch(S => {
    const gold = mulC(COL.gold, 0.85);
    const amber = C(0xc9682a);
    S.box(0.08, 1.15, 0.08, 0, 0.57, 0, COL.woodD, { l: L_WOOD, r: [0, 0, 0.05] });
    S.cone(0.07, 0.14, 0.03, 1.2, 0, COL.brass, { n: 4, l: L_METAL, emis: 0.05 });
    for (const [order, nz] of [[[0, 1, 2, 0, 2, 3], 1], [[0, 3, 2, 0, 2, 1], -1]] as Array<[number[], number]>) {
      const q = [[0.06, 1.1, 0], [0.06, 0.68, 0], [0.44, 0.78, 0], [0.62, 0.89, 0]];
      const cols = [gold, amber, amber, gold];
      for (const k of order) S.v(q[k][0], q[k][1], q[k][2], 0, 0, nz, cols[k][0], cols[k][1], cols[k][2], q[k][0] * 0.5, q[k][1] * 0.5, L_CLOTH, 0.9, 0, 0.05);
    }
    S.rock(0.12, -0.2, 0.04, 0.15, C(0x767b88), {});
    S.rock(0.09, 0.22, 0.03, -0.12, C(0x4c505c), {});
  }, 14, { rad: 0.1 });
  const saved = loadCampaignProgress();
  G.stageStars = saved.stageStars;
  G.upgrades = saved.upgrades;
  G.endlessUnlocked = saved.endlessUnlocked;
  G.boardSeed = HASH.seed ? +HASH.seed : 101;
  G.boardIndex = +(HASH.board || 0);
  G.level = +(HASH.level || 0);
  {
    const bioQ = HASH.biome === undefined ? '' : String(HASH.biome).toLowerCase();
    const bi =
      HASH.biome === undefined
        ? -1
        : BIOMES.findIndex(
            (b) => b.key === HASH.biome || EN.biomes[b.key].toLowerCase() === bioQ || T.biomes[b.key] === String(HASH.biome)
          );
    BIOME.start = (bi >= 0 ? bi : HASH.biome !== undefined && isFinite(+HASH.biome) ? +HASH.biome : HASH.seed ? 0 : Math.floor(Math.random() * BIOMES.length)) - G.boardIndex;
  }
  const B = G.B = buildBoard(G.boardSeed++, G.boardIndex++);
  R.scene.add(B.group);
  activateBoard(B, true);
  beginBattle(true);
  window.addEventListener('resize', resizeRenderer);
  window.addEventListener('orientationchange', () => setTimeout(resizeRenderer, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeRenderer);
  R.canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  R.canvas.addEventListener('webglcontextrestored', () => location.reload());
  document.addEventListener('visibilitychange', () => {
    AU.setPaused(document.hidden);
    UI.dropTouches();
    if (!document.hidden) {
      _last = performance.now();
      UI.keepAwake();
    }
  });
  window.addEventListener('blur', () => UI.dropTouches());
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => setTimeout(resizeRenderer, 60));
  window.__cw = {
    G,
    R,
    CAM,
    UI,
    LT,
    FX,
    AI,
    UIX,
    MON,
    step,
    setPhase,
    spawnMonster,
    hitMonster,
    MAT: MAT as unknown as Record<string, THREE.Material>,
    tick(dt: number, render?: boolean) {
      R.frameDt = dt;
      step(dt);
      R.fade = 1;
      applyCamera();
      if (render) renderFrame();
      UI.draw();
    },
    bench(n = 40) {
      const gl = R.renderer.getContext();
      const px = new Uint8Array(4);
      applyCamera();
      renderFrame();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        applyCamera();
        renderFrame();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return +((performance.now() - t0) / n).toFixed(2);
    },
    build(i: number, kind: TowerKind, lvl?: number) {
      const pad = G.B.pads[i];
      if (pad.tower) return undefined;
      G.gold += 999;
      const t = buildTower(pad, kind, false);
      if (!t) return undefined;
      for (let k = 0; k < 90; k++) step(1 / 30);
      for (let l = 0; l < (lvl || 0); l++) {
        G.gold += 999;
        upgradeTower(t);
        for (let k = 0; k < 90; k++) step(1 / 30);
      }
      return t.kind + t.lvl;
    },
    actions: {
      SETTINGS,
      updateSetting,
      resetAllSettings,
      buildTower,
      upgradeTower,
      specializeTower,
      sellTower,
      startStage,
      callWaveEarly,
      castMeteor,
      castReinforce,
      commandHero,
      buyUpgrade,
      resetUpgrades,
    },
    balance: {
      DATA,
      patchBalance: patchBalance as (p: unknown) => unknown,
      resetBalance,
    },
  };
  if (HASH.k) G.k = +HASH.k;
  if (HASH.ff) {
    const n = Math.round(+HASH.ff * 30);
    for (let i = 0; i < n; i++) step(1 / 30);
    CAM.sx = CAM.fx;
    CAM.sz = CAM.fz;
    R.fade = 1;
  }
  if (HASH.phase) setPhase(HASH.phase as GamePhase);
  if (HASH.cam) {
    const c = HASH.cam.split(',').map(Number);
    window.__cw.lock = [c[0], c[1], c[2]];
  }
  const ld = document.getElementById('load');
  if (ld) ld.remove();
  void toyBridge.initProfiles();
  void toyBridge.loadCloudState().then(cloud => {
    if (!cloud) return;
    if (typeof cloud.bestWave === 'number' && cloud.bestWave > G.best) {
      G.best = cloud.bestWave;
      try {
        localStorage.setItem('cinderwatch.best', '' + G.best);
      } catch (_e) {
        // Ignore storage errors
      }
    }
    if (typeof cloud.totalSlain === 'number' && cloud.totalSlain > G.totalSlain) {
      G.totalSlain = cloud.totalSlain;
    }
    if (Array.isArray(cloud.stageStars)) {
      for (let i = 0; i < 5; i++) {
        G.stageStars[i] = Math.max(G.stageStars[i] || 0, Math.min(3, Math.floor(Number(cloud.stageStars[i]) || 0)));
      }
      if (G.stageStars[4] > 0) G.endlessUnlocked = true;
      saveCampaignProgress({ stageStars: G.stageStars, upgrades: G.upgrades, endlessUnlocked: G.endlessUnlocked });
    }
    if (cloud.endlessUnlocked) G.endlessUnlocked = true;
  });
  toyBridge.bindLifecycleSave(() => ({
    bestWave: G.best,
    totalSlain: G.totalSlain,
    muted: AU.muted,
    updatedAt: Date.now(),
    stageStars: G.stageStars,
    upgrades: G.upgrades,
    endlessUnlocked: G.endlessUnlocked,
  }));
  if (HASH.manual) return;
  _last = performance.now();
  requestAnimationFrame(frame);
}

function start(): void {
  try {
    boot();
  } catch (e) {
    const ld = document.getElementById('load');
    if (ld) ld.innerHTML = `${T.meta.webglErrorTitle}<br><small>${T.meta.webglErrorHint}</small>`;
    throw e;
  }
}

if (HASH.manual || HASH.ff) start();
else requestAnimationFrame(() => setTimeout(start, 0));
