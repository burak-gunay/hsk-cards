// Spaced repetition. Pure functions, no storage or DOM.
const MIN = 60_000;
const ROLLOVER_HOURS = 4; // a study day runs from 4am to 4am

export const GRADES = ['again', 'hard', 'good', 'easy'];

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

const learn = (card, now, step, minutes) => ({ ...card, state: 'learning', step, due: now + minutes * MIN, last: now });
const review = (card, now, days, ease) => {
  const ivl = Math.min(365, Math.max(1, Math.round(days)));
  return { state: 'review', ivl, ease: Math.round(ease * 100) / 100, lapses: card.lapses ?? 0, due: inDays(now, ivl), last: now };
};

// Words you say you already know leave the schedule. Earlier progress is kept, so unmarking brings it back.
export const markKnown = (card, now) => ({ state: 'known', last: now, ...(card ? { prev: card } : {}) });

// 'new', 'learning', 'learned' (remembered for 3+ weeks) or 'known' (marked by hand).
export function group(card) {
  if (!card) return 'new';
  if (card.state === 'known') return 'known';
  return card.state === 'review' && card.ivl >= 21 ? 'learned' : 'learning';
}

// card is undefined for a word that has never been studied.
export function schedule(card, grade, now) {
  const c = card ?? { state: 'new', ivl: 0, ease: 2.5, lapses: 0, step: 0 };
  if (c.state !== 'review') {
    const relearning = c.ivl > 0;
    if (grade === 'again') return learn(c, now, 0, 1);
    if (grade === 'hard') return learn(c, now, c.step, 5);
    if (grade === 'good') return c.step === 0 && !relearning ? learn(c, now, 1, 10) : review(c, now, relearning ? c.ivl : 1, c.ease);
    return review(c, now, relearning ? c.ivl + 1 : 4, c.ease);
  }
  if (grade === 'again') {
    return learn({ ...c, lapses: c.lapses + 1, ivl: Math.max(1, Math.round(c.ivl * 0.3)), ease: Math.max(1.3, c.ease - 0.2) }, now, 0, 10);
  }
  if (grade === 'hard') return review(c, now, Math.max(c.ivl + 1, c.ivl * 1.2), Math.max(1.3, c.ease - 0.15));
  if (grade === 'good') return review(c, now, Math.max(c.ivl + 2, c.ivl * c.ease), c.ease);
  return review(c, now, Math.max(c.ivl + 3, c.ivl * c.ease * 1.3), c.ease + 0.15);
}

export function waitLabel(card, now) {
  if (card.state === 'learning') return `${Math.max(1, Math.round((card.due - now) / MIN))} min`;
  if (card.ivl < 31) return card.ivl === 1 ? '1 day' : `${card.ivl} days`;
  const months = Math.round(card.ivl / 30);
  return months >= 12 ? '1 year' : months === 1 ? '1 month' : `${months} months`;
}

// A fixed shuffle, so similar words (他 她 它) aren't taught back to back in alphabetical order.
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
};

// Levels are taught in order; `words` carry their level.
export function plan(words, cards, newLeft, now) {
  const tomorrow = inDays(now, 1);
  const learning = [];
  const due = [];
  const fresh = [];
  for (const w of words) {
    const c = cards[w.id];
    if (!c) fresh.push(w);
    else if (c.state === 'known') continue;
    else if (c.state === 'learning') learning.push(w);
    else if (c.due < tomorrow) due.push(w);
  }
  learning.sort((a, b) => cards[a.id].due - cards[b.id].due);
  due.sort((a, b) => cards[a.id].due - cards[b.id].due || hash(a.id) - hash(b.id));
  fresh.sort((a, b) => a.order - b.order || hash(a.id) - hash(b.id));
  return { learning, due, fresh: fresh.slice(0, Math.max(0, newLeft)), unseen: fresh.length };
}

// What to show next: a repeat whose wait is over, then reviews, then new words, then repeats still waiting.
export function nextWord({ learning, due, fresh }, cards, now, lastId) {
  const ready = learning.filter((w) => cards[w.id].due <= now);
  const pick = ready.find((w) => w.id !== lastId) ?? due[0] ?? fresh[0] ?? learning.find((w) => w.id !== lastId) ?? learning[0];
  return pick ?? null;
}
