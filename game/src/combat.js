// Fighting, cold and falling: the numbers behind every turn. No drawing
// and no browser in here — just damage, death and the cause of it.

import { attackPower } from './gear.js';
import { COLD_DEEPEN_NIGHTS, COLD_MAX, DAY_LENGTH } from './config.js';

// One bump attack against a foe. Returns the damage dealt and whether
// the foe died. The ice axe hits harder than bare hands.
export function playerAttack(foe, carried) {
  const dmg = attackPower(carried);
  foe.hp -= dmg;
  return { damage: dmg, killed: foe.hp <= 0 };
}

// A foe's counter-hit when the adventurer stands beside it.
export function foeAttack(foe) {
  return foe.atk;
}

// How hard the night cold bites on this turn: 1 HP, deepening by 1
// every COLD_DEEPEN_NIGHTS nights, up to COLD_MAX. Nights are counted
// from whole day cycles, so the first night is always level 1.
export function coldLevel(turns) {
  const nights = Math.floor(turns / DAY_LENGTH);
  return Math.min(COLD_MAX, 1 + Math.floor(nights / COLD_DEEPEN_NIGHTS));
}

// Night cold: `level` HP a turn at night, unless warm. The level
// deepens as the nights pile up (see COLD_DEEPEN_NIGHTS). Returns damage.
export function coldDamage(isNight, warm, level) {
  if (!isNight) return 0;
  return warm ? 0 : Math.max(1, level || 1);
}

// Eat herbs: heal 8 HP, never above the maximum.
export function eatHerbs(hp, maxHp) {
  return Math.min(maxHp, hp + 8);
}

// The death line: what killed the run, for the end screen.
export function deathCause(kind, detail) {
  if (kind === 'foe') return `Slain by ${detail}`;
  if (kind === 'cold') return 'Frozen in the night cold';
  if (kind === 'crevasse') return 'Lost in a crevasse';
  if (kind === 'blizzard') return 'Flayed by the blizzard';
  if (kind === 'scree') return 'Cut down on the scree';
  return 'The mountain kept you';
}
