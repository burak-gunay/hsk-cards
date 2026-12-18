import { h, toast, show as render } from './dom.js';
import { state, sync, change, tally, setCard, NO_DAY } from './store.js';
import { schedule, nextLabel, plan, nextWord, dayKey, group, markKnown, stepsLeft, cardLabel } from './srs.js';
import { celebrate } from './fanfare.js';
import { grid, reveal, example, soundButton, sayWord } from './parts.js';

let undo = null;
let keys = {};

export const onKey = (key) => keys[key]?.();
export const stop = () => { keys = {}; undo = null; };

const today = () => state.log[dayKey(Date.now())] ?? NO_DAY;
const currentPlan = (words) => plan(words, state.cards, state.settings.newPerDay - today().fresh, Date.now(), state.settings.rush);

function installTip() {
  const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!iPhone || navigator.standalone) return null;
  return h('aside.tip', null,
    h('strong', null, 'Put this on your Home Screen first'),
    h('p', null, 'In Safari, tap Share, then Add to Home Screen. The Home Screen app works offline and keeps its own progress, so start studying there.'));
}

export function home(view, words) {
  stop();
  sync();
  const p = currentPlan(words);
  const reviews = p.due.length + p.learning.length;
  const total = reviews + p.fresh.length;
  const n = { learned: 0, known: 0, learning: 0, new: 0 };
  for (const w of words) n[group(state.cards[w.id])]++;
  const parts = [['learned', `${n.learned} learned`], ['known', `${n.known} marked as known`], ['learning', `${n.learning} learning`], ['new', `${n.new} not started`]];
  const begin = h('button.primary', { type: 'button', onclick: () => session(view, words) }, 'Start');
  render(view,
    h('header.top', null, h('h1', null, 'Today')),
    installTip(),
    total
      ? h('section.today', null,
        h('dl.counts', null,
          h('div', null, h('dt', null, 'To review'), h('dd', null, String(reviews))),
          h('div', null, h('dt', null, 'New words'), h('dd', null, String(p.fresh.length)))),
        begin)
      : h('section.today', null,
        h('h2', null, "You're done for today"),
        h('p', null, p.unseen ? 'New words and reviews arrive tomorrow. The quiz is open any time.' : 'There are no new words left in this list.'),
        p.unseen ? h('button.secondary', { type: 'button', onclick: () => {
          change((s) => tally(s, dayKey(Date.now()), { fresh: -5 }));
          session(view, words);
        } }, 'Learn 5 more words') : null),
    h('section.progress', null,
      h('h2', null, `${words.length} words`),
      h('div.bar', { role: 'img', 'aria-label': parts.map(([, label]) => label).join(', ') }, parts.map(([k]) => h(`span.${k}`, { style: `flex-grow:${n[k]}` }))),
      h('ul.legend', null, parts.map(([k, label]) => h(`li.${k}`, null, label)))),
  );
  keys = total ? { ' ': () => begin.click(), Enter: () => begin.click() } : {};
}

function session(view, words, lastId) {
  sync();
  const p = currentPlan(words);
  const word = nextWord(p, state.cards, Date.now(), lastId);
  if (!word) {
    home(view, words);
    if (lastId) celebrate(); // the day's last card was just answered
    return;
  }
  const got = today().got ?? 0;
  const percent = Math.round((100 * got) / (got + stepsLeft(p, state.cards)));
  const front = state.settings.front;
  const card = state.cards[word.id];

  const pinyin = () => h('p.reveal.pinyin.big', null, word.p);
  const hints = h('div.hints');
  const face = h('div.face');
  const below = h('div.below');

  const soundHint = h('button.hint', { type: 'button', onclick: () => sayWord(word) }, 'Sound');
  const pinyinHint = reveal('Pinyin', pinyin);
  const exampleHint = word.zh ? reveal('Example', () => example(word, false, true)) : null;

  if (front === 'hanzi') { face.append(grid(word.w)); hints.append(pinyinHint, soundHint, ...(exampleHint ? [exampleHint] : [])); }
  if (front === 'both') { face.append(grid(word.w), pinyin()); hints.append(soundHint, ...(exampleHint ? [exampleHint] : [])); }
  if (front === 'pinyin') { face.append(h('p.pinyin.prompt', null, word.p)); hints.append(soundHint, reveal('Characters', () => grid(word.w))); }
  if (front === 'english') { face.append(h('p.meaning.prompt', null, word.en)); hints.append(pinyinHint, soundHint); }
  if (front === 'sound') { face.append(h('div.listen', null, soundButton(word), h('p', null, 'What word is this?'))); hints.append(pinyinHint, reveal('Characters', () => grid(word.w))); sayWord(word); }

  const show = h('button.primary', { type: 'button', onclick: answer }, 'Show answer');
  const knowIt = () => h('button.text', { type: 'button', onclick: claim }, 'I already know this');
  below.append(show, knowIt());

  // Saves one answer, remembering how to take it back.
  function record(next, add) {
    sync();
    // Already answered in another tab: leave that result alone and move on.
    if (state.cards[word.id]?.last === card?.last) {
      const day = dayKey(Date.now());
      const saved = change((s) => { setCard(s, word.id, next); tally(s, day, add); });
      undo = { id: word.id, before: card, after: next.last, day, add };
      if (!saved) toast("Couldn't save your progress. This device may be out of storage.");
    }
    session(view, words, word.id);
  }

  function claim() {
    const now = Date.now();
    // A word met today gives its place among the new words back.
    const metToday = card?.state === 'learning' && card.ivl === 0 && dayKey(card.last) === dayKey(now);
    record(markKnown(card, now), { fresh: metToday ? -1 : 0 });
  }

  function answer() {
    const now = Date.now();
    const kept = [...hints.querySelectorAll('.example')]; // an example already opened stays as it was
    kept.forEach((k) => { k.dataset.hideOwn = 'false'; });
    hints.remove();
    const open = kept[0] ?? (word.zh ? h('div.hints', null, reveal('Example', () => example(word))) : null);
    face.replaceChildren(
      grid(word.w),
      h('div.said', null, h('p.pinyin.big', null, word.p), soundButton(word)),
      h('p.meaning', null, word.en),
      h('p.pos', null, word.pos),
      ...(open ? [open] : []));
    const choice = (kind, label, gotIt) => h(`button.grade.${kind}`, { type: 'button', onclick: () => grade(gotIt) },
      h('span', null, label), h('small', null, nextLabel(schedule(card, gotIt, now, state.settings.rush))));
    below.replaceChildren(
      h('div.grades', { role: 'group', 'aria-label': 'Did you know it?' }, choice('missed', "Didn't know it", false), choice('got', 'Got it', true)),
      knowIt());
    keys = { ...keys, ' ': () => grade(true), Enter: () => grade(true), 1: () => grade(false), 2: () => grade(true) };
  }

  const grade = (gotIt) => record(schedule(card, gotIt, Date.now(), state.settings.rush), { fresh: card ? 0 : 1, total: 1, got: gotIt ? 1 : 0 });

  const goBack = () => {
    if (!undo) return;
    const { id, before, after, day, add } = undo;
    undo = null;
    sync();
    if (state.cards[id]?.last === after) {
      change((s) => {
        setCard(s, id, before);
        tally(s, day, Object.fromEntries(Object.entries(add).map(([k, n]) => [k, -n])));
      });
    }
    session(view, words);
  };

  keys = { ' ': answer, Enter: answer, s: () => sayWord(word), p: () => pinyinHint.isConnected && pinyinHint.click(), e: () => exampleHint?.isConnected && exampleHint.click(), u: goBack, k: claim };
  render(view,
    h('header.bar-top', null,
      h('button.text', { type: 'button', onclick: () => home(view, words) }, 'Close'),
      h('div.day', { role: 'progressbar', 'aria-label': "Today's progress", 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent) },
        h('span', { style: `width:${percent}%` })),
      h('button.text', { type: 'button', disabled: !undo, onclick: goBack }, 'Undo')),
    h('section.card', null, h('p.kind', null, cardLabel(card)), face, hints),
    below);
  view.scrollTo?.(0, 0);
}
