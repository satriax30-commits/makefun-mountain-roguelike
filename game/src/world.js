// The game's rules and state, with no drawing and no browser in it: the
// adventurer, the pass, the quest, the foes, the cold and the log. step()
// advances one turn and returns what happened, so the caller can react
// without the world knowing about screens.

import { MAP, PLAYER_HP, DAY_LENGTH, NIGHT_START, TILE } from './config.js';
import { createRandom } from './seed.js';
import { pickQuest, clueText } from './quest.js';
import { buildPass, changePass, regionOf, isWalkable, isFoeFloor } from './regions.js';
import { checkStep, isWarm, hasFlame, TORCH_USES, TORCH_MAX_HP } from './gear.js';
import { foeStep } from './foes.js';
import { playerAttack, coldDamage, coldLevel, eatHerbs, deathCause } from './combat.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WIN = 8;
export const EVENT_CHANGED = 16;

export function createWorld(seed) {
  let random = createRandom(seed);
  let quest = pickQuest(random);
  let pass = buildPass(random, quest);

  const state = {
    seed,
    quest,
    pass,
    player: { x: pass.startPos.x, y: pass.startPos.y, hp: PLAYER_HP, maxHp: PLAYER_HP },
    carried: new Set(),
    herbs: 0,
    torchUses: TORCH_USES,
    turns: 0,
    kills: 0,
    loot: 0,
    region: 1,
    maxRegion: 1,
    clueFound: false,
    hasTarget: false,
    beastSlain: false,
    phase: 'play',
    cause: '',
    choice: null,
    prev: null,
    log: [],
  };

  // Rebuild the pass from a seed (same seed, same pass) and reset the run.
  // The closure's random, quest and pass are reassigned too, so a restart
  // or a new seed really plays the new pass, not the old one.
  function init(nextSeed) {
    state.seed = nextSeed;
    random = createRandom(nextSeed);
    quest = pickQuest(random);
    pass = buildPass(random, quest);
    state.quest = quest;
    state.pass = pass;
    state.player.x = pass.startPos.x;
    state.player.y = pass.startPos.y;
    state.player.hp = PLAYER_HP;
    state.carried = new Set();
    state.herbs = 0;
    state.torchUses = TORCH_USES;
    state.turns = 0;
    state.kills = 0;
    state.loot = 0;
    state.region = 1;
    state.maxRegion = 1;
    state.clueFound = false;
    state.hasTarget = false;
    state.beastSlain = false;
    state.phase = 'play';
    state.cause = '';
    state.choice = null;
    state.prev = null;
    state.log = [];
  }

  function say(line) {
    state.log.push(line);
    if (state.log.length > 8) state.log.shift();
  }

  function isNight() {
    return (state.turns % DAY_LENGTH) >= NIGHT_START;
  }

  function nearLitBrazier() {
    const p = state.player;
    for (const b of pass.braziers) {
      if (b.lit && Math.abs(b.x - p.x) + Math.abs(b.y - p.y) <= 1) return true;
    }
    return false;
  }

  function foeAt(x, y) {
    for (const foe of pass.foes) if (foe.x === x && foe.y === y) return foe;
    return null;
  }

  function removeFoe(foe) {
    const i = pass.foes.indexOf(foe);
    if (i >= 0) pass.foes.splice(i, 1);
  }

  function die(kind, detail) {
    state.phase = 'dead';
    state.cause = deathCause(kind, detail);
    say(state.cause + '.');
    return EVENT_OVER;
  }

  function checkWin() {
    const p = state.player;
    if (pass.grid[p.y][p.x] !== TILE.ALTAR) return 0;
    const done =
      (quest.kind !== 'beast' && state.hasTarget) || (quest.kind === 'beast' && state.beastSlain);
    if (!done) {
      say('The altar waits. Finish the quest first, then return here.');
      return 0;
    }
    state.phase = 'won';
    say(quest.winLine);
    return EVENT_WIN;
  }

  function maybeChange() {
    if (state.region >= 6 || state.hasTarget || state.beastSlain) {
      if (changePass(pass, random)) {
        say(pass.changeNote);
        return EVENT_CHANGED;
      }
    }
    return 0;
  }

  function hurt(amount, kind, detail) {
    if (amount <= 0) return 0;
    state.player.hp -= amount;
    say(`-${amount} HP (${detail}).`);
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      return die(kind, detail);
    }
    return 0;
  }

  function foesTurn() {
    let events = 0;
    const p = state.player;
    const isFloor = (x, y) => isFoeFloor(pass, x, y) && !foeAt(x, y) && !(x === p.x && y === p.y);
    for (const foe of [...pass.foes]) {
      // A foe that just closed in does not hit the same turn: it spends
      // this turn moving, and strikes from next turn on. Only a foe that
      // was already beside you when its turn began gets a hit in.
      const wasAdjacent = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y) === 1;
      foeStep(foe, p.x, p.y, isFloor, random);
      const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
      if (wasAdjacent && dist === 1 && foe.distracted === 0 && foe.fled === 0 && state.phase === 'play') {
        say(`The ${foe.name} hits you for ${foe.atk}.`);
        events |= hurt(foe.atk, 'foe', foe.name);
        if (state.phase !== 'play') break;
      }
    }
    return events;
  }

  function endTurn() {
    state.turns += 1;
    state.region = regionOf(state.player.x, state.player.y);
    state.maxRegion = Math.max(state.maxRegion, state.region);
    let events = 0;
    events |= maybeChange();
    // Night cold bites at the end of every night turn, and it deepens:
    // 1 HP a turn at first, +1 every COLD_DEEPEN_NIGHTS nights, up to
    // COLD_MAX. The log names the real damage, never a hardcoded -1.
    if (state.phase === 'play' && isNight()) {
      const level = coldLevel(state.turns);
      const cold = coldDamage(true, isWarm(state.carried, nearLitBrazier()), level);
      if (cold > 0) {
        say(`Night cold bites: -${cold} HP.`);
        events |= hurt(cold, 'cold', 'night cold');
      }
    }
    if (state.phase === 'play') events |= foesTurn();
    return events;
  }

  function pickup() {
    let events = 0;
    const p = state.player;
    for (const item of pass.gear) {
      if (!item.taken && item.x === p.x && item.y === p.y) {
        item.taken = true;
        state.loot += 1;
        if (item.id === 'herbs') {
          state.herbs += 1;
          say('Picked up Dried Herbs (+1, press E to eat).');
        } else {
          state.carried.add(item.id);
          say(`Picked up ${item.id.toUpperCase()}.`);
        }
        events |= EVENT_PICKUP;
      }
    }
    // The clue stone: read it once, and the truth stays in the panel.
    if (!state.clueFound && p.x === pass.clue.x && p.y === pass.clue.y) {
      state.clueFound = true;
      say(clueText(quest));
    }
    // The quest target, lying in region 9.
    const t = pass.target;
    if (!t.taken && quest.kind !== 'beast' && p.x === t.x && p.y === t.y) {
      t.taken = true;
      state.hasTarget = true;
      pass.grid[t.y][t.x] = TILE.FLOOR;
      say(`You take ${quest.targetName}. Now get back to the ALTAR in region 1!`);
      events |= EVENT_PICKUP;
    }
    return events;
  }

  // Open the encounter choice: bumping a foe never auto-attacks. The
  // player picks fight, lure, torch or retreat — the choice is the game.
  function openChoice(foe) {
    state.choice = { foe, x: foe.x, y: foe.y };
    const article = /^[aeiou]/i.test(foe.name) ? 'An' : 'A';
    say(`${article} ${foe.name} blocks the narrow pass! Choose: [1] Fight [2] Lure (herb) [3] Torch [4] Retreat.`);
    return EVENT_NONE;
  }

  // Resolve the open choice with key '1'..'4'. Returns the turn's events.
  function resolveChoice(key) {
    const choice = state.choice;
    if (!choice) return EVENT_NONE;
    const foe = choice.foe;
    let events = 0;
    if (key === '1') {
      const hit = playerAttack(foe, state.carried);
      say(`You strike the ${foe.name} for ${hit.damage}.`);
      if (hit.killed) {
        removeFoe(foe);
        state.kills += 1;
        say(`The ${foe.name} falls.`);
        if (foe.kind === 'beast') {
          state.beastSlain = true;
          say('The White Beast is slain! Return to the ALTAR in region 1.');
        } else if (random() < 0.5) {
          state.herbs += 1;
          say('It drops Dried Herbs (+1).');
        }
      }
      state.choice = null;
      events |= endTurn();
    } else if (key === '2') {
      if (state.herbs <= 0) {
        say('You have no herbs to lure with. Choose again.');
        return EVENT_NONE;
      }
      state.herbs -= 1;
      foe.distracted = 3;
      say(`You toss herbs — the ${foe.name} sniffs them and wanders off.`);
      state.choice = null;
      events |= endTurn();
    } else if (key === '3') {
      if (!state.carried.has('torch')) {
        say('You carry no torch. Choose again.');
        return EVENT_NONE;
      }
      if (state.torchUses <= 0) {
        say('Your torch is spent — no flame left to thrust. Choose again.');
        return EVENT_NONE;
      }
      if (foe.hp > TORCH_MAX_HP) {
        say(`The ${foe.name} is too big (${foe.hp} HP) — a torch will not drive it off. Choose again.`);
        return EVENT_NONE;
      }
      state.torchUses -= 1;
      foe.fled = 6;
      foe.cowed = true;
      say(`You thrust the torch — the ${foe.name} is driven off for good! (${state.torchUses} use${state.torchUses === 1 ? '' : 's'} left.)`);
      state.choice = null;
      events |= endTurn();
    } else if (key === '4') {
      if (state.prev) {
        state.player.x = state.prev.x;
        state.player.y = state.prev.y;
      }
      say(`You slip back from the ${foe.name}. It lets you go — this time.`);
      state.choice = null;
      events |= endTurn();
    }
    return events;
  }

  // One turn: move one step, wait, eat herbs, or light a brazier.
  // dx/dy of (0,0) means wait in place.
  function step(dx, dy, action) {
    if (state.phase !== 'play') return EVENT_NONE;
    if (state.choice) return EVENT_NONE;
    let events = 0;
    const p = state.player;

    if (action === 'eat') {
      if (state.herbs <= 0) {
        say('No herbs to eat.');
        return EVENT_NONE;
      }
      state.herbs -= 1;
      const before = p.hp;
      p.hp = eatHerbs(p.hp, p.maxHp);
      say(`You eat herbs: +${p.hp - before} HP.`);
      return endTurn();
    }

    if (action === 'light') {
      let lit = false;
      for (const b of pass.braziers) {
        if (!b.lit && Math.abs(b.x - p.x) + Math.abs(b.y - p.y) <= 1) {
          // Any flame lights a brazier: the torch, or the lantern.
          if (!hasFlame(state.carried)) {
            say('You need a TORCH or a LANTERN to light a brazier.');
            return EVENT_NONE;
          }
          b.lit = true;
          pass.grid[b.y][b.x] = TILE.BRAZIER_LIT;
          say('The brazier catches — warm light pools around you.');
          lit = true;
        }
      }
      if (!lit) {
        say('No cold brazier beside you.');
        return EVENT_NONE;
      }
      return endTurn();
    }

    const nx = p.x + dx;
    const ny = p.y + dy;
    if (dx === 0 && dy === 0) {
      say('You wait, listening to the mountain.');
      return endTurn();
    }
    if (!isWalkable(pass, nx, ny)) {
      say(nx < 0 || ny < 0 || nx >= MAP.cols || ny >= MAP.rows ? 'The pass ends there.' : 'Solid rock. No way through.');
      return EVENT_NONE;
    }
    const foe = foeAt(nx, ny);
    if (foe) return openChoice(foe);

    const tile = pass.grid[ny][nx];
    const gate = checkStep(tile, state.carried);
    if (!gate.ok) {
      say(gate.line);
      return EVENT_NONE;
    }
    state.prev = { x: p.x, y: p.y };
    p.x = nx;
    p.y = ny;
    if (gate.damage > 0) {
      say(gate.line);
      // The log names the hazard that hurt, never an undefined field:
      // checkStep returns no name, so the kind is the detail.
      const hazardKind = tile === TILE.CREVASSE ? 'crevasse' : tile === TILE.BLIZZARD ? 'blizzard' : 'scree';
      events |= hurt(gate.damage, hazardKind, hazardKind);
      if (state.phase !== 'play') return events;
    }
    events |= pickup();
    if (state.phase !== 'play') return events;
    events |= checkWin();
    if (state.phase !== 'play') return events;
    events |= endTurn();
    return events;
  }

  function reset() {
    init(seed);
    say(`Seed ${seed}. ${questLine()}`);
  }

  function reseed(nextSeed) {
    init(nextSeed);
    say(`Seed ${nextSeed}. ${questLine()}`);
  }

  function questLine() {
    return `QUEST: ${state.quest.name} — ${state.quest.brief}`;
  }

  say(`Seed ${seed}. ${questLine()}`);
  say('Reach region 9. Read the clue stone (?) in region 3.');

  return { state, step, resolveChoice, reset, reseed, isNight, nearLitBrazier };
}
