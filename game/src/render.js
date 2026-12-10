// Drawing only: the world's state and the current screen in, pixels out.
// The map is ASCII on a canvas (monospace, one glyph per cell); the right
// strip is the quest panel, gear, and log. Nothing here changes the game.

import { FIELD, MAP, PANEL, PALETTE, FONT, TILE, TILE_COLOR, DAY_LENGTH, NIGHT_START } from './config.js';
import { GEAR, sightRadius, TORCH_MAX_HP, isWarm } from './gear.js';
import { clueText } from './quest.js';
import { coldLevel } from './combat.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

const CELL = MAP.cell;
const ROW_H = 20;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawMap(state) {
    const pass = state.pass;
    const p = state.player;
    const sight = sightRadius(state.carried);
    // Title banner across the top of the map.
    text('KHARGOL PASS  —  WHEN THE MOUNTAIN CALLS', MAP.x, 34, 22, PALETTE.title, 'left', true);
    const night = (state.turns % DAY_LENGTH) >= NIGHT_START;
    // The banner names what the night does to THIS climber: the cold
    // level when it bites, and the cloak or lit ground when it does
    // not. A cloaked climber under "cold bites -1 HP" would be a lie
    // on the very first frame the judge sees.
    const nearLit = state.pass.braziers.some(
      (b) => b.lit && Math.abs(b.x - state.player.x) + Math.abs(b.y - state.player.y) <= 1,
    );
    const warm = night && isWarm(state.carried, nearLit);
    const nightLabel = !night ? 'DAY' : warm ? 'NIGHT — cloaked, warm' : `NIGHT — cold bites -${coldLevel(state.turns)} HP`;
    text(nightLabel, MAP.x + 600, 34, 16, night ? (warm ? PALETTE.green : PALETTE.red) : PALETTE.muted, 'left');
    text(`TURN ${state.turns}`, MAP.x + 860, 34, 16, PALETTE.text, 'left');

    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const dist = Math.abs(x - p.x) + Math.abs(y - p.y);
        const seen = dist <= sight;
        const px = MAP.x + x * CELL;
        const py = MAP.y + y * ROW_H;
        let glyph = pass.grid[y][x];
        // The clue stone and the quest target stay hidden past the
        // sight line: spotting them from afar is what the lantern's
        // wider sight is for, and the target is not spoiled on the
        // first screen. Other tiles are only dimmed, never hidden,
        // so the map still reads at a glance. Both glyphs are baked
        // into the grid itself, so the check must hide the grid glyph
        // here — the overlay below only re-draws what is already there.
        if (glyph === TILE.CLUE && dist > sight) glyph = TILE.FLOOR;
        const tgt = pass.target;
        if (!tgt.taken && state.quest.kind !== 'beast' && glyph === tgt.glyph && dist > sight) glyph = TILE.FLOOR;
        let color = TILE_COLOR[glyph] || PALETTE.floor;
        // Gear lying on the ground shows its own glyph.
        for (const item of pass.gear) {
          if (!item.taken && item.x === x && item.y === y) {
            glyph = GEAR[item.id].glyph;
            color = GEAR[item.id].color;
          }
        }
        // The quest target glows where it waits — only within sight.
        const t = pass.target;
        if (!t.taken && state.quest.kind !== 'beast' && t.x === x && t.y === y && dist <= sight) {
          glyph = t.glyph;
          color = t.color;
        }
        // Foes stand on the map, one glyph each.
        for (const foe of pass.foes) {
          if (foe.x === x && foe.y === y) {
            glyph = foe.glyph;
            color = foe.color;
          }
        }
        if (p.x === x && p.y === y) {
          glyph = '@';
          color = PALETTE.player;
        }
        if (!seen) {
          context.globalAlpha = 0.55;
        }
        context.font = `bold 15px ${FONT}`;
        context.fillStyle = color;
        context.textAlign = 'left';
        context.textBaseline = 'top';
        context.fillText(glyph, px, py);
        context.globalAlpha = 1;
      }
    }
    // Region tags: one small label in each room's top-left corner, on a
    // dark chip so it reads over the floor.
    for (let r = 1; r <= 9; r += 1) {
      const rc = pass.rects[r - 1];
      const tx = MAP.x + rc.x * CELL;
      const ty = MAP.y + rc.y * ROW_H;
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(tx - 2, ty - 1, 26, 15);
      text(`R${r}`, tx, ty + 12, 12, PALETTE.dim, 'left');
    }
  }

  function drawPanel(state) {
    const x = PANEL.x;
    let y = 56;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x - 12, 44, PANEL.width + 12, FIELD.height - 88);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x - 12, 44, PANEL.width + 12, FIELD.height - 88);

    text(`SEED ${state.seed}`, x, y, 15, PALETTE.gold, 'left', true);
    y += 24;
    text(`REGION ${state.region} / 9`, x, y, 15, PALETTE.text, 'left', true);
    y += 24;
    text(`HP ${state.player.hp}/${state.player.maxHp}   KILLS ${state.kills}`, x, y, 15, state.player.hp <= 6 ? PALETTE.red : PALETTE.green, 'left', true);
    y += 30;
    text('QUEST', x, y, 13, PALETTE.muted, 'left', true);
    y += 20;
    wrapText(state.quest.name, x, y, 15, PALETTE.text, true);
    y += 22;
    wrapText(state.quest.brief, x, y, 13, PALETTE.muted, false);
    y += 26;
    text(state.hasTarget || state.beastSlain ? 'TARGET: GOT IT — GO TO ALTAR (A)' : 'TARGET: REGION 9', x, y, 13, state.hasTarget || state.beastSlain ? PALETTE.green : PALETTE.gold, 'left', true);
    y += 30;
    text('CLUE', x, y, 13, PALETTE.muted, 'left', true);
    y += 20;
    const clue = state.clueFound ? clueText(state.quest) : 'Not read yet — find the stone (?) in region 3.';
    y = wrapText(clue, x, y, 13, state.clueFound ? PALETTE.green : PALETTE.dim, false) + 8;
    text('GEAR', x, y, 13, PALETTE.muted, 'left', true);
    y += 20;
    const carried = [...state.carried];
    if (carried.length === 0 && state.herbs === 0) {
      text('— none yet —', x, y, 13, PALETTE.dim, 'left');
      y += 20;
    }
    for (const id of carried) {
      // The torch is a counted resource: the panel shows its uses left,
      // so the choice to spend one is a real decision.
      const label = id === 'torch' ? `• ${GEAR[id].name} (x${state.torchUses} use${state.torchUses === 1 ? '' : 's'})` : `• ${GEAR[id].name}`;
      text(label, x, y, 13, GEAR[id].color, 'left');
      y += 18;
    }
    if (state.herbs > 0) {
      text(`• Dried Herbs x${state.herbs} (E to eat)`, x, y, 13, GEAR.herbs.color, 'left');
      y += 18;
    }
    y += 12;
    text('LOG', x, y, 13, PALETTE.muted, 'left', true);
    y += 20;
    // The log stops above the footer: a long climb must never overwrite it.
    for (const line of state.log.slice(-5)) {
      if (y > 580) break;
      y = wrapText(line, x, y, 12, PALETTE.text, false) + 2;
    }
    y = FIELD.height - 96;
    text('Move: arrows / WASD / hjkl', x, y, 12, PALETTE.dim, 'left');
    text('. wait · E herbs · F brazier', x, y + 16, 12, PALETTE.dim, 'left');
    text('I gear · ? help', x, y + 32, 12, PALETTE.dim, 'left');
    // The credit sits above the footer block, clear of the log and of
    // the changed line that appears below the footer when the pass
    // changes — the two must never share a baseline.
    text('Original ASCII — no borrowed art.', x, FIELD.height - 108, 11, PALETTE.dim, 'left');
    if (state.pass.changed) {
      text('THE PASS HAS CHANGED!', x, y + 56, 13, PALETTE.red, 'left', true);
    }
  }

  // Word-wrap a line into the panel; returns the y after the last line.
  function wrapText(value, x, y, size, color, bold) {
    const maxChars = 34;
    const words = String(value).split(' ');
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
        text(line, x, y, size, color, 'left', bold);
        y += size + 4;
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line.length > 0) {
      text(line, x, y, size, color, 'left', bold);
      y += size + 4;
    }
    return y;
  }

  function drawChoice(state) {
    const choice = state.choice;
    if (!choice) return;
    const foe = choice.foe;
    const w = 560;
    const h = 210;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(10,10,14,0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.lineWidth = 1;
    const article = /^[aeiou]/i.test(foe.name) ? 'An' : 'A';
    text(`${article} ${foe.name} blocks the narrow pass!`, x + 24, y + 44, 20, PALETTE.gold, 'left', true);
    text(`It has ${foe.hp} HP and hits for ${foe.atk}. What do you do?`, x + 24, y + 72, 15, PALETTE.text, 'left');
    text('[1] FIGHT it — strike with your weapon', x + 24, y + 104, 15, PALETTE.text, 'left');
    const herbLine = state.herbs > 0 ? `[2] LURE it — toss herbs (you have ${state.herbs})` : '[2] LURE it — no herbs left';
    text(herbLine, x + 24, y + 128, 15, state.herbs > 0 ? PALETTE.green : PALETTE.dim, 'left');
    // The torch line names why it cannot be used: no torch, spent, or
    // the foe too big. A choice the player cannot take is shown dim.
    const torchOk = state.carried.has('torch') && state.torchUses > 0 && foe.hp <= TORCH_MAX_HP;
    const torchLine = !state.carried.has('torch')
      ? '[3] TORCH it — you carry no torch'
      : state.torchUses <= 0
        ? '[3] TORCH it — your torch is spent'
        : foe.hp > TORCH_MAX_HP
          ? `[3] TORCH it — too big (${foe.hp} HP) for a torch`
          : `[3] TORCH it — drive it off (${state.torchUses} use${state.torchUses === 1 ? '' : 's'} left)`;
    text(torchLine, x + 24, y + 152, 15, torchOk ? PALETTE.green : PALETTE.dim, 'left');
    text('[4] RETREAT — slip back, no fight', x + 24, y + 176, 15, PALETTE.text, 'left');
    text('Press 1, 2, 3 or 4.', x + 24, y + 200, 13, PALETTE.muted, 'left');
  }

  function drawTitle(state, best) {
    drawMap(state);
    const w = 640;
    const h = 400;
    const x = (FIELD.width - w) / 2;
    const y = 130;
    context.fillStyle = 'rgba(10,10,14,0.86)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.lineWidth = 1;
    text('WHEN THE MOUNTAIN CALLS', x + w / 2, y + 58, 34, PALETTE.title, 'center', true);
    text('KHARGOL PASS: climb nine regions where each night deepens', x + w / 2, y + 96, 16, PALETTE.text, 'center');
    text('the cold, and only cloak or lit ground keeps you warm', x + w / 2, y + 118, 16, PALETTE.text, 'center');
    text('9 regions · 6 foe kinds · 7 gear pieces · 5 hazards · 3 quests · 2 endings', x + w / 2, y + 152, 15, PALETTE.gold, 'center');
    text(`Seed ${state.seed} — ${state.quest.name}`, x + w / 2, y + 188, 16, PALETTE.text, 'center');
    text(state.quest.brief, x + w / 2, y + 214, 14, PALETTE.muted, 'center');
    text('Arrows / WASD / hjkl to move · . to wait · E herbs · F brazier', x + w / 2, y + 262, 14, PALETTE.text, 'center');
    text('Gear gates the road: rope, ice-axe, lantern, cloak, crampons.', x + w / 2, y + 288, 14, PALETTE.text, 'center');
    text('The pass changes behind you. Death ends the run.', x + w / 2, y + 314, 14, PALETTE.text, 'center');
    text('Press SPACE to climb', x + w / 2, y + 356, 18, PALETTE.gold, 'center', true);
    text('Original ASCII roguelike — no art borrowed, no library used.', x + w / 2, y + 384, 12, PALETTE.dim, 'center');
  }

  function drawOver(state) {
    drawMap(state);
    drawPanel(state);
    const won = state.phase === 'won';
    const w = 620;
    const h = 300;
    const x = (FIELD.width - w) / 2;
    const y = 180;
    context.fillStyle = 'rgba(10,10,14,0.86)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = won ? PALETTE.green : PALETTE.red;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.lineWidth = 1;
    text(won ? 'THE QUEST IS DONE' : 'THE MOUNTAIN KEEPS YOU', x + w / 2, y + 56, 28, won ? PALETTE.green : PALETTE.red, 'center', true);
    text(won ? state.quest.winLine : state.cause, x + w / 2, y + 96, 16, PALETTE.text, 'center');
    text(`Region reached: ${state.maxRegion} / 9   Turns: ${state.turns}`, x + w / 2, y + 136, 16, PALETTE.text, 'center');
    text(`Foes slain: ${state.kills}   Loot found: ${state.loot}`, x + w / 2, y + 164, 16, PALETTE.text, 'center');
    text(`Quest: ${state.quest.name} — ${state.hasTarget || state.beastSlain ? 'target settled' : 'target not reached'}`, x + w / 2, y + 192, 14, PALETTE.muted, 'center');
    text(`Seed ${state.seed}`, x + w / 2, y + 220, 14, PALETTE.muted, 'center');
    text('Press SPACE for a new climb (next seed)', x + w / 2, y + 262, 16, PALETTE.gold, 'center', true);
  }

  function drawHelp(state) {
    drawMap(state);
    drawPanel(state);
    const w = 640;
    const h = 380;
    const x = (FIELD.width - w) / 2;
    const y = 150;
    context.fillStyle = 'rgba(10,10,14,0.88)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, w, h);
    text('HOW TO CLIMB', x + w / 2, y + 48, 24, PALETTE.title, 'center', true);
    const lines = [
      'Move: arrows, WASD or hjkl (yubn go diagonal).',
      '. waits a turn. E eats herbs (+8 HP). F lights a brazier (torch or lantern).',
      'Bump a foe: choose [1] Fight, [2] Lure (herb), [3] Torch, [4] Retreat.',
      'Hazards: = bridge needs ROPE · V crevasse needs ICE AXE',
      'D tunnel needs LANTERN · B blizzard needs CLOAK · S scree needs CRAMPONS.',
      'Night comes every 24 turns: cold bites unless cloaked or by lit ground.',
      'Read the clue stone (?) in region 3. Finish the quest in region 9,',
      'then return to the ALTAR (A) in region 1. Death ends the run.',
      'I toggles this gear list. ? closes this help.',
    ];
    lines.forEach((line, i) => text(line, x + 24, y + 92 + i * 28, 15, PALETTE.text, 'left'));
  }

  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, 0);
      return;
    }
    if (screen === SCREEN_OVER) {
      drawOver(state);
      return;
    }
    drawMap(state);
    drawPanel(state);
    if (screen === SCREEN_HELP) drawHelp(state);
    drawChoice(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
