// Progress lives in this device's storage and nowhere else.
import { markKnown } from './srs.js';

const KEY = 'hsk-cards:v1';
const DEFAULTS = { newPerDay: 10, front: 'hanzi', levels: ['1'], rate: 0.8 };

const blank = () => ({ version: 1, cards: {}, log: {}, settings: { ...DEFAULTS } });

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.version === 1) return { ...blank(), ...saved, settings: { ...DEFAULTS, ...saved.settings } };
  } catch { /* unreadable: start fresh */ }
  return blank();
}

export const state = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function toggleKnown(id) {
  const card = state.cards[id];
  if (card?.state !== 'known') state.cards[id] = markKnown(card, Date.now());
  else if (card.prev) state.cards[id] = card.prev;
  else delete state.cards[id];
  return save();
}

export function reset() {
  state.cards = {};
  state.log = {};
  return save();
}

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
    log[day] = { fresh: Math.max(log[day]?.fresh ?? 0, n.fresh ?? 0), total: Math.max(log[day]?.total ?? 0, n.total ?? 0) };
  }
  return { cards, log, updated };
}
