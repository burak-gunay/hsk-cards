// Progress lives in this device's storage and nowhere else.
import { markKnown } from './srs.js';
import { newLoop, newHardLoop } from './loop.js';

const KEY = 'hsk-cards:v1';
const DEFAULTS = { newPerDay: 10, front: 'hanzi', levels: ['1'], rate: 0.8, chimes: true, rush: true, loopFrom: 'studied', quizFrom: 'studied' };

const blank = () => ({ version: 1, cards: {}, log: {}, loop: newLoop(), recall: newHardLoop(), deck: [], deckLoop: newLoop(), deckRecall: newHardLoop(), settings: { ...DEFAULTS } });

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.version === 1) return { ...blank(), ...saved, settings: { ...DEFAULTS, ...saved.settings } };
  } catch { /* unreadable: start fresh */ }
  return blank();
}

export const state = load();

// The app can be open in two tabs, so every change starts from what is saved now, not from what this tab last saw.
let stuck = false; // storage refused our last save, so memory is newer than storage
export function sync() {
  if (stuck || localStorage.getItem(KEY) === null) return;
  Object.assign(state, load());
}

export function change(edit) {
  sync();
  edit(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    stuck = false;
  } catch {
    stuck = true;
  }
  return !stuck;
}

export const NO_DAY = { fresh: 0, total: 0, got: 0 };

// Adds to a day's tally: new words met, cards answered, cards remembered.
export function tally(s, day, add) {
  const d = { ...NO_DAY, ...s.log[day] };
  s.log[day] = { fresh: d.fresh + (add.fresh ?? 0), total: d.total + (add.total ?? 0), got: d.got + (add.got ?? 0) };
}

export const setCard = (s, id, card) => { if (card) s.cards[id] = card; else delete s.cards[id]; };

export const toggleKnown = (id) => change((s) => {
  const card = s.cards[id];
  setCard(s, id, card?.state === 'known' ? card.prev : markKnown(card, Date.now()));
});

// The words picked for My deck are a choice, not progress, so they stay.
export const reset = () => change((s) => {
  s.cards = {}; s.log = {};
  s.loop = newLoop(); s.recall = newHardLoop(); s.deckLoop = newLoop(); s.deckRecall = newHardLoop();
});

export const backup = () => JSON.stringify({ app: 'hsk-cards', ...state }, null, 1);

const validStudy = (c) => c && ['learning', 'review'].includes(c.state) && [c.due, c.last, c.ivl, c.ease].every(Number.isFinite);
const validCard = (c) => (c?.state === 'known' ? Number.isFinite(c.last) && (!c.prev || validStudy(c.prev)) : validStudy(c));

// Keeps whichever copy of each card was studied most recently, so importing never loses newer work.
export function merge(current, incoming) {
  if (incoming?.app !== 'hsk-cards' || incoming.version !== 1 || typeof incoming.cards !== 'object') {
    throw new Error("That file isn't an HSK Cards backup.");
  }
  const cards = { ...current.cards };
  let updated = 0;
  for (const [id, c] of Object.entries(incoming.cards)) {
    if (!validCard(c)) continue;
    if (!cards[id] || c.last > cards[id].last) { cards[id] = c; updated++; }
  }
  const log = { ...current.log };
  for (const [day, n] of Object.entries(incoming.log ?? {})) {
    log[day] = { fresh: Math.max(log[day]?.fresh ?? 0, n.fresh ?? 0), total: Math.max(log[day]?.total ?? 0, n.total ?? 0), got: Math.max(log[day]?.got ?? 0, n.got ?? 0) };
  }
  const picked = Array.isArray(incoming.deck) ? incoming.deck.filter((id) => typeof id === 'string') : [];
  const deck = [...new Set([...(current.deck ?? []), ...picked])];
  return { cards, log, deck, updated, picked: deck.length - (current.deck ?? []).length };
}
