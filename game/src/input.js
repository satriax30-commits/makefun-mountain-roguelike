// Keyboard input only. Held keys are not used — this is a turn game, so
// every press is one turn. One-shot presses are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_HELP = 2;
export const ACTION_GEAR = 4;

// code -> [dx, dy]: arrows, WASD and vi keys, diagonals included.
const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyK: [0, -1],
  KeyJ: [0, 1],
  KeyH: [-1, 0],
  KeyL: [1, 0],
  KeyY: [-1, -1],
  KeyU: [1, -1],
  KeyB: [-1, 1],
  KeyN: [1, 1],
};

const CONFIRM = new Set(['Space', 'Enter']);
const WAIT = new Set(['Period', 'NumpadDecimal']);
const EAT = new Set(['KeyE']);
const LIGHT = new Set(['KeyF']);
const HELP = new Set(['Slash']);
const GEAR = new Set(['KeyI']);
const CHOICE = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4']);

export function createInput() {
  let move = null;
  let actions = 0;
  let choiceKey = null;
  let eat = false;
  let light = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      move = MOVES[event.code];
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (WAIT.has(event.code)) {
      move = [0, 0];
    } else if (EAT.has(event.code)) {
      eat = true;
    } else if (LIGHT.has(event.code)) {
      light = true;
    } else if (HELP.has(event.code) || (event.code === 'Slash' && event.shiftKey)) {
      actions |= ACTION_HELP;
    } else if (GEAR.has(event.code)) {
      actions |= ACTION_GEAR;
    } else if (CHOICE.has(event.code)) {
      choiceKey = event.code.replace('Digit', '').replace('Numpad', '');
    } else {
      return;
    }
    event.preventDefault();
  });

  return {
    // The next queued move, or null. One move is one turn.
    takeMove() {
      const taken = move;
      move = null;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeChoice() {
      const taken = choiceKey;
      choiceKey = null;
      return taken;
    },
    takeEat() {
      const taken = eat;
      eat = false;
      return taken;
    },
    takeLight() {
      const taken = light;
      light = false;
      return taken;
    },
  };
}
