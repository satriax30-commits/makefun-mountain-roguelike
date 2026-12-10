// Boot and the one loop: this is a turn game, so nothing moves until a
// key is pressed. Each press is one turn; the renderer paints what is
// there. The game moves between four screens: title, play, help, over.
//
// ?seed=N fixes the pass. ?shot=cover|encounter|changed|end (with
// &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_GEAR, ACTION_HELP, createInput } from './input.js';
import { createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let seedNow = seed;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.name}.`);
  }

  function newSeedGame() {
    seedNow += 1;
    world.reseed(seedNow);
    screen = SCREEN_PLAY;
    announce('A new climb begins.');
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) newSeedGame();
    } else {
      if (actions & ACTION_HELP) {
        screen = screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      } else if (actions & ACTION_GEAR) {
        screen = screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      } else if (screen === SCREEN_PLAY) {
        const choiceKey = input.takeChoice();
        if (world.state.choice) {
          if (choiceKey) {
            const events = world.resolveChoice(choiceKey);
            if (events & (EVENT_OVER | EVENT_WIN)) screen = SCREEN_OVER;
          }
        } else {
          if (input.takeEat()) {
            const events = world.step(0, 0, 'eat');
            if (events & (EVENT_OVER | EVENT_WIN)) screen = SCREEN_OVER;
          } else if (input.takeLight()) {
            const events = world.step(0, 0, 'light');
            if (events & (EVENT_OVER | EVENT_WIN)) screen = SCREEN_OVER;
          } else {
            const move = input.takeMove();
            if (move) {
              const events = world.step(move[0], move[1], null);
              if (events & (EVENT_OVER | EVENT_WIN)) screen = SCREEN_OVER;
              else if (world.state.choice) announce(world.state.log[world.state.log.length - 1]);
            }
          }
        }
      }
    }
    renderer.draw(world.state, screen);
  }

  announce('When the Mountain Calls. Press Space to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
