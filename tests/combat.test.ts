import { describe, expect, it } from 'vitest';
import { G } from '@/core/state';
import { computeDamage } from '@/gameplay/monsters';
import { reduceSpellCooldowns, resetSpells } from '@/gameplay/spells';
import { summarizeWave } from '@/gameplay/game';

describe('combat mechanics', () => {
  it('computes physical armor, magic resistance, pierce, shred, and true damage accurately', () => {
    // 50% physical armor halves physical damage cleanly
    expect(computeDamage(100, 'physical', 0.5, 0)).toBeCloseTo(50, 5);
    // 40% armor shred reduces 0.5 armor to 0.3 effective armor -> 70 damage
    expect(computeDamage(100, 'physical', 0.5, 0, { shredF: 0.4 })).toBeCloseTo(70, 5);
    // Magic damage bypasses physical armor and uses magicRes
    expect(computeDamage(100, 'magic', 0.7, 0.25)).toBeCloseTo(75, 5);
    // True damage ignores both physical armor and magic resistance
    expect(computeDamage(42, 'true', 0.8, 0.8)).toBe(42);
    // Cap effective mitigation at 85% and minimum damage at 1
    expect(computeDamage(10, 'physical', 0.99, 0)).toBeCloseTo(1.5, 5);
    expect(computeDamage(0.2, 'true', 0, 0)).toBe(1);
  });

  it('summarizes upcoming wave queue preserving order and counts', () => {
    const summary = summarizeWave([
      { t: 0, type: 'skel', hpMul: 1 },
      { t: 0.4, type: 'rat', hpMul: 1 },
      { t: 0.8, type: 'skel', hpMul: 1 },
      { t: 1.5, type: 'knight', hpMul: 1.1 },
    ]);
    expect(summary).toEqual([
      { type: 'skel', count: 2 },
      { type: 'rat', count: 1 },
      { type: 'knight', count: 1 },
    ]);
  });

  it('reduces spell cooldowns proportionally when waves are called early', () => {
    resetSpells();
    G.spells.meteor.cd = 20;
    G.spells.reinforce.cd = 6;
    reduceSpellCooldowns(8);
    expect(G.spells.meteor.cd).toBe(12);
    expect(G.spells.reinforce.cd).toBe(0);
    resetSpells();
  });
});
