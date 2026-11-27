import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SP = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(SP);
const HTML_PATH = path.join(ROOT, 'dist-singlefile', 'index.html');

if (!fs.existsSync(HTML_PATH)) {
  console.error('Missing dist-singlefile/index.html. Run npm run build:singlefile first.');
  process.exit(1);
}

const port = 9400 + Math.floor(Math.random() * 400);
const prof = path.join(os.tmpdir(), 'cinderwatch-e2e-' + port);
const chrome = spawn(
  process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--window-size=1440,900',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + prof,
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const assert = (cond, msg) => {
  if (!cond) throw new Error('E2E ASSERTION FAILED: ' + msg);
};

async function run() {
  let ws = null;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(120);
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json');
      const j = await r.json();
      const pg = j.find(t => t.type === 'page');
      if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl);
    } catch (_e) {
      // wait for CDP
    }
  }
  assert(ws, 'Could not connect to Chrome CDP');
  await new Promise(r => ws.addEventListener('open', r));

  let id = 0;
  const pend = new Map();
  const exceptions = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      pend.get(m.id)(m);
      pend.delete(m.id);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      const msg = ((d.exception && d.exception.description) || d.text || 'Unknown exception');
      exceptions.push(msg);
    }
  });

  const send = (method, params = {}) =>
    new Promise(r => {
      const i = ++id;
      pend.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evalJs = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) {
      throw new Error('Eval threw: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    }
    return r.result?.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');

  // 1. Player mode UI + Settings + Mechanics checks
  await send('Page.navigate', { url: 'file://' + HTML_PATH + '#seed=101&biome=ashen' });
  await sleep(2500);

  const suiteA = await evalJs(`(() => {
    const { G, R, CAM, UI, tick, actions } = window.__cw;
    tick(0.05, true);
    if (UI.cmdRect !== null) return { err: 'AI Commander should be hidden by default' };
    if (!UI.hud.find(b => b.id === 'settingsBtn')) return { err: 'Missing settingsBtn' };

    // Toggle Settings & verify live effects
    actions.updateSetting({ quality: 'low', tiltShift: false, lang: 'en', autoCamera: false, shake: 'off', showFps: true });
    tick(0.05, true);
    if (R.tiltShift !== false || R.bloom !== false || CAM.autoFollow !== false) {
      return { err: 'Settings did not apply live' };
    }
    actions.resetAllSettings();
    tick(0.05, true);

    // Core tower build, Lv3 -> Tier-4 specialize, sell refund, rally, spells & Hero command
    G.gold = 2000;
    const p0 = G.B.pads[0], p1 = G.B.pads[1], p2 = G.B.pads[2], p3 = G.B.pads[3];
    const t0 = actions.buildTower(p0, 'archer', true);
    const t1 = actions.buildTower(p1, 'bombard', true);
    const t2 = actions.buildTower(p2, 'spire', true);
    const t3 = actions.buildTower(p3, 'guard', true);
    if (!t0 || !t1 || !t2 || !t3) return { err: 'Failed building all 4 base towers' };

    for (let k = 0; k < 50; k++) tick(0.05, false);
    if (!actions.upgradeTower(t0, true)) return { err: 'Failed upgrading archer to Lv2 (state=' + t0.state + ')' };
    for (let k = 0; k < 50; k++) tick(0.05, false);
    if (!actions.upgradeTower(t0, true)) return { err: 'Failed upgrading archer to Lv3 (state=' + t0.state + ')' };
    for (let k = 0; k < 50; k++) tick(0.05, false);
    if (!actions.specializeTower(t0, 'ranger', true)) return { err: 'Failed specializing Tier-4 ranger' };
    if (t0.lvl !== 3 || t0.branch !== 'ranger') return { err: 'Tier-4 state mismatch' };

    const gBeforeSell = G.gold;
    const expectRefund = Math.round(t1.spent * 0.6);
    if (!actions.sellTower(t1)) return { err: 'Sell failed' };
    if (G.gold !== gBeforeSell + expectRefund || p1.tower !== null) {
      return { err: 'Sell refund mismatch: ' + G.gold + ' vs ' + (gBeforeSell + expectRefund) };
    }

    const oldRallyS = t3.rallyS;
    t3.setRally(t3.x + 1.5, t3.z + 1.5);

    actions.callWaveEarly();
    actions.castMeteor(0, 0);
    actions.castReinforce(0, 0);
    actions.commandHero(0, 2);
    for (let k = 0; k < 40; k++) tick(0.05, false);

    // Check zero NaN positions across all live entities
    for (const m of G.mons) {
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.z)) return { err: 'NaN monster pos' };
    }
    if (G.hero && (!Number.isFinite(G.hero.x) || !Number.isFinite(G.hero.z))) return { err: 'NaN hero pos' };
    return { ok: true, tier4: t0.branch, rallyMoved: t3.rallyS !== oldRallyS, mons: G.mons.length, men: G.men.length };
  })()`);
  assert(suiteA && suiteA.ok, JSON.stringify(suiteA));
  console.log('[Suite A OK]', JSON.stringify(suiteA));

  // 2. Full 5-Stage Campaign Soak with upgraded #ai test bot
  await send('Page.navigate', { url: 'file://' + HTML_PATH + '#ai=1&seed=101&biome=ashen' });
  await sleep(2200);

  const soakReport = await evalJs(`(() => {
    const { G, UI, MON, tick, actions } = window.__cw;
    UI.setManual(false); // Enable #ai automated commander
    actions.resetUpgrades(G.upgrades);
    G.stageStars = [0, 0, 0, 0, 0];
    G.endlessUnlocked = false;
    const upgradePriority = ['archer', 'mage', 'barracks', 'meteor', 'hero', 'artillery'];
    const results = [];

    for (let stage = 0; stage < 5; stage++) {
      // Zero upgrades on Stages 1-2; spend earned stars on Stages 3-5
      if (stage >= 2) {
        let bought = true;
        while (bought) {
          bought = false;
          for (const cat of upgradePriority) {
            if (actions.buyUpgrade(G.stageStars, G.upgrades, cat)) {
              bought = true;
            }
          }
        }
      }
      actions.startStage(stage, 'campaign');
      // Advance crumble + rise animation
      for (let i = 0; i < 300 && G.phase !== 'play'; i++) tick(0.05, false);

      let bossSeenWave = -1;
      let steps = 0;
      const maxSteps = 40000; // 2000s simulated time max
      while (G.phase === 'play' && steps < maxSteps) {
        tick(0.05, false);
        steps++;
        if (bossSeenWave < 0 && G.mons.some(m => m.def.boss && !m.dead)) {
          bossSeenWave = G.k;
        }
        // Check NaNs every 20 ticks
        if (steps % 20 === 0) {
          for (const m of G.mons) {
            if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.z)) {
              return { err: 'NaN detected on stage ' + (stage + 1) };
            }
          }
        }
      }
      const tier4Count = G.towers.filter(t => t.lvl === 3 && t.branch).length;
      results.push({
        stage: stage + 1,
        wavesTarget: G.stageWaves,
        waveReached: G.k,
        bossSeenWave,
        phase: G.phase,
        lives: G.lives,
        stars: G.victoryStars,
        towers: G.towers.length,
        tier4Count,
        heroLvl: G.hero ? G.hero.lvl : 0,
        simSec: +(steps * 0.05).toFixed(1),
      });
    }
    return { results, endlessUnlocked: G.endlessUnlocked, totalStars: G.stageStars.reduce((a, b) => a + b, 0) };
  })()`);

  assert(soakReport && !soakReport.err && Array.isArray(soakReport.results), JSON.stringify(soakReport));
  console.log('[Suite B 5-Stage Campaign Soak]');
  console.table(soakReport.results);
  console.log('Total Stars:', soakReport.totalStars, 'Endless Unlocked:', soakReport.endlessUnlocked);

  for (const r of soakReport.results) {
    assert(r.phase === 'victory', `Stage ${r.stage} ended in ${r.phase} instead of victory (lives=${r.lives}, wave=${r.waveReached}/${r.wavesTarget})`);
    assert(r.bossSeenWave === r.wavesTarget, `Stage ${r.stage} boss spawned on wave ${r.bossSeenWave}, expected final wave ${r.wavesTarget}`);
    assert(r.stars >= 1, `Stage ${r.stage} earned 0 stars`);
  }
  assert(soakReport.endlessUnlocked === true, 'Stage 5 clear must unlock Endless mode');
  assert(exceptions.length === 0, 'Uncaught JS exceptions: ' + exceptions.join('; '));

  console.log('ALL E2E ASSERTIONS PASSED');
}

run()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    chrome.kill('SIGKILL');
    await sleep(250);
    try {
      fs.rmSync(prof, { recursive: true, force: true });
    } catch {
      // Ignore transient lock on macOS tmpdir cleanup
    }
  });
