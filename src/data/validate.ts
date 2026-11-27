import type { GameDataBundle } from './schema';

/** Validates cross-references and numerical bounds across the game data bundle. */
export function validateGameData(data: GameDataBundle): string[] {
  const errors: string[] = [];

  if (data.combat.armorCap <= 0 || data.combat.armorCap > 1) {
    errors.push(`combat.armorCap out of range: ${data.combat.armorCap}`);
  }
  if (data.combat.sellRefundRatio < 0 || data.combat.sellRefundRatio > 1) {
    errors.push(`combat.sellRefundRatio out of range: ${data.combat.sellRefundRatio}`);
  }

  for (const kind of data.towers.kinds) {
    const def = data.towers.base[kind];
    if (!def) {
      errors.push(`Missing base tower definition: ${kind}`);
      continue;
    }
    for (let i = 0; i < 3; i++) {
      if (def.cost[i] <= 0 || def.range[i] <= 0 || def.rate[i] <= 0) {
        errors.push(`Invalid base tower stats on ${kind} tier ${i + 1}`);
      }
    }
    const pair = data.towers.branchesByKind[kind];
    if (!pair || pair.length !== 2) {
      errors.push(`Invalid branchesByKind mapping for ${kind}`);
      continue;
    }
    for (const bid of pair) {
      const br = data.towers.branches[bid];
      if (!br || br.base !== kind) {
        errors.push(`Branch ${bid} does not map cleanly back to ${kind}`);
      } else if (br.cost <= 0 || br.range <= 0 || br.rate <= 0 || br.dmg <= 0) {
        errors.push(`Invalid stats on branch ${bid}`);
      }
    }
  }

  for (const [id, m] of Object.entries(data.monsters)) {
    if (m.hp <= 0 || m.spd <= 0 || m.rad <= 0 || m.mass <= 0) {
      errors.push(`Invalid monster core stats on ${id}`);
    }
    if (m.physArmor < 0 || m.physArmor > 1 || m.magicRes < 0 || m.magicRes > 1) {
      errors.push(`Resistances out of [0,1] on ${id}`);
    }
    if (m.split && !data.monsters[m.split[0]]) {
      errors.push(`Monster ${id} split references unknown monster ${m.split[0]}`);
    }
    if (m.summon && !data.monsters[m.summon.type]) {
      errors.push(`Monster ${id} summon references unknown monster ${m.summon.type}`);
    }
  }

  for (const [id, r] of Object.entries(data.waves.roster)) {
    if (!data.monsters[id]) errors.push(`waves.roster references unknown monster ${id}`);
    if (r.cost <= 0 || r.min <= 0 || r.max < r.min || r.gap <= 0 || r.unlock < 1) {
      errors.push(`Invalid roster entry for ${id}`);
    }
  }

  for (const st of data.campaign.stages) {
    const sp = data.waves.biomeSpawns[st.biomeKey];
    if (!sp) {
      errors.push(`Stage ${st.idx} biomeKey ${st.biomeKey} missing from waves.biomeSpawns`);
      continue;
    }
    for (const bossId of sp.boss) {
      if (!data.monsters[bossId] || !data.monsters[bossId].boss) {
        errors.push(`Biome ${st.biomeKey} references invalid boss ${bossId}`);
      }
    }
    for (const mobId of [...Object.keys(sp.mobs), ...Object.keys(sp.early)]) {
      if (!data.monsters[mobId]) {
        errors.push(`Biome ${st.biomeKey} references unknown monster ${mobId}`);
      }
    }
  }

  if (data.hero.baseHp <= 0 || data.hero.maxLevel < 1 || data.hero.baseNextXp <= 0) {
    errors.push('Invalid hero baseline stats');
  }
  if (data.spells.meteor.cd <= 0 || data.spells.reinforce.cd <= 0) {
    errors.push('Invalid spell cooldowns');
  }

  return errors;
}
