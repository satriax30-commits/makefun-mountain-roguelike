// The six foe kinds of the pass. Each has one glyph, one job and one
// temper: bats flit, wolves hunt in the open, leopards hit hard, imps
// nip from the dark, trolls block the narrow ways, wraiths freeze.

// glyph, name, hp, attack, colour, and how it behaves on its turn.
export const FOES = {
  bat: { kind: 'bat', glyph: 'b', name: 'cave bat', hp: 4, atk: 1, color: '#9aa3b2', temper: 'flits' },
  wolf: { kind: 'wolf', glyph: 'w', name: 'grey wolf', hp: 6, atk: 2, color: '#8a7f6a', temper: 'hunts' },
  leopard: { kind: 'leopard', glyph: 'L', name: 'snow leopard', hp: 8, atk: 3, color: '#d8d2c0', temper: 'stalks' },
  imp: { kind: 'imp', glyph: 'i', name: 'ice imp', hp: 5, atk: 2, color: '#7dc9d6', temper: 'nips' },
  troll: { kind: 'troll', glyph: 'R', name: 'rock troll', hp: 14, atk: 4, color: '#a89a7a', temper: 'blocks' },
  wraith: { kind: 'wraith', glyph: 'W', name: 'avalanche wraith', hp: 10, atk: 3, color: '#bcd6e8', temper: 'freezes' },
  beast: { kind: 'beast', glyph: 'M', name: 'the White Beast', hp: 20, atk: 5, color: '#ffffff', temper: 'rules the heights' },
};

export const FOE_KINDS = ['bat', 'wolf', 'leopard', 'imp', 'troll', 'wraith'];

// Which foes live in which region: low regions hold bats and wolves,
// high regions hold leopards, imps, trolls and wraiths.
export function foesForRegion(region) {
  if (region <= 2) return ['bat', 'wolf'];
  if (region <= 4) return ['wolf', 'leopard', 'imp'];
  if (region <= 6) return ['leopard', 'imp', 'troll'];
  return ['troll', 'wraith', 'leopard'];
}

// Trolls and wraiths are slow: they move every second turn, so the
// adventurer can outrun them or pick the fight on their own terms.
const SLOW = new Set(['troll', 'wraith']);

// Make one foe of the given kind at a floor tile.
export function makeFoe(kind, x, y) {
  const base = FOES[kind];
  return { kind, glyph: base.glyph, name: base.name, hp: base.hp, maxHp: base.hp, atk: base.atk, color: base.color, x, y, distracted: 0, fled: 0, pace: 0, cowed: false };
}

// One foe step: if it is distracted or fleeing it wanders away; if the
// adventurer is in sight it closes in; otherwise it holds its ground.
// The step is greedy and seeded, so the same seed plays the same hunt.
// Returns true when the foe actually moved a tile.
export function foeStep(foe, px, py, isFloor, random) {
  // A foe driven off by fire never hunts again: it holds its ground and
  // lets the adventurer pass. It still defends itself if cornered.
  if (foe.cowed && foe.fled === 0) return false;
  if (foe.distracted > 0) {
    foe.distracted -= 1;
    wander(foe, isFloor, random);
    return true;
  }
  if (foe.fled > 0) {
    foe.fled -= 1;
    flee(foe, px, py, isFloor, random);
    return true;
  }
  const dist = Math.abs(foe.x - px) + Math.abs(foe.y - py);
  if (dist > 8 || dist === 0) return false;
  // Slow kinds move every second turn.
  if (SLOW.has(foe.kind)) {
    foe.pace += 1;
    if (foe.pace % 2 === 1) return false;
  }
  const dx = px > foe.x ? 1 : px < foe.x ? -1 : 0;
  const dy = py > foe.y ? 1 : py < foe.y ? -1 : 0;
  // Seeded tie-break: sometimes the foe cuts across, sometimes it runs straight.
  const xFirst = random() < 0.5;
  if (xFirst) {
    if (dx !== 0 && isFloor(foe.x + dx, foe.y)) {
      foe.x += dx;
      return true;
    }
    if (dy !== 0 && isFloor(foe.x, foe.y + dy)) {
      foe.y += dy;
      return true;
    }
  } else {
    if (dy !== 0 && isFloor(foe.x, foe.y + dy)) {
      foe.y += dy;
      return true;
    }
    if (dx !== 0 && isFloor(foe.x + dx, foe.y)) {
      foe.x += dx;
      return true;
    }
  }
  return false;
}

function wander(foe, isFloor, random) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const d = dirs[Math.floor(random() * dirs.length)];
  if (isFloor(foe.x + d[0], foe.y + d[1])) {
    foe.x += d[0];
    foe.y += d[1];
  }
}

function flee(foe, px, py, isFloor, random) {
  const dx = foe.x > px ? 1 : foe.x < px ? -1 : 0;
  const dy = foe.y > py ? 1 : foe.y < py ? -1 : 0;
  const xFirst = random() < 0.5;
  if (xFirst) {
    if (dx !== 0 && isFloor(foe.x + dx, foe.y)) foe.x += dx;
    else if (dy !== 0 && isFloor(foe.x, foe.y + dy)) foe.y += dy;
  } else if (dy !== 0 && isFloor(foe.x, foe.y + dy)) foe.y += dy;
  else if (dx !== 0 && isFloor(foe.x + dx, foe.y)) foe.x += dx;
}
