// CHAPTER 1 — THE FALLING CITY (Halvard, Foundry District)
// Layout coordinates in metres; ground level y = 0. See docs/GAME_DESIGN_DOCUMENT.md §6.
import D from '../../data/dialogue/ch1.js';
import { moteLine, moteArc } from '../world/entities.js';

const S = (x0, x1, y0, y1, mat = 'concrete', extra = {}) => ({ t: 'solid', x0, x1, y0, y1, mat, ...extra });

export default {
  id: 'ch1',
  number: 1,
  title: 'The Falling City',
  place: 'Halvard · Foundry District · HR 1184',
  lift: 1.25,
  env: 'halvard',
  music: { root: 110, mode: 'aeolian', tempo: 0.07 },
  spawn: { x: -6, y: 0 },
  bounds: { minX: -14, maxX: 122, minY: -9, maxY: 30 },
  dialogue: D,
  objects: [
    // --- Section A: smelter row
    S(-16, -12, -6, 22, 'brick'),
    S(-12, 18, -6, 0),
    S(6, 9, 0, 1, 'rust'),
    S(21, 30, -6, 0),
    { t: 'prop', kind: 'crate', id: 'stairCrate', x: 25, y: 0 },
    S(30, 55.1, -6, 3),
    { t: 'chalk', x: -9, y: 2.2, text: 'LAST SHIFT — C.O.' },
    { t: 'chalk', x: 16.6, y: 1.6, text: 'MIND THE SLAG ↓' },
    { t: 'trigger', id: 'rising', x0: 10, x1: 14, y0: -1, y1: 6 },
    { t: 'trigger', id: 'ledge', x0: 22, x1: 28, y0: -1, y1: 6 },
    // --- Section B: rail yard, the Core
    { t: 'checkpoint', id: 'cp_yard', x: 33, y: 3 },
    { t: 'use', id: 'coreCrate', x: 38, y: 3, prompt: 'Open the scrap crate', name: 'Scrap crate' },
    S(44, 49, 8, 8.6, 'rust'),
    { t: 'prop', kind: 'crate', id: 'practice', x: 46.5, y: 3 },
    { t: 'chalk', x: 46.5, y: 6.8, text: '1 STONE', small: true },
    { t: 'trigger', id: 'gate', x0: 50, x1: 54, y0: 2, y1: 8 },
    S(55.1, 56.9, -6, 2.2, 'rust'),
    { t: 'prop', kind: 'heavy', id: 'gateCrate', x: 56, y: 2.2, w: 1.75, h: 1.8, mass: 2, heft: 2, friction: 2, name: 'Steel crate' },
    S(52, 55.1, 5.2, 12, 'brick'),
    S(56.9, 60, 5.2, 12, 'brick'),
    S(52, 60, 12, 13, 'rust'),
    S(56.9, 73, -6, 3),
    { t: 'stake', id: 'stake1', x: 59, y: 3, heft: 0 },
    { t: 'chalk', x: 59, y: 5.9, text: 'GROUND HERE', small: true },
    { t: 'checkpoint', id: 'cp_gate', x: 61.5, y: 3 },
    // --- Section C: the slab lift
    { t: 'use', id: 'echo1', x: 64.2, y: 3, prompt: 'Read the heft scar', name: 'Heft scar', radius: 1.2 },
    { t: 'trigger', id: 'slabTalk', x0: 63, x1: 66, y0: 2, y1: 8 },
    { t: 'prop', kind: 'slab', id: 'slab', x: 71.2, y: 3, heft: 2, mass: 2 },
    { t: 'chalk', x: 68.5, y: 6.4, text: 'STAND ON IT · TAKE ITS WEIGHT', witness: true },
    S(63, 73, 13, 14, 'rust'),
    S(73, 86, -6, 9),
    { t: 'checkpoint', id: 'cp_walk', x: 76, y: 9 },
    { t: 'trigger', id: 'witness', x0: 74, x1: 79, y0: 8, y1: 14 },
    { t: 'figure', id: 'witness1', x: 83.5, y: 15.5, hidden: true },
    S(82.6, 84.4, 15, 15.5, 'rust', { decorOnly: false }),
    // gap 86 → 88.5
    S(88.5, 122, -6, 9),
    // optional: Pim's kite
    S(90, 94, 14, 14.5, 'rust'),
    { t: 'use', id: 'kite', x: 92, y: 14.5, prompt: 'Free the kite', name: "Pim's kite" },
    { t: 'prop', kind: 'crate', id: 'kiteCrate', x: 96.5, y: 9 },
    S(94, 100, 18.5, 19, 'rust'),
    { t: 'chalk', x: 97, y: 11.6, text: "PIM'S KITE — REWARD 2 BOLTS", small: true },
    { t: 'stake', id: 'stake2', x: 101.5, y: 9, heft: 0 },
    // --- Section D: the gantry cabin
    { t: 'trigger', id: 'cabinApproach', x0: 100, x1: 104, y0: 8, y1: 14 },
    { t: 'checkpoint', id: 'cp_cabin', x: 103.5, y: 9 },
    { t: 'prop', kind: 'beam', id: 'post', x: 107.5, y: 9, w: 0.6, h: 3.0, mass: 3, heft: 3, friction: 3, name: 'Girder post' },
    S(105, 110, 20, 20.5, 'rust'),
    S(107.8, 108.3, 11.5, 14.5, 'cabin'),
    S(107.8, 116, 14, 14.5, 'cabin'),
    S(115.5, 116, 9, 14, 'cabin'),
    { t: 'use', id: 'dace', x: 112.5, y: 9, prompt: 'Talk to Dace', name: 'Dace Holloway' },
    S(120, 124, 9, 30, 'brick'),
    // weight motes: reward the jump arcs, the rides and the detours
    ...moteLine(-3, 1.2, 4, 1.2, 4),
    ...moteArc(6.5, 9, 1.6, 1.2, 3),
    ...moteArc(17.5, 21.5, 1.4, 2.2, 4),
    ...moteLine(26, 2.8, 28, 3.4, 2),
    ...moteLine(46.5, 5.2, 46.5, 7.2, 2),
    ...moteLine(71.2, 5.2, 71.2, 10.4, 5),
    ...moteArc(85.6, 88.6, 9.6, 2, 4),
    ...moteLine(96.5, 11.2, 96.5, 15.4, 4),
    ...moteLine(90.6, 15.3, 93.4, 15.3, 3),
    ...moteLine(104, 9.8, 106.4, 9.8, 3),
  ],

  // Puzzle hints (Settings → Assist → Puzzle hints), shown after 45 s without progress.
  hints: {
    ledge: 'Push the crate to the foot of the ledge, jump onto it, then jump again.',
    core: 'Open the glowing scrap crate in the rail yard.',
    practice: 'Aim at the small crate and hold Extract until its pips are empty.',
    gate: 'Extract both stones from the steel crate. With no heft it will rise up the shaft.',
    ground: 'Stand at the ballast stake and Interact to empty the Core.',
    slab: 'Stand on the slab first, then extract its heft. It will carry you up. Jump right onto the walkway.',
    cabin: 'Empty the Core at the ballast stake, then extract all three stones from the girder post.',
  },

  script: {
    start(g) {
      g.objective('Reach the rail yard.');
      g.puzzle('ledge');
      if (!g.flag('ch1_intro')) { g.flag('ch1_intro', true); g.say('intro'); }
    },
    trigger(id, g) {
      if (id === 'rising') g.say('rising');
      if (id === 'ledge') g.say('ledge');
      if (id === 'gate' && g.core.level >= 1) { g.say('gate'); g.puzzle('gate'); }
      if (id === 'slabTalk') { g.say('slab'); g.puzzle('slab'); g.objective('Get up to the walkway.'); }
      if (id === 'witness') {
        g.figure('witness1', true);
        g.flag('witness_ch1', true);
        g.say('witness').then(() => g.figure('witness1', false));
      }
      if (id === 'cabinApproach') { g.say('cabinApproach'); g.puzzle('cabin'); g.objective('Free the cabin door and reach Dace.'); }
    },
    async interact(e, g) {
      if (e.id === 'coreCrate') {
        g.objective('');
        await g.say('coreCrate');
        g.grantUpgrade(1);
        g.objective('Extract the heft from the small crate (hold Extract on it).');
        g.puzzle('practice');
        g.tutorial('extract');
      }
      if (e.id === 'echo1') { await g.say('echo1'); g.collect('echo', 'echo1'); }
      if (e.id === 'kite') { await g.say('kite'); g.collect('kite', 'kite'); }
      if (e.id === 'dace') {
        g.objective('');
        await g.say('rescue');
        g.completeChapter();
      }
    },
    on: {
      'core-stone'(p, g) {
        if (p.mode === 'extract' && p.body.owner?.id === 'practice' && p.body.heft === 0 && !g.flag('ch1_firstExtract')) {
          g.flag('ch1_firstExtract', true);
          g.say('firstExtract');
          g.objective('Continue east to the gantry.');
        }
        if (p.body.owner?.id === 'gateCrate' && p.body.heft === 0) g.objective('Continue east to the gantry.');
        if (p.body.owner?.id === 'slab' && p.body.heft === 0) g.puzzle('slab');
      },
      'core-refuse'(p, g) {
        if (p.why === 'full' && !g.flag('ch1_full')) {
          g.flag('ch1_full', true);
          g.say('coreFull');
          g.objective('Empty the Core at the ballast stake.');
          g.puzzle('ground');
        }
      },
      'core-grounded'(p, g) { if (g.flag('ch1_full')) g.objective('Continue east to the gantry.'); },
    },
  },
};
