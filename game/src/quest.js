// The seed's one quest. Exactly one of three is ever set, and the clue
// stone in region 3 always tells the truth about it: which thing, where
// it waits, and what gear the road there demands.

export const QUEST_RELIC = 'relic';
export const QUEST_CURSE = 'curse';
export const QUEST_BEAST = 'beast';

const QUESTS = [
  {
    kind: QUEST_RELIC,
    name: 'Recover the Sun Relic',
    short: 'RELIC',
    targetName: 'the Sun Relic',
    targetGlyph: '*',
    targetColor: '#f2c94c',
    // Where the target waits, and the gear the road there demands.
    targetRegion: 9,
    needGear: 'rope',
    brief: 'A golden relic sleeps in the highest shrine. Bring it home.',
    winLine: 'The Sun Relic is home. The pass is safe again.',
  },
  {
    kind: QUEST_CURSE,
    name: 'Break the Stone Curse',
    short: 'CURSE',
    targetName: 'the Cursed Idol',
    targetGlyph: '%',
    targetColor: '#c98ad6',
    targetRegion: 9,
    needGear: 'lantern',
    brief: 'A cursed idol whispers in the dark. Carry it to the altar.',
    winLine: 'The idol shatters on the altar. The curse lifts.',
  },
  {
    kind: QUEST_BEAST,
    name: 'Drive Out the White Beast',
    short: 'BEAST',
    targetName: 'the White Beast',
    targetGlyph: 'M',
    targetColor: '#e8e4d8',
    targetRegion: 9,
    needGear: 'axe',
    brief: 'A white beast dens in the last region. Slay it, then return.',
    winLine: 'The White Beast is slain. The pass belongs to travellers.',
  },
];

// Pick the seed's quest: the same seed always picks the same quest.
export function pickQuest(random) {
  const quest = QUESTS[Math.floor(random() * QUESTS.length)];
  return { ...quest };
}

// The true clue, carved on the stone in region 3. It names the real
// target, its real region, and the real gear the road demands — no decoys.
export function clueText(quest) {
  const gearWord = { rope: 'a rope', lantern: 'a lantern', axe: 'an ice-axe' }[quest.needGear];
  return (
    `CLUE: ${quest.targetName} waits in REGION ${quest.targetRegion}. ` +
    `The road there wants ${gearWord}. Bring what you find to the ALTAR (A) in region 1.`
  );
}

// The quest's one-line brief for the title screen and the side panel.
export function questLine(quest) {
  return `QUEST: ${quest.name} — ${quest.brief}`;
}
