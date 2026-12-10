// The seeded mountain pass: nine connected regions in a 3x3 rise, from
// the trailhead (region 1) to the high shrine (region 9). Walls are '#',
// floors '.', gates '+' join neighbours, and five hazards sit on the
// roads between regions, each gated by one piece of gear.
//
// Regions are numbered left-to-right, top-to-bottom:
//   1 2 3
//   4 5 6
//   7 8 9

import { MAP, TILE } from './config.js';
import { pick } from './seed.js';
import { foesForRegion, makeFoe } from './foes.js';

export const REGION_COUNT = 9;

// Each region's room: x, y, width, height on the grid.
function regionRect(index) {
  const rx = (index - 1) % 3;
  const ry = Math.floor((index - 1) / 3);
  return { x: rx * 21 + 2, y: ry * 9 + 2, w: 18, h: 7, cx: rx * 21 + 10, cy: ry * 9 + 5 };
}

export function regionOf(x, y) {
  const rx = Math.min(2, Math.max(0, Math.floor((x - 2) / 21)));
  const ry = Math.min(2, Math.max(0, Math.floor((y - 2) / 9)));
  return ry * 3 + rx + 1;
}

// Build the whole pass from one seeded generator. Returns the grid plus
// every placed thing: gear, foes, the clue stone, the quest target.
export function buildPass(random, quest) {
  const cols = MAP.cols;
  const rows = MAP.rows;
  const grid = [];
  for (let y = 0; y < rows; y += 1) grid.push(new Array(cols).fill(TILE.WALL));

  const rects = [];
  for (let r = 1; r <= REGION_COUNT; r += 1) {
    const rc = regionRect(r);
    rects.push(rc);
    for (let y = rc.y; y < rc.y + rc.h; y += 1) {
      for (let x = rc.x; x < rc.x + rc.w; x += 1) grid[y][x] = TILE.FLOOR;
    }
  }

  // Corridors join each region to its right and lower neighbour. Every
  // corridor is TWO tiles wide: one foe can never plug the only road.
  function carveH(x0, x1, y) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
      if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.GATE;
      if (grid[y + 1][x] === TILE.WALL) grid[y + 1][x] = TILE.GATE;
    }
  }
  function carveV(y0, y1, x) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
      if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.GATE;
      if (grid[y][x + 1] === TILE.WALL) grid[y][x + 1] = TILE.GATE;
    }
  }
  for (let r = 1; r <= REGION_COUNT; r += 1) {
    const rc = rects[r - 1];
    if (r % 3 !== 0) carveH(rc.x + rc.w, rc.x + rc.w + 2, rc.cy);
    if (r <= 6) carveV(rc.y + rc.h, rc.y + rc.h + 1, rc.cx);
  }

  // Hazards on the roads, each on a gate tile between two regions.
  // The gear that opens each one is placed BEFORE its gate, never after.
  const hazards = [
    { tile: TILE.BRIDGE, between: [1, 2], gear: 'rope' },
    { tile: TILE.TUNNEL, between: [2, 3], gear: 'lantern' },
    { tile: TILE.CREVASSE, between: [3, 6], gear: 'axe' },
    { tile: TILE.BLIZZARD, between: [4, 5], gear: 'cloak' },
    { tile: TILE.SCREE, between: [6, 9], gear: 'crampons' },
  ];
  for (const hz of hazards) {
    const a = rects[hz.between[0] - 1];
    const b = rects[hz.between[1] - 1];
    const gx = Math.floor((a.cx + b.cx) / 2);
    const gy = Math.floor((a.cy + b.cy) / 2);
    // The hazard spans the corridor's FULL cross-section, so there is
    // no way around it: a horizontal corridor is 3 tiles wide and 2
    // tall, a vertical one 2 wide and 2 tall, and every one of those
    // tiles carries the hazard. Covering only the midpoint column
    // would leave a gap the player could slip through without the
    // gear, so the gate would be a decoration, not a decision.
    if (a.cy === b.cy) {
      for (let x = a.x + a.w; x < b.x; x += 1) {
        for (let y = a.cy; y <= a.cy + 1; y += 1) grid[y][x] = hz.tile;
      }
    } else {
      for (let y = a.y + a.h; y < b.y; y += 1) {
        for (let x = a.cx; x <= a.cx + 1; x += 1) grid[y][x] = hz.tile;
      }
    }
  }

  // Braziers: cold ones in regions 2, 5 and 8; a torch lights them.
  const braziers = [];
  for (const r of [2, 5, 8]) {
    const rc = rects[r - 1];
    const bx = rc.x + 2 + Math.floor(random() * (rc.w - 4));
    const by = rc.y + 1 + Math.floor(random() * (rc.h - 2));
    grid[by][bx] = TILE.BRAZIER_COLD;
    braziers.push({ x: bx, y: by, lit: false });
  }

  // The altar (quest return) and the trailhead, both in region 1.
  const start = rects[0];
  const altar = { x: start.x + 1, y: start.y + 1 };
  grid[altar.y][altar.x] = TILE.ALTAR;
  const startPos = { x: start.cx, y: start.cy };
  grid[startPos.y][startPos.x] = TILE.START;

  // The clue stone in region 3: the one true clue, always findable.
  const clueRoom = rects[2];
  const clue = { x: clueRoom.x + 2, y: clueRoom.cy };
  grid[clue.y][clue.x] = TILE.CLUE;

  // Gear on the ground, each before the hazard it opens.
  const gearSpots = [
    { id: 'rope', region: 1 },
    { id: 'torch', region: 1 },
    { id: 'lantern', region: 2 },
    { id: 'herbs', region: 2 },
    { id: 'axe', region: 3 },
    { id: 'cloak', region: 2 },
    { id: 'herbs', region: 5 },
    { id: 'crampons', region: 5 },
    { id: 'herbs', region: 7 },
  ];
  const gear = [];
  for (const spot of gearSpots) {
    const rc = rects[spot.region - 1];
    let gx = 0;
    let gy = 0;
    for (let tries = 0; tries < 40; tries += 1) {
      gx = rc.x + 1 + Math.floor(random() * (rc.w - 2));
      gy = rc.y + 1 + Math.floor(random() * (rc.h - 2));
      if (grid[gy][gx] === TILE.FLOOR) break;
    }
    gear.push({ id: spot.id, x: gx, y: gy, taken: false });
  }

  // The quest target in region 9.
  const high = rects[8];
  const target = { x: high.cx + 4, y: high.cy, glyph: quest.targetGlyph, color: quest.targetColor, taken: false };
  if (quest.kind !== 'beast') {
    grid[target.y][target.x] = quest.targetGlyph;
  }

  // Foes: two or three per region, kinds that fit the height.
  const foes = [];
  for (let r = 1; r <= REGION_COUNT; r += 1) {
    const rc = rects[r - 1];
    const kinds = foesForRegion(r);
    // Two foes a region: enough to make every crossing a decision, few
    // enough that the climb stays winnable without grinding.
    const count = 2;
    for (let i = 0; i < count; i += 1) {
      let fx = 0;
      let fy = 0;
      for (let tries = 0; tries < 40; tries += 1) {
        fx = rc.x + 1 + Math.floor(random() * (rc.w - 2));
        fy = rc.y + 1 + Math.floor(random() * (rc.h - 2));
        // Never spawn a foe on top of the trailhead: the climb must start
        // with room to breathe, not a fight in the first three turns.
        // Never on a piece of gear either: gear is found, not fought over.
        const farFromStart = Math.abs(fx - startPos.x) + Math.abs(fy - startPos.y) >= 6;
        const onGear = gear.some((g) => g.x === fx && g.y === fy);
        if (grid[fy][fx] === TILE.FLOOR && farFromStart && !onGear) break;
      }
      foes.push(makeFoe(pick(random, kinds), fx, fy));
    }
  }
  // The White Beast dens in region 9 when the quest is a beast.
  if (quest.kind === 'beast') {
    foes.push(makeFoe('beast', target.x, target.y));
  }

  return { grid, rects, startPos, altar, clue, gear, foes, target, braziers, changed: false, changeNote: '' };
}

// The pass changes behind you. Called the first time the adventurer
// reaches region 6 or takes the quest target: an avalanche seals the
// road between regions 4 and 5, a new crack opens between 7 and 8,
// and fresh foes move into the low regions. The map shows it.
export function changePass(pass, random) {
  if (pass.changed) return false;
  pass.changed = true;
  const a = pass.rects[3];
  const b = pass.rects[4];
  const gx = Math.floor((a.cx + b.cx) / 2);
  const gy = Math.floor((a.cy + b.cy) / 2);
  // The avalanche: rubble across the whole width of the old road, both
  // rows of it, so the way back must go around. The 4-5 corridor is
  // 3 tiles wide (gx to gx+2); sealing only two of them would leave a
  // one-tile gap and the "sealed" road would still be walkable.
  for (const dx of [0, 1, 2]) {
    for (const dy of [0, 1]) {
      if (pass.grid[gy + dy] && pass.grid[gy + dy][gx + dx] !== TILE.WALL) {
        pass.grid[gy + dy][gx + dx] = TILE.RUBBLE;
      }
    }
  }
  // A new crack opens below the old road between regions 7 and 8: a
  // second, longer way round, cut fresh through the rock.
  for (let x = gx - 1; x <= gx + 1; x += 1) {
    if (pass.grid[25] && pass.grid[25][x] === TILE.WALL) pass.grid[25][x] = TILE.GATE;
  }
  // Fresh foes move into the low regions behind you.
  for (const r of [1, 2, 3]) {
    const rc = pass.rects[r - 1];
    const fx = rc.x + 2 + Math.floor(random() * (rc.w - 4));
    const fy = rc.y + 2 + Math.floor(random() * (rc.h - 4));
    if (pass.grid[fy][fx] === TILE.FLOOR) pass.foes.push(makeFoe(pick(random, foesForRegion(r)), fx, fy));
  }
  pass.changeNote = 'AVALANCHE! The road 4-5 is buried. A new crack opens 7-8. New foes behind you.';
  return true;
}

// Is this tile walkable ground (floor, gate, hazard, or feature)?
export function isWalkable(pass, x, y) {
  if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
  const t = pass.grid[y][x];
  return t !== TILE.WALL && t !== TILE.RUBBLE;
}

// Is this tile open floor for a foe to step on? Foes guard their own
// region's room: they never stand on a gate, a hazard or a corridor, so
// a foe can never blockade the one road between two regions.
export function isFoeFloor(pass, x, y) {
  if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
  const t = pass.grid[y][x];
  return t === TILE.FLOOR || t === TILE.START;
}
