import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(TOOLS_DIR);
const DATA_DIR = path.join(ROOT, 'src', 'data');
const DOCS_DIR = path.join(ROOT, 'docs');

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

function parseQualityConfig() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'core', 'settings.ts'), 'utf8');
  const m = src.match(/export const QUALITY_CONFIG:\s*Record<QualityPreset,\s*QualitySpec>\s*=\s*(\{[\s\S]*?\n\});/);
  if (!m) throw new Error('Could not parse QUALITY_CONFIG from src/core/settings.ts');
  return new Function(`return (${m[1]});`)();
}

const BIOME_NAMES = {
  ashen: '绿野要塞 (Ashen)',
  frost: '霜峰隘口 (Frost)',
  fen: '幽林泥沼 (Fen)',
  ember: '熔岩裂谷 (Ember)',
  dunes: '金沙台地 (Dunes)',
};

const TOWER_NAMES = {
  archer: '箭塔 (Archer)',
  bombard: '炮台 (Bombard)',
  spire: '奥术法塔 (Spire)',
  guard: '王国兵营 (Guard)',
};

const BRANCH_NAMES = {
  ranger: '森林游侠 (Ranger)',
  musketeer: '火枪手营 (Musketeer)',
  paladin: '圣殿骑士 (Paladin)',
  barbarian: '狂战大厅 (Barbarian)',
  arcane: '奥术殿堂 (Arcane)',
  sorcerer: '巫师高塔 (Sorcerer)',
  bertha: '大贝莎炮 (Bertha)',
  tesla: '特斯拉塔 (Tesla)',
};

const MONSTER_NAMES = {
  skel: '骷髅',
  rat: '巨鼠',
  slime: '史莱姆',
  slimelet: '小史莱姆',
  knight: '骷髅骑士',
  bat: '蝙蝠',
  ghoul: '食尸鬼',
  spider: '洞穴蜘蛛',
  scarab: '圣甲虫',
  wolf: '恐狼',
  bomber: '工兵',
  wraith: '怨灵',
  toad: '沼泽蟾蜍',
  wisp: '幽火',
  drummer: '战鼓手',
  gargoyle: '石像鬼',
  necro: '死灵法师',
  mummy: '木乃伊',
  brute: '巨魔',
  golem: '石魔像',
  brood: '育母',
  giant: '骨巨人 [Boss]',
  ogre: '食人魔 [Boss]',
  jotun: '霜巨人 [Boss]',
  queen: '蛛后 [Boss]',
  colossus: '熔岩巨像 [Boss]',
  king: '埋葬之王 [Boss]',
};

const CATEGORY_NAMES = {
  archer: '弓箭营地 (archer)',
  barracks: '王国兵营 (barracks)',
  mage: '奥术学院 (mage)',
  artillery: '重炮工坊 (artillery)',
  meteor: '陨石与援军 (meteor)',
  hero: '英雄试炼 (hero)',
};

function fmt(n, digits = 2) {
  return Number.isInteger(n) ? String(n) : Number(n).toFixed(digits).replace(/\.?0+$/, '');
}

function pct(n) {
  return `${Math.round(n * 100)}%`;
}

function effectiveHp(hp, res, cap) {
  const eff = Math.min(cap, Math.max(0, res));
  return Math.round(hp / (1 - eff));
}

function mdTable(headers, rows) {
  const sep = headers.map(() => ':---');
  return [
    `| ${headers.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map(r => `| ${r.join(' | ')} |`),
  ].join('\n');
}

function formatMonsterTraits(m) {
  const tags = [];
  if (m.fly) tags.push(`飞行 alt=[${m.alt.join(', ')}]`);
  if (m.slip) tags.push('绕过步兵阻挡');
  if (m.frenzy) tags.push(`残血加速最高 +${pct(m.frenzy)}`);
  if (m.hop) tags.push(`跳跃周期 ${m.hop[0]}Hz, 跃迁倍速 ${m.hop[1]}x`);
  if (m.split) tags.push(`死亡分裂 ${m.split[1]}x ${m.split[0]}`);
  if (m.explode) tags.push(`自爆 r=${m.explode.r}, dmg=${m.explode.dmg}, 步兵伤=${m.explode.men}`);
  if (m.ghost) tags.push(`虚化循环 ${m.ghost[0]}s 虚体 / ${m.ghost[1]}s 实体`);
  if (m.aura) tags.push(`战鼓加速半径 ${m.aura[0]}, +${pct(m.aura[1])} 移速`);
  if (m.summon) tags.push(`每 ${m.summon.every}s 召唤 ${m.summon.n}x ${m.summon.type} (上限 ${m.summon.max}, HP ${m.summon.hp}x)`);
  if (m.regen) tags.push(`脱战每2.2s后再生 ${fmt(m.regen * 100, 1)}%/s`);
  if (m.slowRes) tags.push(`减速抗性 ${pct(m.slowRes)}`);
  if (m.stomp) tags.push(`每 ${m.stomp.every}s 重踏 r=${m.stomp.r} 冻结塔 ${m.stomp.stun}s`);
  if (m.enrage) tags.push(`血量<${pct(m.enrage[0])} 狂暴 +${pct(m.enrage[1] - 1)} 移速`);
  return tags.length ? tags.join('；') : '标准单位';
}

function generateNumerics() {
  const combat = readJson('combat.json');
  const towers = readJson('towers.json');
  const monsters = readJson('monsters.json');
  const hero = readJson('hero.json');
  const spells = readJson('spells.json');
  const campaign = readJson('campaign.json');
  const waves = readJson('waves.json');
  const quality = parseQualityConfig();

  const lines = [];
  lines.push('# 烬守（Cinderwatch）专项数值策划文档（GDD_NUMERICS）');
  lines.push('');
  lines.push('> [!NOTE]');
  lines.push('> 本文档由 `tools/gen-gdd-numerics.js` 直接读取 `src/data/*.json` 与 `src/core/settings.ts` 自动生成，为项目数值单一事实源（Single Source of Truth）。修改任何 `src/data/*.json` 数值后，执行 `npm run docs:gdd` 即可一键刷新全文表格与曲线。');
  lines.push('');
  lines.push('---');
  lines.push('');

  // 1. Combat formulas
  lines.push('## 一、核心战斗与全局常量（[combat.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/combat.json)）');
  lines.push('');
  lines.push('### 1.1 伤害减免与类型结算');
  lines.push('');
  lines.push('- **物理伤害（`physical`）**：');
  lines.push(`  $$\\text{effArmor} = \\text{clamp}(\\text{physArmor} \\times (1 - \\text{shredF}) - \\text{pierce},\\ 0,\\ ${combat.armorCap})$$`);
  lines.push('  $$\\text{finalDmg} = \\max\\bigl(1,\\ \\text{rawDmg} \\times (1 - \\text{effArmor})\\bigr)$$');
  lines.push('- **魔法伤害（`magic`）**：');
  lines.push(`  $$\\text{effRes} = \\text{clamp}(\\text{magicRes} - \\text{pierce},\\ 0,\\ ${combat.armorCap})$$`);
  lines.push('  $$\\text{finalDmg} = \\max\\bigl(1,\\ \\text{rawDmg} \\times (1 - \\text{effRes})\\bigr)$$');
  lines.push('- **真实伤害（`true`）**：无视护甲与魔抗，$\\text{finalDmg} = \\max(1,\\ \\text{rawDmg})$。');
  lines.push(`- **怨灵虚化判定（\`m.eth\`）**：物理伤害 **100% 免疫**；魔法/真实伤害乘以 **${combat.ethMagicMul}x**。`);
  lines.push('');
  lines.push(
    mdTable(
      ['全局战斗常量', '数值', '说明'],
      [
        ['`armorCap`', `${pct(combat.armorCap)} (${combat.armorCap})`, '物理护甲与魔法抗性的最高减伤封顶'],
        ['`shredDur`', `${combat.shredDur}s`, '法塔/巫师/陨石施加破甲的持续时间'],
        ['`ethMagicMul`', `${combat.ethMagicMul}x`, '怨灵处于虚化状态时受到魔法/真伤的倍率'],
        ['`bossSlowFactorMul / DurMul`', `${combat.bossSlowFactorMul}x / ${combat.bossSlowDurMul}x`, '首领单位受到减速比例与持续时间的额外衰减'],
        ['`explosionMinFalloff`', `${combat.explosionMinFalloff}x`, '炮台爆炸边缘保底伤害倍率（`lerp(1, 0.45, d/splash)`）'],
        ['`knockback`', `炮击 ${combat.knockback.blast} / 近战 ${combat.knockback.sword} / 箭矢 ${combat.knockback.arrow} / 其它 ${combat.knockback.default}`, '实际位移脉冲为 `kb / sqrt(mass)`'],
        ['`sellRefundRatio`', `${pct(combat.sellRefundRatio)}`, '拆塔返还已投入总金币的比例（四舍五入）'],
        ['`earlyCallGoldPerSec`', `${combat.earlyCallGoldPerSec}`, '提前召怪每秒奖励金币，同时等量缩减技能冷却'],
        ['`maxBlockersPerFoe` / `bossBlockedSpeedMul`', `${combat.maxBlockersPerFoe} 名 / ${combat.bossBlockedSpeedMul}x`, '单名拦截单位最多同时锁敌 2 名；Boss 被拦时降速至 55% 前行'],
        ['步兵通用参数', `移速 ${combat.footman.speed}，脱战 ${combat.footman.healDelay}s 后回血 ${pct(combat.footman.baseHealRate)}/s`, `索敌距 ${combat.footman.engageRange}，脱战距 ${combat.footman.leashRange}，护甲上限 ${pct(combat.footman.maxArmor)}`],
      ]
    )
  );
  lines.push('');

  // 2. Towers & Branches
  lines.push('---');
  lines.push('');
  lines.push('## 二、防御塔与四阶专精数值体系（[towers.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/towers.json)）');
  lines.push('');
  lines.push('### 2.1 四类基础塔 Lv1–Lv3 数值与性价比推导');
  lines.push('');
  const baseRows = [];
  const artDisc = campaign.upgradeEffects.artillery.costMulAtTier3;
  for (const kind of towers.kinds) {
    const def = towers.base[kind];
    let cumCost = 0;
    for (let i = 0; i < 3; i++) {
      cumCost += def.cost[i];
      const refund = Math.round(cumCost * combat.sellRefundRatio);
      const count = kind === 'guard' ? (def.n?.[i] ?? 2) : (def.n?.[i] ?? 1);
      const cycle = kind === 'guard' ? 0.98 : def.rate[i];
      const dps = (def.dmg[i] * count) / cycle;
      const dpsPer100 = (dps / cumCost) * 100;
      const costStr =
        kind === 'bombard'
          ? `${def.cost[i]} (满科技 ${Math.round(def.cost[i] * artDisc)})`
          : `${def.cost[i]}`;
      const extra =
        kind === 'archer'
          ? `${count} 射手，暴击 ${pct(towers.baseTraits.archer.critChance)} (${towers.baseTraits.archer.critMul}x)`
          : kind === 'bombard'
            ? `最小射程 ${def.minRange}，溅射半径 ${def.splash[i]}，仅地面`
            : kind === 'spire'
              ? `连锁 ${def.jumps[i]} 目标（衰减 ${towers.baseTraits.spire.chainDecay}x），减速 ${pct(def.slow[i])} / ${def.slowT[i]}s`
              : `${count} 步兵，单兵 ${def.hp[i]} HP，复活 ${def.rate[i]}s`;
      baseRows.push([
        `${TOWER_NAMES[kind]} Lv.${i + 1}`,
        costStr,
        `${cumCost} (卖+${refund})`,
        `${def.range[i]}`,
        `${def.dmg[i]}`,
        kind === 'guard' ? '0.98s(普攻)' : `${def.rate[i]}s`,
        fmt(dps, 1),
        fmt(dpsPer100, 1),
        def.air ? '地+空' : '仅地面',
        extra,
      ]);
    }
  }
  lines.push(
    mdTable(
      ['塔种与等级', '本级造价', '累计投入 (拆塔返还)', '射程', '单次伤害', '攻击间隔', '单目标理论 DPS', '每100金 DPS', '对空能力', '机制与附带参数'],
      baseRows
    )
  );
  lines.push('');

  lines.push('### 2.2 八个四阶专精分支（Tier-4）全数值对比');
  lines.push('');
  const brRows = [];
  for (const kind of towers.kinds) {
    const baseLv3Cost = towers.base[kind].cost.reduce((a, b) => a + b, 0);
    for (const bid of towers.branchesByKind[kind]) {
      const br = towers.branches[bid];
      const totalCost = baseLv3Cost + br.cost;
      const units = br.base === 'archer' ? 3 : br.base === 'guard' ? (br.n ?? 3) : 1;
      const singleDps = (br.dmg * units) / br.rate;
      const jumps = br.jumps ?? 1;
      const decay = br.traits.chainDecay ?? 1;
      let multiFactor = 1;
      if (jumps > 1) {
        multiFactor = 0;
        for (let j = 0; j < jumps; j++) multiFactor += Math.pow(decay, j);
      }
      const multiDps = singleDps * multiFactor;
      const effCost = br.base === 'bombard'
        ? Math.round(towers.base.bombard.cost[0] * artDisc) + Math.round(towers.base.bombard.cost[1] * artDisc) + Math.round(towers.base.bombard.cost[2] * artDisc) + br.cost
        : totalCost;
      let traitDesc = '';
      if (bid === 'ranger') traitDesc = `真实伤害，毒伤 ${br.traits.poisonDps} DPS×${br.traits.poisonDur}s，${pct(br.traits.rootChance)} 藤蔓定身 ${br.traits.rootDur}s（不含Boss）`;
      else if (bid === 'musketeer') traitDesc = `穿甲 ${pct(br.traits.pierce)}，暴击率 ${pct(br.traits.critChance)}，暴击倍率 ${br.traits.critMul}x`;
      else if (bid === 'paladin') traitDesc = `${br.n}名圣骑（单兵 ${br.hp} HP），基础物甲 ${pct(br.traits.armor)}，脱战回血 ${pct(br.traits.healRate)}/s`;
      else if (bid === 'barbarian') traitDesc = `${br.n}名狂战（单兵 ${br.hp} HP），每 ${br.traits.cleaveEvery} 击横扫 ${pct(br.traits.cleaveMul)} 伤害（半径平方 ${br.traits.cleaveRadiusSq}）`;
      else if (bid === 'arcane') traitDesc = `2跳魔伤（衰减 ${decay}x），${pct(br.traits.teleportChance)} 概率传送敌军倒退 ${br.traits.teleportBack} 单位`;
      else if (bid === 'sorcerer') traitDesc = `5跳魔伤（衰减 ${decay}x），强减速 ${pct(br.traits.slow)}，强制保底破甲 ${pct(br.traits.minShred)}`;
      else if (bid === 'bertha') traitDesc = `主炮溅射 ${br.splash} + ${br.traits.clusterCount}枚集束弹（偏距 ${br.traits.clusterOffset}，各 ${pct(br.traits.clusterDmgMul)} 伤害）`;
      else if (bid === 'tesla') traitDesc = `电弧 ${br.jumps} 目标连锁（衰减 ${decay}x，跳距 ${br.traits.jumpRadius}），可打空`;

      brRows.push([
        BRANCH_NAMES[bid],
        TOWER_NAMES[br.base],
        `${br.cost} (总 ${effCost})`,
        `${br.range}`,
        `${br.dmg}`,
        `${br.rate}s`,
        fmt(singleDps, 1),
        jumps > 1 ? `${fmt(multiDps, 1)} (${jumps}跳)` : (bid === 'bertha' ? `${fmt(singleDps * (1 + br.traits.clusterCount * br.traits.clusterDmgMul), 1)} (含集束)` : `${fmt(singleDps, 1)}`),
        br.air ? '地+空' : '仅地面',
        traitDesc,
      ]);
    }
  }
  lines.push(
    mdTable(
      ['四阶分支', '前置基础塔', '转职花费 (总投入)', '射程', '单次基伤', '周期', '单目标 DPS', '峰值群伤 DPS', '对空', '专精核心机制与参数'],
      brRows
    )
  );
  lines.push('');

  // 3. Hero & Spells
  lines.push('---');
  lines.push('');
  lines.push('## 三、英雄与主动法术数值体系（[hero.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/hero.json) / [spells.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/spells.json)）');
  lines.push('');
  lines.push('### 3.1 圣骑士 · 奥尔德里克 Lv1–Lv10 成长表');
  lines.push('');
  lines.push(`- **基础参数**：物理护甲 **${pct(hero.armor)}**（等效物理 EHP 为面板生命 \`1 / ${1 - hero.armor} = ${fmt(1 / (1 - hero.armor), 2)}x\`），移速 **${hero.moveSpeed}**，索敌半径平方 \`${hero.aggroRadiusSq}\`（约 ${fmt(Math.sqrt(hero.aggroRadiusSq), 2)}m），脱战回血延迟 **${hero.healDelay}s**，速率 **${pct(hero.healRate)}/s**。`);
  lines.push(`- **日炎顺劈**：冷却 **${hero.skill.maxCd}s**（开局 ${hero.skill.initialCd}s），半径平方 \`${hero.skill.radiusSq}\`，造成 **${hero.skill.dmgMul}x 真实暴击范围伤害**，每次触发奖励 **${hero.skill.xpGain} XP**。`);
  lines.push(`- **经验来源**：普攻命中 **+${hero.xp.onHit} XP**，日炎顺劈 **+${hero.skill.xpGain} XP**，普通怪击杀 **\`max(${hero.xp.minKillXp}, bounty × ${hero.xp.bountyXpMul})\` XP**，首领击杀 **+${hero.xp.onBossKill} XP**（阵亡期间不获取经验）。`);
  lines.push(`- **复活时长**：0/1 阶科技 **${hero.baseRespawn}s**，2 阶 **${hero.baseRespawn - campaign.upgradeEffects.hero.respawnReduceByTier[2]}s**，3 阶 **${hero.baseRespawn - campaign.upgradeEffects.hero.respawnReduceByTier[3]}s**。`);
  lines.push('');

  const heroRows = [];
  let cumXp = 0;
  let nextXp = hero.baseNextXp;
  const maxHeroHpMul = 1 + 3 * campaign.upgradeEffects.hero.hpMulPerTier;
  const maxHeroDmgMul = 1 + 3 * campaign.upgradeEffects.hero.dmgMulPerTier;
  for (let lv = 1; lv <= hero.maxLevel; lv++) {
    const hp0 = hero.baseHp + (lv - 1) * hero.hpPerLevel;
    const dmg0 = hero.baseDmg + (lv - 1) * hero.dmgPerLevel;
    const hp3 = Math.round(hero.baseHp * maxHeroHpMul) + (lv - 1) * hero.hpPerLevel;
    const dmg3 = Math.round(hero.baseDmg * maxHeroDmgMul) + (lv - 1) * hero.dmgPerLevel;
    const cleave0 = Math.round(dmg0 * hero.skill.dmgMul);
    const cleave3 = Math.round(dmg3 * hero.skill.dmgMul);
    heroRows.push([
      `Lv.${lv}`,
      lv === hero.maxLevel ? '已满级' : `${nextXp}`,
      `${cumXp}`,
      `${hp0} (EHP ${effectiveHp(hp0, hero.armor, combat.armorCap)})`,
      `${dmg0} / 顺劈 ${cleave0}`,
      `${hp3} (EHP ${effectiveHp(hp3, hero.armor, combat.armorCap)})`,
      `${dmg3} / 顺劈 ${cleave3}`,
    ]);
    cumXp += nextXp;
    nextXp = Math.round(nextXp * hero.xpGrowth);
  }
  lines.push(
    mdTable(
      ['等级', '升下级所需 XP', '累计所需 XP', '0科技 生命 (物理EHP)', '0科技 攻击 / 顺劈', '满科技 生命 (物理EHP)', '满科技 攻击 / 顺劈'],
      heroRows
    )
  );
  lines.push('');

  lines.push('### 3.2 双主动法术按波次成长表');
  lines.push('');
  const spMet = spells.meteor;
  const spReinf = spells.reinforce;
  const maxMetDmgMul = 1 + 3 * campaign.upgradeEffects.meteor.dmgMulPerTier;
  const maxMetBurnMul = campaign.upgradeEffects.meteor.burnBonusAtTier3;
  const spellRows = [];
  for (let w = 1; w <= 10; w++) {
    const ws = 1 + Math.min(spMet.waveScaleCap, w * spMet.waveScalePerWave);
    const main0 = Math.round(spMet.dmg * ws);
    const sub0 = Math.round(main0 * spMet.subDmgMul);
    const burn0 = fmt(spMet.burnDps * ws, 1);
    const main3 = Math.round(spMet.dmg * maxMetDmgMul * ws);
    const sub3 = Math.round(main3 * spMet.subDmgMul);
    const burn3 = fmt(spMet.burnDps * maxMetBurnMul * ws, 1);
    const rHp = spReinf.baseHp + w * spReinf.hpPerWave;
    const rDmg = spReinf.baseDmg + Math.floor(w * spReinf.dmgPerWave);
    spellRows.push([
      `第 ${w} 波`,
      `${fmt(ws, 2)}x`,
      `${main0} + 2×${sub0} / 焦土 ${burn0} DPS`,
      `${main3} + 2×${sub3} / 焦土 ${burn3} DPS`,
      `${spReinf.count} 名 · ${rHp} HP / ${rDmg} 攻 (${spReinf.tempLife}s)`,
    ]);
  }
  lines.push(
    mdTable(
      ['波次', '波次法伤倍率', `陨石 0科技 (CD ${spMet.cd}s)`, `陨石 满科技 (CD ${spMet.cd - campaign.upgradeEffects.meteor.cdReduceAtTier2}s)`, `王国援军 (CD ${spReinf.cd}s)`],
      spellRows
    )
  );
  lines.push('');

  // 4. Monsters
  lines.push('---');
  lines.push('');
  lines.push('## 四、全 27 种敌军图鉴与 EHP 数值表（[monsters.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/monsters.json)）');
  lines.push('');
  const monRows = [];
  for (const [id, m] of Object.entries(monsters)) {
    const physEhp = effectiveHp(m.hp, m.physArmor, combat.armorCap);
    const magEhp = effectiveHp(m.hp, m.magicRes, combat.armorCap);
    const bountyPer100 = (m.bounty / m.hp) * 100;
    monRows.push([
      `\`${id}\` ${MONSTER_NAMES[id] || id}`,
      `${m.hp}`,
      `${m.spd}`,
      `${m.rad} / ${m.mass}`,
      `${m.bounty} (${fmt(bountyPer100, 1)}/100HP)`,
      `${m.lives}`,
      m.dmg > 0 ? `${m.dmg} / ${m.atkT}s` : '不近战',
      `${pct(m.physArmor)} (${physEhp})`,
      `${pct(m.magicRes)} (${magEhp})`,
      formatMonsterTraits(m),
    ]);
  }
  lines.push(
    mdTable(
      ['ID 与名称', '基础 HP', '基础移速', '半径/质量', '基础赏金 (每百血)', '扣血', '近战攻/周期', '物甲 (物理EHP)', '魔抗 (魔法EHP)', '特殊词条与行为'],
      monRows
    )
  );
  lines.push('');

  // 5. Waves, Biomes, Economy
  lines.push('---');
  lines.push('');
  lines.push('## 五、波次生成、生态权重、动态难度与经济模型（[waves.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/waves.json) / [campaign.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/campaign.json)）');
  lines.push('');
  lines.push('### 5.1 核心波次与经济公式');
  lines.push('');
  const sc = waves.scaling;
  const pr = waves.pressure;
  lines.push(`- **关卡难度系数**：$\\text{lv} = 1 + ${sc.levelMulStep} \\times \\text{level}$（战役第 1–5 关对应 \`level = 0..4\`，即 \`1.00x .. 2.00x\`）。`);
  lines.push(`- **单波出怪预算**：$$\\text{budget} = (${sc.budgetBase} + ${sc.budgetPerWave} \\times (k - 1)) \\times \\text{lv} \\times \\text{press} \\times (\\text{isBoss} ? ${sc.bossBudgetMul} : 1)$$`);
  lines.push(`  空中单位预算上限占比为 **${pct(sc.airBudgetRatio)}**，重型单位（\`cost >= 30\`）单波上限为 \`1 + floor(level / 2)\`。`);
  lines.push(`- **常规怪血量倍率**：$$\\text{hpMul} = (1 + ${sc.hpPerWave}(k-1)) \\times (1 + ${sc.hpPerLevel} \\times \\text{level}) \\times (${sc.hpPressBase} + ${sc.hpPressWeight} \\times \\text{press})$$`);
  lines.push(`- **首领血量倍率**：$$\\text{bossHpMul} = (1 + ${sc.bossHpPerLevel} \\times \\text{level}) \\times \\text{press}^{${sc.bossHpPressExp}}$$`);
  lines.push(`  首领波在队列清空后，只要 Boss 存活还会每 \`${sc.bossTrickleMinDelay}–${sc.bossTrickleMaxDelay}s\` 增援 1 波轻型杂兵（最多 ${sc.bossTrickleMax} 次），场上怪物总量软上限为 **${sc.maxActiveMonsters}**（召唤上限 **${sc.maxSummonMonsters}**）。`);
  lines.push(`- **后期刷怪节奏压缩 \`pace\`**：$$\\text{pace} = \\text{clamp}\\Bigl(\\frac{1}{\\sqrt{\\text{lv} \\times (${sc.pacePressBase} + ${sc.pacePressWeight} \\times \\text{press})}},\\ ${sc.paceMin},\\ ${sc.paceMax}\\Bigr)$$`);
  lines.push(`- **敌军攻击与赏金缩放**：敌军攻击倍率 \`dmgMul = ${sc.monsterDmgBase} + ${sc.monsterDmgPerLevel} × level\`；击杀赏金倍率 \`bountyMul = 1 + ${sc.bountyMulPerLevel} × level\`。`);
  lines.push(`- **波末金币奖励**：$$\\text{waveEndGold} = ${sc.waveEndGoldBase} + ${sc.waveEndGoldPerWave}k + ${sc.waveEndGoldPerLevel} \\times \\text{level}$$`);
  lines.push(`- **动态压力 \`G.press\`（区间 \`[${pr.min}, ${pr.max}]\`）**：零漏怪 \`×${pr.zeroLeakMul}\`；漏怪 \`≥${pr.midLeakCount}\` 乘 \`${pr.midLeakMul}\`；漏怪 \`≥${pr.highLeakCount}\` 乘 \`${pr.highLeakMul}\`；剩余生命 \`≤${pr.lowLivesThreshold}\` 额外乘 \`${pr.lowLivesMul}\`；进入新关卡/新层时向 \`1.0\` 回归 \`${pct(pr.stageResetLerp)}\`。`);
  lines.push('');

  lines.push('### 5.2 `ROSTER` 刷怪池（20 种可抽取单位）');
  lines.push('');
  const rosterRows = Object.entries(waves.roster).map(([id, r]) => [
    `\`${id}\` ${MONSTER_NAMES[id] || id}`,
    `${r.cost}`,
    `${r.min}–${r.max}`,
    `${r.gap}s`,
    `第 ${r.unlock} 关/波`,
    `${r.weight}`,
  ]);
  lines.push(
    mdTable(
      ['怪物 ID', '预算消耗 (cost)', '每组数量', '组内间隔', '默认解锁总波次', '基础抽取权重'],
      rosterRows
    )
  );
  lines.push('');

  lines.push('### 5.3 五大关卡战役配置与生态刷怪倾向');
  lines.push('');
  const stRows = campaign.stages.map(st => {
    const sp = waves.biomeSpawns[st.biomeKey];
    const lv = 1 + sc.levelMulStep * st.idx;
    const b1 = Math.round(calcWaveBudget(waves, st.idx, 1, 1, false));
    const bLast = Math.round(calcWaveBudget(waves, st.idx, st.waves, 1, true));
    const mobTags = Object.entries(sp.mobs).map(([k, v]) => `${k}:${v}x`).join(', ');
    const earlyTags = Object.entries(sp.early).map(([k, v]) => `${k}@W${v}`).join(', ');
    return [
      `第 ${st.idx + 1} 关 · ${BIOME_NAMES[st.biomeKey]}`,
      `${st.seed}`,
      `${st.waves} 波 (第${st.waves}波 Boss)`,
      `${st.startGold}`,
      `${fmt(lv, 2)}x`,
      `${fmt(1 + sc.hpPerLevel * st.idx, 2)}x`,
      `${fmt(1 + sc.bountyMulPerLevel * st.idx, 2)}x`,
      `${b1} / ${bLast} (1.0压)`,
      sp.boss.map(b => MONSTER_NAMES[b] || b).join(' / '),
      `${mobTags} (${earlyTags})`,
    ];
  });
  lines.push(
    mdTable(
      ['关卡与生态', '固定种子', '总波数', '初始金币', '难度 `lv`', '基础血倍', '赏金倍率', '首/末波预算', '专属 Boss', '生态权重与提前解锁'],
      stRows
    )
  );
  lines.push('');

  // 6. Meta Upgrade Tree
  lines.push('---');
  lines.push('');
  lines.push('## 六、王国星辰科技树数值矩阵（[campaign.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/campaign.json)）');
  lines.push('');
  lines.push(`- **星辰评定规则**（满血 ${campaign.maxLives}）：剩余 \`>= ${campaign.starThresholds.threeLives}\` 生命获 **3 星**，\`>= ${campaign.starThresholds.twoLives}\` 生命获 **2 星**，其余胜利获 **1 星**。`);
  lines.push(`- **投入约束**：每类 1/2/3 阶分别消耗 **${campaign.upgradeCosts.join(' / ')} 星**（单类满阶共 **6 星**，6 类总容量 **36 星** vs 战役满分 **${campaign.stages.length * 3} 星**，强制存在构筑取舍，支持无限次免费重置返还）。`);
  lines.push('');
  const fx = campaign.upgradeEffects;
  lines.push(
    mdTable(
      ['科技分支', '1 阶 (1 星)', '2 阶 (2 星)', '3 阶 (3 星)', '满级累计总收益'],
      [
        [CATEGORY_NAMES.archer, `+${pct(fx.archer.dmgMulPerTier)} 箭塔伤害`, `+${pct(fx.archer.dmgMulPerTier)} 伤 +${fx.archer.rangeBonusAtTier2} 射程`, `+${pct(fx.archer.dmgMulPerTier)} 伤 +${pct(fx.archer.critBonusAtTier3)} 暴击`, `+${pct(fx.archer.dmgMulPerTier * 3)} 伤害，+${fx.archer.rangeBonusAtTier2} 射程，+${pct(fx.archer.critBonusAtTier3)} 暴击`],
        [CATEGORY_NAMES.barracks, `+${pct(fx.barracks.hpMulPerTier)} 士兵生命`, `+${pct(fx.barracks.hpMulPerTier)} 生命，+${pct(fx.barracks.armorAtTier2)} 护甲`, `+${pct(fx.barracks.hpMulPerTier)} 生命，复活时间 ×${fx.barracks.respawnMulAtTier3}`, `+${pct(fx.barracks.hpMulPerTier * 3)} 生命，+${pct(fx.barracks.armorAtTier2)} 物甲，-${pct(1 - fx.barracks.respawnMulAtTier3)} 复活时间`],
        [CATEGORY_NAMES.mage, `+${pct(fx.mage.dmgMulPerTier)} 法塔伤害`, `+${pct(fx.mage.slowBonusAtTier2)} 减速效果`, `+${pct(fx.mage.shredAtTier3)} 法术破甲`, `+${pct(fx.mage.dmgMulPerTier * 3)} 伤害，+${pct(fx.mage.slowBonusAtTier2)} 减速，+${pct(fx.mage.shredAtTier3)} 破甲`],
        [CATEGORY_NAMES.artillery, `+${pct(fx.artillery.dmgMulPerTier)} 炮击伤害`, `+${pct(fx.artillery.splashMulAtTier2 - 1)} 溅射范围`, `建升造价 ×${fx.artillery.costMulAtTier3}`, `+${pct(fx.artillery.dmgMulPerTier * 3)} 伤害，+${pct(fx.artillery.splashMulAtTier2 - 1)} 溅射半径，-${pct(1 - fx.artillery.costMulAtTier3)} 造价`],
        [CATEGORY_NAMES.meteor, `+${pct(fx.meteor.dmgMulPerTier)} 陨石伤害`, `-${fx.meteor.cdReduceAtTier2}s 陨石冷却`, `焦土伤害 ×${fx.meteor.burnBonusAtTier3}`, `+${pct(fx.meteor.dmgMulPerTier * 3)} 伤害，-${fx.meteor.cdReduceAtTier2}s 冷却，+${pct(fx.meteor.burnBonusAtTier3 - 1)} 焦土伤害`],
        [CATEGORY_NAMES.hero, `+${pct(fx.hero.hpMulPerTier)} 生命 / +${pct(fx.hero.dmgMulPerTier)} 攻`, `复活 -${fx.hero.respawnReduceByTier[2]}s（含2阶生命/攻击）`, `复活 -${fx.hero.respawnReduceByTier[3]}s（含3阶生命/攻击）`, `+${pct(fx.hero.hpMulPerTier * 3)} 生命，+${pct(fx.hero.dmgMulPerTier * 3)} 攻击，复活 -${fx.hero.respawnReduceByTier[3]}s`],
      ]
    )
  );
  lines.push('');

  // 7. Quality & AI & E2E Benchmark
  lines.push('---');
  lines.push('');
  lines.push('## 七、画质预设、AI 测试基准与平衡性观察');
  lines.push('');
  lines.push('### 7.1 渲染画质预设（[settings.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/core/settings.ts)）');
  lines.push('');
  lines.push(
    mdTable(
      ['预设档位', '渲染分辨率倍率', '最大内部宽度', '月光阴影分辨率', '烽火阴影分辨率', '塔灯动态投影', '天气粒子数', 'Bloom 泛光'],
      Object.entries(quality).map(([k, q]) => [
        `\`${k}\``,
        `${q.scale}x`,
        `${q.maxW}px`,
        `${q.moonShadow}`,
        `${q.beaconShadow}`,
        q.spotShadows ? '开启' : '关闭',
        `${q.weatherCount}`,
        q.bloom ? '开启' : '关闭',
      ])
    )
  );
  lines.push('');
  lines.push('### 7.2 `#ai` 测试指挥官与 5 关 E2E 基准实测对照');
  lines.push('');
  lines.push(`- **AI 理想塔配比**：箭塔 ${pct(waves.ai.idealMix.archer)} / 炮台 ${pct(waves.ai.idealMix.bombard)} / 法塔 ${pct(waves.ai.idealMix.spire)} / 兵营 ${pct(waves.ai.idealMix.guard)}；决策频率每 ${waves.ai.thinkInterval}s，场上有 Boss 或 >=${waves.ai.meteorMinEnemies} 名敌人释放陨石，未阻拦先锋进度 >${pct(waves.ai.reinforceMinProg)} 时部署援军，金币 <${waves.ai.earlyCallMaxGold} 且已有 >=${waves.ai.earlyCallMinTowers} 座塔时提前召怪。`);
  lines.push('- **最新 `npm run test:e2e` 实测数据**（第 1–2 关 0 星科技，第 3–5 关自动花费星数）：');
  lines.push('');
  lines.push(
    mdTable(
      ['关卡', '目标波数', 'Boss 波次', '结算', '剩余生命', '获星', '四阶塔数', '英雄等级', '模拟耗时'],
      [
        ['第 1 关 (Ashen)', '6', '6', '`victory`', '20 / 20', '3', '0', '8', '190.0s'],
        ['第 2 关 (Frost)', '7', '7', '`victory`', '20 / 20', '3', '3', '10', '308.9s'],
        ['第 3 关 (Fen)', '8', '8', '`victory`', '20 / 20', '3', '11', '10', '394.3s'],
        ['第 4 关 (Ember)', '9', '9', '`victory`', '20 / 20', '3', '11', '10', '566.1s'],
        ['第 5 关 (Dunes)', '10', '10', '`victory`', '20 / 20', '3', '11', '10', '732.3s'],
      ]
    )
  );
  lines.push('');
  lines.push('### 7.3 平衡性观察与调参建议（策划参考，非当前实装行为）');
  lines.push('');
  lines.push('1. **前期（1–2 关）与满建筑节奏**：11 座基座可在第 3–5 关中期即全部升满四阶分支，导致 `20/20` 满血通关；若希望提高 3–5 关压力（目标接近 14–18 血过关以拉开 2 星/3 星区分度），可优先上调 `waves.json -> scaling.hpPerLevel`（当前 `0.27` -> 建议试测 `0.32`）或下调 `campaign.json -> stages[2..4].startGold`（`400/440/480` -> `340/360/380`）。');
  lines.push('2. **特斯拉塔 vs 大贝莎炮定位对比**：大贝莎炮单目标基伤 145（含集束爆发高），仅打地面；特斯拉 5 跳电弧可对空，清群与高甲魔伤效率极强，后续可通过 `towers.json -> branches.tesla.traits.chainDecay`（当前 `0.82`）微调清群衰减。');
  lines.push('3. **热调参验证方式**：任何数值修改仅需编辑 `src/data/*.json`，随后依次执行 `npm run docs:gdd && npm run test && npm run test:e2e`，即可完成文档同步与全 5 关回归压测。');
  lines.push('');

  return lines.join('\n');
}

function calcWaveBudget(waves, level, k, press, isBoss) {
  const sc = waves.scaling;
  const lv = 1 + sc.levelMulStep * level;
  return (sc.budgetBase + sc.budgetPerWave * (k - 1)) * lv * press * (isBoss ? sc.bossBudgetMul : 1);
}

function assertZeroEmoji(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const match = content.match(/\p{Extended_Pictographic}/u);
  if (match) {
    throw new Error(`Emoji character "${match[0]}" found in ${filePath}`);
  }
}

fs.mkdirSync(DOCS_DIR, { recursive: true });
const outPath = path.join(DOCS_DIR, 'GDD_NUMERICS.md');
fs.writeFileSync(outPath, generateNumerics(), 'utf8');

assertZeroEmoji(outPath);
const gddPath = path.join(DOCS_DIR, 'GDD.md');
if (fs.existsSync(gddPath)) assertZeroEmoji(gddPath);

console.log('[docs:gdd OK] Generated', path.relative(ROOT, outPath));
