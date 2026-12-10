// The screenshot scenes behind ?shot=cover|encounter|changed|end. Each one
// plays the real rules forward from a fresh world, steered by a small
// pathfinder that walks the real grid, picks up real gear and fights real
// foes — so every frame is what a short game really looks like, and the
// same seed always gives the same frame.

import { TILE } from './config.js';
import { checkStep, hasFlame, TORCH_MAX_HP } from './gear.js';
import { isWalkable, regionOf } from './regions.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// The driver's tactics: fight when the foe is weak or the fight is cheap;
// lure a strong foe with herbs, or drive it off with the torch, instead
// of trading blows at low health; retreat only as a last resort.
function driverChoice(world) {
  const s = world.state;
  const foe = s.choice.foe;
  const atk = s.carried.has('axe') ? 6 : 4;
  const rounds = Math.ceil(foe.hp / atk);
  const incoming = rounds * foe.atk;
  if (foe.hp <= 8 || s.player.hp > incoming + 6) return '1';
  // A foe already driven off by fire will not hunt again: torching it a
  // second time buys nothing, so lure it or finish it instead.
  if (foe.cowed) return s.herbs > 0 ? '2' : '1';
  if (s.herbs > 0) return '2';
  // The torch is a counted resource that only works on small foes: save
  // it for one, and only while a use is left.
  if (s.carried.has('torch') && s.torchUses > 0 && foe.hp <= TORCH_MAX_HP) return '3';
  if (s.player.hp < 12) return '4';
  return '1';
}

// Breadth-first path from the player to (tx, ty) over tiles the player
// can actually enter with the gear carried. Foes are walls, except the
// target tile itself when it holds the foe we mean to bump.
function findPath(state, tx, ty, allowFoeTarget) {
  const pass = state.pass;
  const p = state.player;
  const cols = pass.grid[0].length;
  const rows = pass.grid.length;
  const foeAt = (x, y) => pass.foes.some((f) => f.x === x && f.y === y);
  const key = (x, y) => `${x},${y}`;
  const prev = new Map();
  const queue = [[p.x, p.y]];
  prev.set(key(p.x, p.y), null);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (x === tx && y === ty) {
      const path = [];
      let cur = key(x, y);
      while (cur !== null) {
        const [cx, cy] = cur.split(',').map(Number);
        path.unshift([cx, cy]);
        cur = prev.get(cur);
      }
      return path.slice(1);
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (prev.has(key(nx, ny))) continue;
      if (!isWalkable(pass, nx, ny)) continue;
      if (!checkStep(pass.grid[ny][nx], state.carried).ok) continue;
      if (foeAt(nx, ny) && !(allowFoeTarget && nx === tx && ny === ty)) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

// Walk one step along a fresh path to (tx, ty). Fights the foe it bumps.
// `noEat` is for the doomed climb: that driver never eats and never
// lights a brazier, so the mountain is allowed to win.
function stepToward(world, tx, ty, allowFoeTarget, noEat) {
  const state = world.state;
  if (state.phase !== 'play') return false;
  if (state.choice) {
    const pick = driverChoice(world);
    world.resolveChoice(pick);
    return state.phase === 'play';
  }
  // A cold brazier beside you and a flame in hand: light it. Warm ground
  // is what keeps the night from killing you.
  if (!noEat && hasFlame(state.carried)) {
    const near = state.pass.braziers.some(
      (b) => !b.lit && Math.abs(b.x - state.player.x) + Math.abs(b.y - state.player.y) <= 1,
    );
    if (near) {
      world.step(0, 0, 'light');
      return state.phase === 'play';
    }
  }
  // A foe beside you is a fight, not a detour: bump it and strike. This
  // comes before eating: eating beside a foe is suicide, it hits you
  // while the herbs are still in your mouth.
  for (const [dx, dy] of DIRS) {
    const foe = state.pass.foes.find((f) => f.x === state.player.x + dx && f.y === state.player.y + dy);
    if (foe) {
      world.step(dx, dy, null);
      if (state.choice) {
        const pick = driverChoice(world);
        world.resolveChoice(pick);
      }
      return state.phase === 'play';
    }
  }
  // Eat only when no foe stands beside you — and never on a doomed climb.
  if (!noEat && state.player.hp <= 12 && state.herbs > 0) {
    world.step(0, 0, 'eat');
    return state.phase === 'play';
  }
  const path = findPath(state, tx, ty, allowFoeTarget);
  if (path && path.length > 0) {
    const [nx, ny] = path[0];
    world.step(nx - state.player.x, ny - state.player.y, null);
    return state.phase === 'play';
  }
  // No path: some foe plugs the only road. Walk up to the nearest foe
  // and fight it out of the way instead of wandering.
  const p = state.player;
  const nearest = state.pass.foes
    .map((f) => ({ f, d: Math.abs(f.x - p.x) + Math.abs(f.y - p.y) }))
    .sort((a, b) => a.d - b.d)[0];
  if (nearest) {
    const foePath = findPath(state, nearest.f.x, nearest.f.y, true);
    if (foePath && foePath.length > 0) {
      const [nx, ny] = foePath[0];
      world.step(nx - p.x, ny - p.y, null);
      if (state.choice) {
        const pick = driverChoice(world);
        world.resolveChoice(pick);
      }
      return state.phase === 'play';
    }
  }
  // Last resort: step toward the target and bump whatever stands there.
  let best = null;
  let bestDist = Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!isWalkable(state.pass, nx, ny)) continue;
    const d = Math.abs(nx - tx) + Math.abs(ny - ty);
    if (d < bestDist) {
      bestDist = d;
      best = [dx, dy];
    }
  }
  if (best) world.step(best[0], best[1], null);
  return state.phase === 'play';
}

// Walk to (tx, ty), up to `limit` turns. Returns true on arrival.
function driveTo(world, tx, ty, limit, allowFoeTarget, noEat) {
  // A hunting foe that cannot enter a corridor will shadow the driver's
  // column: it plugs one side of the corridor mouth, the path flips to
  // the other side, the foe mirrors it, and the driver paces between
  // two or three tiles forever. Count visits per tile; on the third
  // visit to one tile, stop rerouting and hunt the plug down instead:
  // chase the nearest foe the driver can beat, fight it (never lure —
  // a lured foe wanders back and the plug reforms), and keep at it
  // until it is gone. Two wolves can hold one mouth, so the chase is
  // sticky: it stays on the same foe until it dies.
  const seen = new Map();
  let chase = null;
  let chaseSteps = 0;
  for (let i = 0; i < limit; i += 1) {
    const state = world.state;
    if (state.phase !== 'play') return false;
    if (state.player.x === tx && state.player.y === ty) return true;
    if (chase) {
      const foe = state.pass.foes.find((f) => f === chase);
      if (!foe || chaseSteps >= 15) {
        chase = null;
      } else {
        const foePath = findPath(state, foe.x, foe.y, true);
        if (foePath && foePath.length > 0) {
          const [nx, ny] = foePath[0];
          world.step(nx - state.player.x, ny - state.player.y, null);
          if (state.choice) world.resolveChoice('1');
          if (state.phase !== 'play') return false;
          chaseSteps += 1;
          continue;
        }
        chase = null;
      }
    }
    const key = `${state.player.x},${state.player.y}`;
    const count = (seen.get(key) || 0) + 1;
    seen.set(key, count);
    if (count >= 3) {
      seen.clear();
      const p = state.player;
      const atk = state.carried.has('axe') ? 6 : 4;
      // Only a foe standing on the plug counts: the corridor-mouth foe
      // hunts right beside the player (2–3 tiles off). A farther foe is
      // not the plug — chasing it would drag the driver off its route,
      // even into a higher region, and trigger the pass change early.
      const fightable = state.pass.foes
        .map((f) => ({ f, d: Math.abs(f.x - p.x) + Math.abs(f.y - p.y) }))
        .sort((a, b) => a.d - b.d)
        .filter(({ f, d }) => {
          if (d > 5) return false;
          const rounds = Math.ceil(f.hp / atk);
          return f.hp <= 8 || state.player.hp > rounds * f.atk + 6;
        })[0];
      if (fightable) {
        chase = fightable.f;
        chaseSteps = 0;
        continue;
      }
    }
    if (!stepToward(world, tx, ty, allowFoeTarget, noEat)) return false;
  }
  const state = world.state;
  return state.player.x === tx && state.player.y === ty;
}

// Pick up the gear in road order: rope, torch, lantern, cloak, axe,
// herbs, crampons — each before the hazard it opens, herbs whenever near.
function collectGear(world) {
  const order = { rope: 0, torch: 1, lantern: 2, cloak: 3, axe: 4, herbs: 5, crampons: 6 };
  const items = [...world.state.pass.gear].sort((a, b) => order[a.id] - order[b.id]);
  for (const item of items) {
    if (item.taken) continue;
    // A foe may have wandered onto the gear: allow bumping it off.
    driveTo(world, item.x, item.y, 400, true);
    if (world.state.phase !== 'play') return;
  }
}

// The cover: a real climb in progress — gear in hand, clue read, the
// adventurer standing in region 3 with the map, quest and gear on show.
// Only the gear the road to region 3 needs: no detour to region 5.
function stageCover(world) {
  collectSome(world, ['rope', 'torch', 'lantern', 'cloak', 'axe']);
  if (world.state.phase !== 'play') return { screen: SCREEN_OVER };
  const clue = world.state.pass.clue;
  driveTo(world, clue.x, clue.y, 300, false);
  return { screen: world.state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER };
}

// Pick up just the named gear, in order, for a light staging.
function collectSome(world, ids, noEat) {
  for (const id of ids) {
    const item = world.state.pass.gear.find((g) => g.id === id && !g.taken);
    if (!item) continue;
    driveTo(world, item.x, item.y, 250, true, noEat);
    if (world.state.phase !== 'play') return;
  }
}

// The encounter: an early standoff, not a late gauntlet. Rope and torch
// in hand, walk up to the nearest wolf or bat and bump it, so the choice
// panel opens over a real ordinary encounter.
function stageEncounter(world) {
  collectSome(world, ['rope', 'torch']);
  const state = world.state;
  if (state.phase !== 'play') return { screen: SCREEN_OVER };
  // Only a low-region foe: bats and wolves, not a troll from the heights.
  // Walk up to it and bump it ONCE — the choice it opens is the shot,
  // so it is never resolved here. A fleeing foe must never drag the
  // hunt across the map.
  for (let tries = 0; tries < 300 && state.phase === 'play' && !state.choice; tries += 1) {
    const foe = state.pass.foes
      .filter((f) => regionOf(f.x, f.y) <= 3)
      .map((f) => ({ f, d: Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!foe) break;
    const f = foe.f;
    const dist = Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y);
    if (dist === 1) {
      world.step(f.x - state.player.x, f.y - state.player.y, null);
      break;
    }
    // One step along the path to the foe. If that step opens a choice
    // (another foe in the way), stop: the panel is the shot either way.
    const path = findPath(state, f.x, f.y, true);
    if (path && path.length > 0) {
      const [nx, ny] = path[0];
      world.step(nx - state.player.x, ny - state.player.y, null);
      if (state.choice) break;
    } else {
      // No path: clear the plug with one fight round, then re-aim.
      stepToward(world, f.x, f.y, true);
      if (state.choice) break;
    }
  }
  return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER };
}

// The changed pass: climb to region 6 (the avalanche fires), take the
// road back, and stop beside the buried road 4-5 so the rubble, the new
// crack and the fresh foes are all on screen. The road to region 6 needs
// rope, torch, lantern and axe — and survival on the way needs the cloak
// (no cloak, the night cold kills the climb) and the region-2 herbs. The
// crampons and the far herbs are skipped: they live in regions 5 and 7,
// and the detour to fetch them is what pushed the old shot past 2000
// turns, clashing with the full run's turn count.
function stageChanged(world) {
  collectSome(world, ['rope', 'torch', 'lantern', 'cloak', 'axe', 'herbs']);
  const state = world.state;
  if (state.phase !== 'play') return { screen: SCREEN_OVER };
  const high = state.pass.rects[5];
  driveTo(world, high.cx, high.cy, 600, false);
  if (state.phase !== 'play') return { screen: SCREEN_OVER };
  // Walk back toward the buried road between regions 4 and 5. The road
  // is sealed, so the way back is the long way round — the shot ends
  // beside the rubble, with the new crack in sight.
  const a = state.pass.rects[3];
  driveTo(world, a.cx + 2, a.cy, 1000, false);
  return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER };
}

// The end: a doomed climb, so the end panel shows a death with its
// cause, region, turns and loot — the outcome the rules name for a run.
// The driver takes the road gear, fights every foe head-on, and never
// eats or lights a brazier, so the foes and the deepening night cold do
// the killing. No win is shown in the four frames: the rules name death,
// not a win, as the outcome a run must show, and the quest itself —
// its name, brief, true clue and target region — is on every panel.
function stageDeath(world) {
  collectSome(world, ['rope', 'torch', 'lantern', 'axe'], true);
  const state = world.state;
  if (state.phase !== 'play') return { screen: SCREEN_OVER };
  // Climb toward region 8, always fighting, never healing. If the climb
  // stalls (no path without gear it skipped), stand and wait where it
  // is: the cold and the hunting foes finish the run either way.
  for (let i = 0; i < 1500 && state.phase === 'play'; i += 1) {
    if (state.choice) {
      world.resolveChoice('1');
      continue;
    }
    const high = state.pass.rects[7];
    if (!stepToward(world, high.cx, high.cy, false, true)) {
      world.step(0, 0, null);
    }
  }
  // If the mountain has not won yet, wait it out: the night cold alone
  // kills, because this driver carries no cloak and lights no brazier.
  for (let i = 0; i < 600 && state.phase === 'play'; i += 1) {
    if (state.choice) {
      world.resolveChoice('1');
      continue;
    }
    world.step(0, 0, null);
  }
  return { screen: SCREEN_OVER };
}

// Set `world` to the named scene and return the screen to draw over it.
export function stageShot(name, world) {
  if (name === 'encounter') return stageEncounter(world);
  if (name === 'changed') return stageChanged(world);
  if (name === 'end') return stageDeath(world);
  return stageCover(world);
}

// The title scene never plays: it is the fresh world on the title screen.
export function stageTitle() {
  return { screen: SCREEN_TITLE };
}
