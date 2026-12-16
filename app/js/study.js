import { h, toast } from './dom.js';
import { state, save, toggleKnown } from './store.js';
import { GRADES, schedule, waitLabel, plan, nextWord, dayKey, group } from './srs.js';
import { grid, reveal, example, soundButton, sayWord } from './parts.js';

const LABELS = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };
let undo = null;
let keys = {};

export const onKey = (key) => keys[key]?.();
export const stop = () => { keys = {}; undo = null; };

const today = () => state.log[dayKey(Date.now())] ?? { fresh: 0, total: 0 };
const currentPlan = (words) => plan(words, state.cards, state.settings.newPerDay - today().fresh, Date.now());

function installTip() {
  const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!iPhone || navigator.standalone) return null;
  return h('aside.tip', null,
    h('strong', null, 'Put this on your Home Screen first'),
    h('p', null, 'In Safari, tap Share, then Add to Home Screen. The Home Screen app works offline and keeps its own progress, so start studying there.'));
}

export function home(view, words) {
  stop();
  const p = currentPlan(words);
  const reviews = p.due.length + p.learning.length;
  const total = reviews + p.fresh.length;
  const n = { learned: 0, known: 0, learning: 0, new: 0 };
  for (const w of words) n[group(state.cards[w.id])]++;
  const parts = [['learned', `${n.learned} learned`], ['known', `${n.known} marked as known`], ['learning', `${n.learning} learning`], ['new', `${n.new} not started`]];
  const begin = h('button.primary', { type: 'button', onclick: () => session(view, words) }, 'Start');
  view.replaceChildren(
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
          const key = dayKey(Date.now());
          state.log[key] = { ...today(), fresh: today().fresh - 5 };
          save();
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
  const p = currentPlan(words);
  const word = nextWord(p, state.cards, Date.now(), lastId);
  if (!word) { home(view, words); return; }
  const left = p.learning.length + p.due.length + p.fresh.length;
  const front = state.settings.front;
  const card = state.cards[word.id];

  const pinyin = () => h('p.reveal.pinyin.big', null, word.p);
  const hints = h('div.hints');
  const face = h('div.face');
  const below = h('div.below');

  const soundHint = h('button.hint', { type: 'button', onclick: () => sayWord(word) }, 'Sound');
  const pinyinHint = reveal('Pinyin', pinyin);
  const exampleHint = word.zh ? reveal('Example', () => example(word)) : null;

  if (front === 'hanzi') { face.append(grid(word.w)); hints.append(pinyinHint, soundHint, ...(exampleHint ? [exampleHint] : [])); }
  if (front === 'english') { face.append(h('p.meaning.prompt', null, word.en)); hints.append(pinyinHint, soundHint); }
  if (front === 'sound') { face.append(h('div.listen', null, soundButton(word), h('p', null, 'What word is this?'))); hints.append(pinyinHint, reveal('Characters', () => grid(word.w))); sayWord(word); }

  const show = h('button.primary', { type: 'button', onclick: answer }, 'Show answer');
  const knowIt = () => h('button.text', { type: 'button', onclick: claim }, 'I already know this');
  below.append(show, knowIt());

  function remember() {
    const key = dayKey(Date.now());
    undo = { id: word.id, card, key, log: state.log[key] };
  }

  function claim() {
    remember();
    if (!toggleKnown(word.id)) toast("Couldn't save your progress. This device may be out of storage.");
    session(view, words, word.id);
  }

  function answer() {
    const now = Date.now();
    const kept = [...hints.querySelectorAll('.example')]; // an example already opened stays as it was
    hints.remove();
    const open = kept[0] ?? (word.zh ? h('div.hints', null, reveal('Example', () => example(word))) : null);
    face.replaceChildren(
      grid(word.w),
      h('div.said', null, h('p.pinyin.big', null, word.p), soundButton(word)),
      h('p.meaning', null, word.en),
      h('p.pos', null, word.pos),
      ...(open ? [open] : []));
    const buttons = GRADES.map((g) => h(`button.grade.${g}`, { type: 'button', onclick: () => grade(g) },
      h('span', null, LABELS[g]), h('small', null, waitLabel(schedule(card, g, now), now))));
    below.replaceChildren(h('div.grades', { role: 'group', 'aria-label': 'How well did you know it?' }, buttons), knowIt());
    keys = { ...keys, ' ': () => grade('good'), Enter: () => grade('good') };
    GRADES.forEach((g, i) => { keys[String(i + 1)] = () => grade(g); });
  }

  function grade(g) {
    const now = Date.now();
    const key = dayKey(now);
    remember();
    const t = today();
    state.cards[word.id] = schedule(card, g, now);
    state.log[key] = { fresh: t.fresh + (card ? 0 : 1), total: t.total + 1 };
    if (!save()) toast("Couldn't save your progress. This device may be out of storage.");
    session(view, words, word.id);
  }

  const goBack = () => {
    if (!undo) return;
    if (undo.card) state.cards[undo.id] = undo.card; else delete state.cards[undo.id];
    if (undo.log) state.log[undo.key] = undo.log; else delete state.log[undo.key];
    undo = null;
    save();
    session(view, words);
  };

  keys = { ' ': answer, Enter: answer, s: () => sayWord(word), p: () => pinyinHint.isConnected && pinyinHint.click(), e: () => exampleHint?.isConnected && exampleHint.click(), u: goBack, k: claim };
  view.replaceChildren(
    h('header.bar-top', null,
      h('button.text', { type: 'button', onclick: () => home(view, words) }, 'Close'),
      h('span.left', null, `${left} left${card ? '' : ', new word'}`),
      h('button.text', { type: 'button', disabled: !undo, onclick: goBack }, 'Undo')),
    h('section.card', null, face, hints),
    below);
  view.scrollTo?.(0, 0);
}
