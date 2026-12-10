// Every tuning number, colour and glyph in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// The map is 64 columns by 28 rows of ASCII cells, drawn on the left;
// the right-hand strip is the quest panel, gear and log.
export const MAP = { cols: 64, rows: 28, cell: 15, x: 16, y: 56 };
export const PANEL = { x: 992, width: 272 };

export const PLAYER_HP = 28;
export const PLAYER_ATK = 4;

// Cold: every 24 turns the sun sets for 8 turns. At night the cold bites
// for 1 HP a turn unless the cloak is worn or lit ground is near — and it
// deepens by 1 every fourth night, up to 3 HP a turn. Only lit ground
// thaws it: a brazier takes a flame (torch or lantern) to light.
export const DAY_LENGTH = 24;
export const NIGHT_START = 16;
export const NIGHT_COLD = 1;
export const COLD_DEEPEN_NIGHTS = 4;
export const COLD_MAX = 3;

// A foe only hunts when the adventurer is this close (Manhattan steps).
export const FOE_SIGHT = 8;

export const PALETTE = {
  backdrop: '#10131a',
  panel: '#171c26',
  panelEdge: '#2c3547',
  text: '#e8e4d8',
  muted: '#9aa3b2',
  dim: '#5c6675',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#7dc98a',
  blue: '#6fb3e8',
  wall: '#8a7f6a',
  floor: '#3a3f4a',
  player: '#ffd94d',
  hazard: '#e88a3c',
  water: '#4fa8c9',
  title: '#f2c94c',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';

// Map glyphs. Every tile is one ASCII character, drawn in one colour.
export const TILE = {
  WALL: '#',
  FLOOR: '.',
  GATE: '+',
  RUBBLE: 'X',
  BRIDGE: '=',
  CREVASSE: 'V',
  TUNNEL: 'D',
  BLIZZARD: 'B',
  SCREE: 'S',
  BRAZIER_LIT: 'Y',
  BRAZIER_COLD: 'y',
  ALTAR: 'A',
  CLUE: '?',
  START: '<',
};

// Colours for each glyph, so the map reads at a glance.
export const TILE_COLOR = {
  '#': '#8a7f6a',
  '.': '#565d6b',
  '+': '#c9a86a',
  X: '#7a6a55',
  '=': '#c98a4a',
  V: '#4fa8c9',
  D: '#3d4454',
  B: '#bcd6e8',
  S: '#a89a7a',
  Y: '#ffb347',
  y: '#6b5a44',
  A: '#f2c94c',
  '?': '#7dc98a',
  '<': '#7dc98a',
};
