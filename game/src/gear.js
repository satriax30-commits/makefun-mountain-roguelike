// Gear: the seven things found in the pass. Five of them gate a hazard:
// without the right gear you cannot cross it, or you cross it hurt.
// The other two keep you alive in a fight or in the cold.

// id, glyph on the map, name, and the one line the panel shows.
export const GEAR = {
  rope: { id: 'rope', glyph: 'r', name: 'Rope', color: '#c9a86a', line: 'Rope — cross ice bridges' },
  axe: { id: 'axe', glyph: 'x', name: 'Ice Axe', color: '#bcd6e8', line: 'Ice Axe — cross crevasses, +2 attack' },
  lantern: { id: 'lantern', glyph: 'l', name: 'Lantern', color: '#ffb347', line: 'Lantern — enter dark tunnels, see further' },
  cloak: { id: 'cloak', glyph: 'c', name: 'Warm Cloak', color: '#7dc98a', line: 'Warm Cloak — night cold cannot bite' },
  crampons: { id: 'crampons', glyph: 'n', name: 'Crampons', color: '#9aa3b2', line: 'Crampons — cross scree slopes unhurt' },
  torch: { id: 'torch', glyph: 'f', name: 'Torch', color: '#e88a3c', line: 'Torch — light braziers, scare small foes (3 uses)' },
  herbs: { id: 'herbs', glyph: 'h', name: 'Dried Herbs', color: '#8ac98a', line: 'Herbs — eat to heal 8 HP (press E)' },
};

export const GEAR_IDS = ['rope', 'axe', 'lantern', 'cloak', 'crampons', 'torch', 'herbs'];

// Which gear each hazard demands, and what happens without it.
// blocked: the tile refuses you outright. damage: you may cross, hurt.
export const HAZARD_GATE = {
  '=': { gear: 'rope', name: 'ice bridge', blocked: true, damage: 0, blockLine: 'The ice bridge sways — you need a ROPE to cross.' },
  V: { gear: 'axe', name: 'crevasse', blocked: false, damage: 6, blockLine: 'The crevasse bites without an ICE AXE: -6 HP.' },
  D: { gear: 'lantern', name: 'dark tunnel', blocked: true, damage: 0, blockLine: 'The tunnel is pitch dark — you need a LANTERN.' },
  B: { gear: 'cloak', name: 'blizzard', blocked: false, damage: 2, blockLine: 'The blizzard flays you without a WARM CLOAK: -2 HP.' },
  S: { gear: 'crampons', name: 'scree slope', blocked: false, damage: 3, blockLine: 'Loose scree cuts your feet without CRAMPONS: -3 HP.' },
};

// Can the adventurer step onto this tile? Returns {ok, damage, line}.
export function checkStep(tile, carried) {
  const gate = HAZARD_GATE[tile];
  if (!gate) return { ok: true, damage: 0, line: '' };
  if (carried.has(gate.gear)) return { ok: true, damage: 0, line: '' };
  if (gate.blocked) return { ok: false, damage: 0, line: gate.blockLine };
  return { ok: true, damage: gate.damage, line: gate.blockLine };
}

// Attack power: the ice axe is also a weapon.
export function attackPower(carried) {
  return carried.has('axe') ? 6 : 4;
}

// How far the adventurer sees: the lantern nearly doubles the sight radius.
// Tiles past it are dimmed, never hidden, so the map still reads at a glance.
export function sightRadius(carried) {
  return carried.has('lantern') ? 16 : 9;
}

// Is the adventurer warm tonight? Cloak, or a lit brazier one step away.
export function isWarm(carried, nearBrazier) {
  return carried.has('cloak') || nearBrazier;
}

// The torch is a finite scare, not a free pass: three uses, and only a
// foe small enough to fear flame (8 HP or less) can be driven off.
// Trolls, wraiths and the White Beast are too big to frighten.
export const TORCH_USES = 3;
export const TORCH_MAX_HP = 8;

// Does this foe carry a flame? A torch or a lantern lights a brazier.
export function hasFlame(carried) {
  return carried.has('torch') || carried.has('lantern');
}
