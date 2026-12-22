import { h, zh, show as render } from './dom.js';
import { state, change } from './store.js';
import { shuffle, remaining, answer, nextRound, answerHard, nextHardRound } from './loop.js';
import { harderChoices } from './alike.js';
import { checkPinyin, checkMeaning, checkHanzi, typeable, wrongChoices, threeDifferent } from './answers.js';
import { play, confetti, celebrate } from './fanfare.js';
import { deckWords, choose } from './deck.js';
import { grid, soundButton, sayWord } from './parts.js';

const LENGTH = 10;
const KINDS = [
  { id: 'meaning-pinyin', hsk1: true, name: 'Pick the meaning', note: 'See characters and pinyin, choose the English' },
  { id: 'meaning', name: 'Pick the meaning, no pinyin', note: 'See only characters, choose the English' },
  { id: 'hanzi', name: 'Pick the characters', note: 'See English, choose the Chinese' },
  { id: 'listen', hsk1: true, name: 'Listen and pick', note: 'Hear a word, choose the characters' },
  { id: 'type-pinyin', name: 'Type the pinyin', note: 'Tones are optional: ni hao, ni3 hao3 or nǐ hǎo' },
  { id: 'type-hanzi', name: 'Type the characters', note: 'See English, type Chinese. Needs a Chinese keyboard' },
  { id: 'type-meaning', name: 'Type the meaning', note: 'Any listed meaning counts' },
];
const badge = () => h('span.badge', null, 'HSK 1 exam');
let streak = 0; // right answers in a row since this quiz was opened

export function home(view, words) {
  const studied = words.filter((w) => state.cards[w.id]);
  const enough = studied.length >= LENGTH;
  const deck = deckWords(words);
  const pick = (key, value) => { change((s) => { s.settings[key] = value; }); home(view, words); };
  const option = (key, now, value, label, disabled = false) => h('button', { type: 'button', 'aria-pressed': String(now === value), disabled, onclick: () => pick(key, value) }, label);
  const chooseWords = () => choose(view, words, () => {
    // Words were just picked, so practise those.
    const from = deckWords(words).length ? 'deck' : 'studied';
    change((s) => { s.settings.loopFrom = from; s.settings.quizFrom = from; });
    home(view, words);
    window.scrollTo(0, 0);
  });

  const loopFrom = state.settings.loopFrom;
  const looped = loopFrom === 'deck' ? deck : studied;
  let quizFrom = state.settings.quizFrom;
  if ((quizFrom === 'deck' && !deck.length) || (quizFrom === 'studied' && !enough)) quizFrom = enough ? 'studied' : 'all';
  const pool = { studied, deck, all: words }[quizFrom];
  render(view,
    h('header.top', null, h('h1', null, 'Quiz'), h('p', null, 'Quizzes are practice and don\'t change your review schedule.'),
      h('p.hsk1-note', null, badge(), ' The HSK 1 exam is listening and reading only, with pinyin printed, so these match it best. The others train recall, which you\'ll need for HSK 3 writing and for speaking.')),
    h('section.loop', null, h('h2', null, 'Words on loop'),
      h('div.segments', { role: 'group', 'aria-label': 'Words to loop' },
        option('loopFrom', loopFrom, 'studied', `Studied (${studied.length})`), option('loopFrom', loopFrom, 'deck', `My deck (${deck.length})`)),
      loopFrom === 'deck' ? h('div.loop-kind', null,
        deck.length ? null : h('p', null, 'Pick the words you want to practise, then go round and round just those.'),
        h(`button.${deck.length ? 'secondary' : 'primary'}`, { type: 'button', onclick: chooseWords }, deck.length ? 'Change words' : 'Choose words'))
        : studied.length ? null : h('p', null, 'Every word you have studied, round after round. Study a few words first.'),
      (looped.length || loopFrom === 'studied') && LOOPS.map((l) => h('div.loop-kind', null, h('h3', null, l.name, l.hsk1 ? badge() : null), h('p', null, looped.length ? loopNote(looped, l, loopFrom) : l.note),
        h('button.primary', { type: 'button', disabled: !looped.length, onclick: () => runLoop(view, words, l, loopFrom) },
          remaining(looped, state[l.keys[loopFrom]]).length < looped.length || state[l.keys[loopFrom]].round > 1 ? 'Continue' : 'Start')))),
    h('h2', null, 'Ten questions'),
    h('div.segments.three', { role: 'group', 'aria-label': 'Words to quiz' },
      option('quizFrom', quizFrom, 'studied', enough ? `Studied (${studied.length})` : 'Studied (needs 10)', !enough),
      deck.length ? option('quizFrom', quizFrom, 'deck', `My deck (${deck.length})`) : h('button', { type: 'button', 'aria-pressed': 'false', onclick: chooseWords }, 'My deck'),
      option('quizFrom', quizFrom, 'all', `All (${words.length})`)),
    h('ul.list', null, KINDS.map((k) => h('li', null,
      h('button.row', { type: 'button', disabled: !usable(pool, k).length, onclick: () => run(view, words, pool, k) }, h('strong', null, k.name, k.hsk1 ? badge() : null), h('span', null, k.note))))));
}

// Shows one question. `answered` runs once the answer is in (again if a typed answer is overruled), `next` when moving on.
function question(view, words, kind, word, { count, side = '', nextLabel, answered, next, hard = false }) {
  const shown = Date.now();
  const distractors = (word) => {
    if (hard) return harderChoices(word, words);
    const ok = wrongChoices(word, words).filter((w) => !(kind.id === 'listen' && w.p === word.p));
    // Wrong answers of the same type and length are harder to rule out.
    const close = shuffle(ok).sort((a, b) => Number(b.pos === word.pos) + Number(b.w.length === word.w.length) - Number(a.pos === word.pos) - Number(a.w.length === word.w.length));
    return threeDifferent(close);
  };

  const typing = kind.id.startsWith('type');
  const prompt = kind.id === 'type-hanzi' ? h('div.listen.prompted', null, h('p.meaning.prompt', null, word.en), soundButton(word))
    : kind.id === 'hanzi' ? h('p.meaning.prompt', null, word.en)
    : kind.id === 'listen' ? h('div.listen', null, soundButton(word))
    : kind.id === 'meaning-pinyin' ? [grid(word.w), h('div.said', null, h('p.pinyin.big', null, word.p), soundButton(word))] : grid(word.w);
  const below = h('div.below');
  const section = h('section.card', null, h('div.face', null, prompt));

  const done = (right, note) => {
    const before = streak;
    const roundOver = answered(right, Date.now() - shown) === 'round over';
    cheer(right, roundOver);
    const go = h('button.primary', { type: 'button', onclick: next }, typeof nextLabel === 'function' ? nextLabel() : nextLabel);
    const verdict = h(`div.verdict.${right ? 'right' : 'wrong'}`, { role: 'status' },
      h('strong', null, right ? 'Correct ' : 'Not quite', streak >= 3 ? h('span.streak', null, `${streak} in a row`) : null),
      note ? h('p', null, note) : null,
      h('p', null, zh(word.w), ` ${word.p}`), h('p', null, word.en));
    const override = typing && !right
      ? h('button.text', { type: 'button', onclick: () => { streak = before; answered(true); cheer(true); next(); } }, 'I was right') : null;
    below.append(verdict, go, ...(override ? [override] : []));
    go.focus({ preventScroll: true });
    go.scrollIntoView({ block: 'nearest' });
  };

  // A chime for every answer, and confetti for every fifth right one in a row.
  function cheer(right, roundOver) {
    streak = right ? streak + 1 : 0;
    if (roundOver) { celebrate(); return; }
    play(right ? 'right' : 'wrong', streak);
    if (streak && streak % 5 === 0) confetti(24);
  }

  if (typing) {
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
      'aria-label': kind.name, placeholder: { 'type-pinyin': 'Pinyin', 'type-hanzi': 'Chinese characters' }[kind.id] ?? 'English meaning',
      lang: kind.id === 'type-hanzi' ? 'zh-Hans' : 'en',
      // With a Chinese keyboard, Enter first picks a character. That press must not submit the answer.
      onkeydown: (e) => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); } });
    const tip = h('p.note', { role: 'status', hidden: true }, 'Switch to your Chinese keyboard and type the characters.');
    const submit = h('button.primary', { type: 'submit' }, 'Check');
    const form = h('form.answer', { onsubmit: (e) => {
      e.preventDefault();
      if (!input.value.trim() || input.readOnly) return;
      const typed = kind.id === 'type-hanzi' ? checkHanzi(word, input.value, words) : null;
      if (typed === 'empty') { tip.hidden = false; return; }
      tip.remove();
      input.readOnly = true;
      submit.remove();
      if (kind.id === 'type-pinyin') {
        const r = checkPinyin(word, input.value);
        done(r === 'right', r === 'tones' ? 'Right sounds, but check the tones.' : null);
      } else if (typed) {
        done(typed !== 'wrong', typed.w ? `${typed.w} works too. This card was:` : null);
      } else done(checkMeaning(word, input.value));
    } }, input, tip, submit);
    below.append(form);
    paint();
    input.focus();
  } else {
    const english = kind.id.startsWith('meaning');
    const options = shuffle([word, ...distractors(word)]);
    const buttons = options.map((o) => h('button.option', { type: 'button', onclick: () => {
      buttons.forEach((b, n) => { b.disabled = true; if (options[n] === word) b.classList.add('right'); });
      if (o !== word) buttons[options.indexOf(o)].classList.add('wrong');
      done(o === word);
    } }, english ? o.en : zh(o.w)));
    below.append(h(`div.options${english ? '' : '.hanzi'}`, null, buttons));
    paint();
    if (kind.id === 'listen') sayWord(word);
  }

  function paint() {
    render(view,
      h('header.bar-top', null, h('button.text', { type: 'button', onclick: () => home(view, words) }, 'Close'), h('span.left', null, count), h('span.left.side', null, side)),
      section, below);
  }
}

const LOOPS = [
  { keys: { studied: 'loop', deck: 'deckLoop' }, hsk1: true, name: 'Easier: pick the meaning', note: 'See characters and pinyin, choose the English. Missed words come back.',
    kind: KINDS[0], answer: (q, l, right) => answer(q, l, right), nextRound },
  { keys: { studied: 'recall', deck: 'deckRecall' }, name: 'Harder: pick the characters', note: 'See English, choose from look-alike and sound-alike characters. Missed words need two right answers; ones you know fast sit out a round.',
    kind: KINDS[2], hard: true, answer: answerHard, nextRound: nextHardRound },
];

// Words in this round: every looped word except those sitting it out.
const inRound = (studied, loop) => studied.filter((w) => !(loop.skip ?? []).includes(w.id)).length;

const loopNote = (studied, l, from) => {
  const loop = state[l.keys[from]];
  const left = remaining(studied, loop).length;
  const total = inRound(studied, loop);
  const resting = studied.length - total;
  return left === total && loop.round === 1 ? `${studied.length} ${studied.length === 1 ? 'word' : 'words'}. ${l.note}`
    : `Round ${loop.round}: ${total - left} of ${total} words done.${resting ? ` ${resting} you know well ${resting === 1 ? 'is' : 'are'} sitting this one out.` : ''}`;
};

function runLoop(view, words, l, from) {
  streak = 0;
  const key = l.keys[from];
  const mine = () => (from === 'deck' ? deckWords(words) : words.filter((w) => state.cards[w.id]));
  let queue = [];

  function ask(lastId) {
    const studied = mine();
    if (!studied.length) { home(view, words); return; }
    if (!queue.length) queue = shuffle(remaining(studied, state[key]));
    if (!queue.length) change((s) => { const r = l.nextRound(studied, s[key], lastId); queue = r.queue; s[key] = r.loop; });
    const word = queue[0];
    const loop = state[key];
    const total = inRound(studied, loop);
    question(view, words, l.kind, word, {
      hard: l.hard,
      count: `${Math.min(total, total - remaining(studied, loop).length + 1)} of ${total}`, side: `Round ${loop.round}`,
      nextLabel: () => (remaining(mine(), state[key]).length ? 'Next' : `Start round ${state[key].round + 1}`),
      answered: (right, ms) => {
        change((s) => { const r = l.answer(queue, s[key], right, ms); queue = r.queue; s[key] = r.loop; });
        // With only a few words, a fanfare every round would be too much.
        return studied.length >= 5 && !remaining(mine(), state[key]).length ? 'round over' : null;
      },
      next: () => ask(word.id),
    });
  }
  ask();
}

const usable = (pool, kind) => (kind.id === 'type-meaning' ? pool.filter(typeable) : pool);

function run(view, words, pool, kind) {
  const questions = shuffle(usable(pool, kind)).slice(0, LENGTH);
  const results = [];
  streak = 0;

  function ask(i) {
    if (i === questions.length) { finish(); return; }
    question(view, words, kind, questions[i], {
      count: `${i + 1} of ${questions.length}`, nextLabel: i + 1 === questions.length ? 'See results' : 'Next',
      answered: (right) => { results[i] = right; }, next: () => ask(i + 1),
    });
  }

  function finish() {
    const missed = questions.filter((_, i) => !results[i]);
    const score = questions.length - missed.length;
    const praise = !missed.length ? 'Perfect! Every one right.' : score >= questions.length * 0.8 ? 'Great work.' : 'Good practice. The missed ones are below.';
    render(view,
      h('header.top', null, h('h1', null, `${score} of ${questions.length} correct`), h('p', null, praise)),
      missed.length ? h('section', null, h('h2', null, 'Words to look at again'),
        h('ul.missed', null, missed.map((w) => h('li', null, zh(w.w, 'strong'), h('span', null, h('em', null, w.p), ` ${w.en}`))))) : null,
      h('div.below', null,
        h('button.primary', { type: 'button', onclick: () => run(view, words, pool, kind) }, 'Another ten'),
        h('button.text', { type: 'button', onclick: () => home(view, words) }, 'All quizzes')));
    if (score >= questions.length * 0.8) celebrate(); else play('done');
  }

  ask(0);
}
