// Campaign index. `built` chapters have playable level data; the rest are designed
// (docs/NARRATIVE_BIBLE.md §6) and listed honestly as not built yet.
export const CHAPTER_INDEX = [
  { id: 'ch1', number: 1, title: 'The Falling City', place: 'Halvard · Foundry District', built: true },
  { id: 'ch2', number: 2, title: 'The First Theft', place: 'Halvard · The Low Yards', built: true },
  { id: 'ch3', number: 3, title: 'The Salvage Station', place: 'Orison Salvage Ring', built: false },
  { id: 'ch4', number: 4, title: 'The Weightless Forest', place: 'The Drift Wood, Ilka', built: false },
  { id: 'ch5', number: 5, title: 'The Broken Orbit', place: 'Kettle Orbit', built: false },
  { id: 'ch6', number: 6, title: 'The City Above', place: 'Spire Concord', built: false },
  { id: 'ch7', number: 7, title: 'The Gravity Market', place: 'The Scales', built: false },
  { id: 'ch8', number: 8, title: 'The Forgotten Planet', place: 'Pell', built: false },
  { id: 'ch9', number: 9, title: 'The Architects', place: 'The Plumbline', built: false },
  { id: 'ch10', number: 10, title: 'The Great Collection', place: 'The Tally House', built: false },
  { id: 'ch11', number: 11, title: 'The Last Orbit', place: 'Orbit of Anvil', built: false },
  { id: 'ch12', number: 12, title: 'The Final Weight', place: 'The Keel', built: false },
];
export const CHAPTERS = CHAPTER_INDEX;

const LOADERS = {
  ch1: () => import('./ch1.js'),
  ch2: () => import('./ch2.js'),
};

// Progressive loading: chapter modules are fetched only when needed.
export async function loadChapter(id) {
  const l = LOADERS[id];
  if (!l) throw new Error(`Chapter ${id} is not built yet`);
  return (await l()).default;
}
