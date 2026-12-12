// CHAPTER 2 — THE FIRST THEFT (Halvard, Low Yards)
import D from '../../data/dialogue/ch2.js';
import { moteLine, moteArc } from '../world/entities.js';

const S = (x0, x1, y0, y1, mat = 'concrete', extra = {}) => ({ t: 'solid', x0, x1, y0, y1, mat, ...extra });

export default {
  id: 'ch2',
  number: 2,
  title: 'The First Theft',
  place: 'Halvard · The Low Yards',
  lift: 1.25,
  env: 'lowyards',
  music: { root: 98, mode: 'dorian', tempo: 0.09 },
  spawn: { x: -6, y: 0 },
  bounds: { minX: -14, maxX: 132, minY: -9, maxY: 32 },
  dialogue: D,
  startCore: 2,
  objects: [
    // --- Section A: the sorting plate
    S(-16, -12, -6, 24, 'brick'),
    S(-12, 31.6, -6, 0),
    S(-12, 24.4, 14, 15, 'rust'),
    { t: 'use', id: 'pim', x: 2, y: 0, prompt: 'Talk to Pim', name: 'Pim Ardle', hidden: true },
    { t: 'trigger', id: 'pourHint', x0: 7, x1: 11, y0: -1, y1: 6 },
    S(7.5, 13.5, 6, 6.5, 'rust'),
    S(7, 14, 9, 9.5, 'rust'),
    { t: 'prop', kind: 'ingot', id: 'ingot1', x: 8.6, y: 6.5 },
    { t: 'prop', kind: 'ingot', id: 'ingot2', x: 10.5, y: 6.5 },
    { t: 'prop', kind: 'ingot', id: 'ingot3', x: 12.4, y: 6.5 },
    { t: 'plate', id: 'plateA', x: 17.5, y: 0, w: 2.2, threshold: 3 },
    { t: 'prop', kind: 'crate', id: 'plateCrate', x: 17.5, y: 0.2 },
    { t: 'chalk', x: 17.5, y: 3.6, text: 'SORTING PLATE · 3', small: true },
    { t: 'door', id: 'gateA', x: 24, y: 0, w: 0.8, h: 4.5, latch: true, sources: ['plateA'] },
    S(23.6, 24.4, 4.5, 14, 'brick'),
    // --- Section B: the counterweight lift
    { t: 'checkpoint', id: 'cp_lift', x: 26.5, y: 0 },
    { t: 'stake', id: 'stakeB', x: 29, y: 0, heft: 4 },
    { t: 'trigger', id: 'liftTalk', x0: 26, x1: 30, y0: -1, y1: 6 },
    S(31.6, 34.4, -7, -6, 'rust'),
    S(34.4, 43.4, -6, -0.4),
    S(34.4, 40.6, -0.4, 0),
    { t: 'lift', id: 'lift', a: { x: 33, y: 0, w: 2.6 }, b: { x: 42, y: 0, w: 2.6 }, k: 1.5, range: 4.5, min: 0 },
    { t: 'prop', kind: 'crate', id: 'liftCrate', x: 33, y: 0.2 },
    { t: 'chalk', x: 37.5, y: 2.4, text: 'HEAVY SIDE SINKS', small: true },
    S(43.4, 100, -6, 6),
    // --- Section C: the drone yard
    { t: 'checkpoint', id: 'cp_yard', x: 46.5, y: 6 },
    { t: 'stake', id: 'stakeC', x: 49, y: 6, heft: 6 },
    { t: 'trigger', id: 'drones', x0: 50, x1: 53, y0: 5, y1: 12 },
    { t: 'drone', id: 'd1', x: 58, y: 8.5, patrol: [54, 64] },
    { t: 'drone', id: 'd2', x: 69, y: 9, patrol: [64, 74] },
    { t: 'use', id: 'tether', x: 62, y: 6, prompt: 'Read tether post 7', name: 'Tether post 7' },
    // optional ledge with Haldis echo #2
    S(74, 79, 13, 13.5, 'rust'),
    { t: 'use', id: 'echo2', x: 76.5, y: 13.5, prompt: 'Read the heft scar', name: 'Heft scar' },
    { t: 'prop', kind: 'crate', id: 'echoCrate', x: 81, y: 6 },
    S(79, 84.5, 19, 19.5, 'rust'),
    // --- Section D: the snap
    { t: 'checkpoint', id: 'cp_snap', x: 85, y: 6 },
    { t: 'stake', id: 'stakeD', x: 87, y: 6, heft: 3 },
    { t: 'trigger', id: 'snap', x0: 86, x1: 90, y0: 5, y1: 12 },
    { t: 'crawler', id: 'c1', x: 91.5, y: 6 },
    { t: 'plate', id: 'plateD', x: 95, y: 6, w: 2.8, threshold: 4 },
    { t: 'hung', id: 'hungD', x: 95, y: 11.5, w: 2.4, h: 0.8, heft: 2, mass: 2, cable: 3, anchorY: 20, name: 'Hung slab' },
    { t: 'chalk', x: 92, y: 15.5, text: 'CABLE RATED 3', small: true },
    S(92.5, 97.5, 20, 20.6, 'rust'),
    { t: 'door', id: 'gateD', x: 101, y: 6, w: 0.9, h: 5, latch: true, sources: ['plateD'] },
    S(100.55, 101.45, 11, 23, 'brick'),
    S(84.5, 101.45, 22, 23, 'rust'),
    S(100, 134, -6, 6),
    { t: 'checkpoint', id: 'cp_elev', x: 104, y: 6 },
    // the orbital elevator
    S(111.5, 116.5, 11.2, 11.6, 'cabin'),
    S(111.5, 112, 6, 11.2, 'cabin', { noCollide: true }),
    { t: 'figure', id: 'witness2', x: 114, y: 11.6, hidden: true },
    { t: 'trigger', id: 'elevator', x0: 112.5, x1: 116, y0: 5, y1: 11 },
    S(130, 134, 6, 30, 'brick'),
    // weight motes
    ...moteLine(-2, 1.2, 5, 1.2, 4),
    ...moteLine(15.4, 3.2, 19.6, 3.2, 3),
    ...moteLine(25.5, 1.2, 29, 1.2, 3),
    ...moteLine(42, 1.6, 42, 5.4, 4),
    ...moteArc(43, 47, 6.6, 1.6, 3),
    ...moteArc(55, 74, 7, 3.5, 6),
    ...moteLine(81, 8.4, 81, 13.2, 4),
    ...moteLine(75, 14.4, 78.5, 14.4, 3),
    ...moteLine(98, 7.2, 100.2, 7.2, 2),
    ...moteLine(104, 7.2, 110, 7.2, 4),
  ],

  hints: {
    pour: 'Extract two ingots from the shelf, then transfer both stones into the crate on the plate.',
    lift: 'Stand on the far pan first. Then take the four stones from the ballast stake and pour them into the crate on the near pan.',
    drones: 'Transfer two stones into a drone. Its thrusters only hold two.',
    snap: 'Transfer two stones into the hung slab. Its cable only holds three.',
  },

  script: {
    async start(g) {
      g.objective('');
      g.companion(true);
      if (g.flag('pim_kite')) g.show('pim');
      if (!g.flag('ch2_intro')) {
        g.flag('ch2_intro', true);
        await g.say('intro');
        await g.say('transfer');
        g.grantUpgrade(2);
        g.tutorial('transfer');
      } else if (g.core.level < 2) g.grantUpgrade(2);
      g.objective('Open the sorting gate. The plate needs 3 stones.');
      g.puzzle('pour');
    },
    trigger(id, g) {
      if (id === 'pourHint') g.say('pourHint');
      if (id === 'liftTalk') { g.say('lift'); g.puzzle('lift'); g.objective('Ride the counterweight lift up to the yard.'); }
      if (id === 'drones') { g.say('drones'); g.puzzle('drones'); g.objective('Get through the drone yard.'); }
      if (id === 'snap') { g.say('snap'); g.puzzle('snap'); g.objective('Open the yard gate.'); }
      if (id === 'elevator') {
        g.figure('witness2', true);
        g.objective('');
        g.say('ending').then(() => { g.figure('witness2', false); g.completeChapter(); });
      }
    },
    async interact(e, g) {
      if (e.id === 'pim') await g.say('pim');
      if (e.id === 'tether') await g.say('tether');
      if (e.id === 'echo2') { await g.say('echo2'); g.collect('echo', 'echo2'); }
    },
    on: {
      'door-latched'(d, g) {
        if (d.id === 'gateA') { g.say('pourDone'); g.objective('Continue into the Low Yards.'); }
        if (d.id === 'gateD') { g.say('gateOpen'); g.objective('Reach the orbital elevator.'); }
      },
      'enemy-killed'(p, g) {
        if (p.enemy.label === 'Scrap Drone' && !g.flag('ch2_droneDown')) { g.flag('ch2_droneDown', true); g.say('droneDown'); }
        g.stat('enemies', 1);
      },
    },
  },
};
