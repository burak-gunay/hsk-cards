// Spaced repetition. Pure functions, no storage or DOM.
const MIN = 60_000;
const ROLLOVER_HOURS = 4; // a study day runs from 4am to 4am

export function dayStart(now) {
  const d = new Date(now);
  if (d.getHours() < ROLLOVER_HOURS) d.setDate(d.getDate() - 1);
  d.setHours(ROLLOVER_HOURS, 0, 0, 0);
  return d;
}

export function dayKey(now) {
  const d = dayStart(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const inDays = (now, n) => {
  const d = dayStart(now);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

// Rush mode: no word waits more than a week, and a missed word comes back daily until it is remembered three days running.
// `ivl` still grows as usual, so "learned" means the same, and turning rush mode off picks up the normal spacing.
export const RUSH_GAP = 7;
export const RUSH_DAILY = 3;

const learn = (card, now, step, minutes) => ({ ...card, state: 'learning', step, due: now + minutes * MIN, last: now });
const review = (card, now, days, ease, rush) => {
  const ivl = Math.min(365, Math.max(1, Math.round(days)));
  const daily = rush ? card.daily ?? 0 : 0;
  const gap = daily > 0 ? 1 : rush ? Math.min(ivl, RUSH_GAP) : ivl;
  return { state: 'review', ivl, ease: Math.round(ease * 100) / 100, lapses: card.lapses ?? 0, due: inDays(now, gap), last: now,
    ...(gap !== ivl ? { gap } : {}), ...(daily > 0 ? { daily } : {}) };
};

// Words you say you already know leave the schedule. Earlier progress is kept, so unmarking brings it back.
export const markKnown = (card, now) => ({ state: 'known', last: now, ...(card ? { prev: card } : {}) });

// 'new', 'learning', 'learned' (remembered for 3+ weeks) or 'known' (marked by hand).
export function group(card) {
  if (!card) return 'new';
  if (card.state === 'known') return 'known';
  return card.state === 'review' && card.ivl >= 21 ? 'learned' : 'learning';
}

// card is undefined for a word that has never been studied. `gotIt` is whether it was remembered.
export function schedule(card, gotIt, now, rush = false) {
  const base = card ?? { state: 'new', ivl: 0, ease: 2.5, lapses: 0, step: 0 };
  const c = rush && !gotIt ? { ...base, daily: RUSH_DAILY } : base;
  if (c.state !== 'review') {
    if (!gotIt) return learn(c, now, 0, 1);
    // A brand new word gets one more check the same day. A forgotten one goes back to its shortened interval.
    const relearning = c.ivl > 0;
    return c.step === 0 && !relearning ? learn(c, now, 1, 10) : review(c, now, relearning ? c.ivl : 1, c.ease, rush);
  }
  if (!gotIt) {
    return learn({ ...c, lapses: c.lapses + 1, ivl: Math.max(1, Math.round(c.ivl * 0.3)), ease: Math.max(1.3, c.ease - 0.2) }, now, 0, 10);
  }
  // A missed word seen daily keeps its interval until its three days are done.
  if (rush && c.daily > 0) return review({ ...c, daily: c.daily - 1 }, now, c.ivl, c.ease, rush);
  // Words that were forgotten in the past slowly earn back their normal spacing.
  return review(c, now, Math.max(c.ivl + 2, c.ivl * c.ease), Math.min(2.5, c.ease + 0.05), rush);
}

export function nextLabel(card) {
  if (card.state === 'learning') return card.step > 0 ? 'One more check today' : 'Shows again soon';
  const days = card.gap ?? card.ivl;
  if (days === 1) return 'Next: tomorrow';
  if (days < 31) return `Next: in ${days} days`;
  const months = Math.round(days / 30);
  return months >= 12 ? 'Next: in a year' : `Next: in ${months} month${months === 1 ? '' : 's'}`;
}

// A fixed shuffle, so similar words (他 她 它) aren't taught back to back in alphabetical order.
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
};

// Rush mode also brings forward words scheduled further out before it was turned on.
const dueAt = (c, rush) => (rush ? Math.min(c.due, inDays(c.last, RUSH_GAP)) : c.due);

// Levels are taught in order; `words` carry their level.
export function plan(words, cards, newLeft, now, rush = false) {
  const tomorrow = inDays(now, 1);
  const learning = [];
  const due = [];
  const fresh = [];
  for (const w of words) {
    const c = cards[w.id];
    if (!c) fresh.push(w);
    else if (c.state === 'known') continue;
    else if (c.state === 'learning') learning.push(w);
    else if (dueAt(c, rush) < tomorrow) due.push(w);
  }
  learning.sort((a, b) => cards[a.id].due - cards[b.id].due);
  due.sort((a, b) => dueAt(cards[a.id], rush) - dueAt(cards[b.id], rush) || hash(a.id) - hash(b.id));
  fresh.sort((a, b) => a.order - b.order || hash(a.id) - hash(b.id));
  return { learning, due, fresh: fresh.slice(0, Math.max(0, newLeft)), unseen: fresh.length };
}

// Correct answers still needed to finish the day. New words need two; everything else needs one.
export const stepsLeft = ({ learning, due, fresh }, cards) =>
  fresh.length * 2 + due.length + learning.reduce((n, w) => n + (cards[w.id].ivl > 0 || cards[w.id].step > 0 ? 1 : 2), 0);

export function cardLabel(card) {
  if (!card) return 'New word';
  if (card.state === 'review') return 'Review';
  return card.step > 0 ? 'Second check' : 'Missed earlier';
}

// What to show next: a repeat whose wait is over, then reviews, then new words, then repeats still waiting.
export function nextWord({ learning, due, fresh }, cards, now, lastId) {
  const ready = learning.filter((w) => cards[w.id].due <= now);
  const pick = ready.find((w) => w.id !== lastId) ?? due[0] ?? fresh[0] ?? learning.find((w) => w.id !== lastId) ?? learning[0];
  return pick ?? null;
}
