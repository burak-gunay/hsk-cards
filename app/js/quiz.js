import { h, zh, show as render } from './dom.js';
import { state } from './store.js';
import { checkPinyin, checkMeaning, checkHanzi, typeable, overlaps } from './answers.js';
import { grid, soundButton, sayWord } from './parts.js';

const LENGTH = 10;
const KINDS = [
  { id: 'meaning-pinyin', name: 'Pick the meaning', note: 'See characters and pinyin, choose the English' },
  { id: 'meaning', name: 'Pick the meaning, no pinyin', note: 'See only characters, choose the English' },
  { id: 'hanzi', name: 'Pick the characters', note: 'See English, choose the Chinese' },
  { id: 'listen', name: 'Listen and pick', note: 'Hear a word, choose the characters' },
  { id: 'type-pinyin', name: 'Type the pinyin', note: 'Tones are optional: ni hao, ni3 hao3 or nǐ hǎo' },
  { id: 'type-hanzi', name: 'Type the characters', note: 'See English, type Chinese. Needs a Chinese keyboard' },
  { id: 'type-meaning', name: 'Type the meaning', note: 'Any listed meaning counts' },
];
let everyWord = false;

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function home(view, words) {
  const studied = words.filter((w) => state.cards[w.id]);
  const enough = studied.length >= LENGTH;
  const pool = everyWord || !enough ? words : studied;
  const choice = (label, value) => h('button', { type: 'button', 'aria-pressed': String((pool === words) === value), disabled: !value && !enough,
    onclick: () => { everyWord = value; home(view, words); } }, label);
  render(view,
    h('header.top', null, h('h1', null, 'Quiz'), h('p', null, 'Ten quick questions. Quizzes are practice and don\'t change your review schedule.')),
    h('div.segments', { role: 'group', 'aria-label': 'Words to quiz' },
      choice(enough ? `Studied (${studied.length})` : 'Studied (needs 10)', false), choice(`All (${words.length})`, true)),
    h('ul.list', null, KINDS.map((k) => h('li', null,
      h('button.row', { type: 'button', onclick: () => run(view, words, pool, k) }, h('strong', null, k.name), h('span', null, k.note))))));
}

function run(view, words, pool, kind) {
  const usable = kind.id === 'type-meaning' ? pool.filter(typeable) : pool;
  const questions = shuffle(usable).slice(0, LENGTH);
  const results = [];

  const distractors = (word) => {
    const ok = words.filter((w) => w.id !== word.id && w.w !== word.w && !overlaps(w, word) && !(kind.id === 'listen' && w.p === word.p));
    // Wrong answers of the same type and length are harder to rule out.
    const close = shuffle(ok).sort((a, b) => Number(b.pos === word.pos) + Number(b.w.length === word.w.length) - Number(a.pos === word.pos) - Number(a.w.length === word.w.length));
    return close.slice(0, 3);
  };

  function ask(i) {
    if (i === questions.length) { finish(); return; }
    const word = questions[i];
    const typing = kind.id.startsWith('type');
    const prompt = kind.id === 'type-hanzi' ? h('div.listen.prompted', null, h('p.meaning.prompt', null, word.en), soundButton(word))
      : kind.id === 'hanzi' ? h('p.meaning.prompt', null, word.en)
      : kind.id === 'listen' ? h('div.listen', null, soundButton(word))
      : kind.id === 'meaning-pinyin' ? [grid(word.w), h('div.said', null, h('p.pinyin.big', null, word.p), soundButton(word))] : grid(word.w);
    const below = h('div.below');
    const section = h('section.card', null, h('div.face', null, prompt));

    const done = (right, note) => {
      results[i] = right;
      const next = h('button.primary', { type: 'button', onclick: () => ask(i + 1) }, i + 1 === questions.length ? 'See results' : 'Next');
      const verdict = h(`div.verdict.${right ? 'right' : 'wrong'}`, { role: 'status' },
        h('strong', null, right ? 'Correct' : 'Not quite'),
        note ? h('p', null, note) : null,
        h('p', null, zh(word.w), ` ${word.p}`), h('p', null, word.en));
      const override = typing && !right
        ? h('button.text', { type: 'button', onclick: () => { results[i] = true; ask(i + 1); } }, 'I was right') : null;
      below.append(verdict, next, ...(override ? [override] : []));
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    };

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
        h('header.bar-top', null, h('button.text', { type: 'button', onclick: () => home(view, words) }, 'Close'), h('span.left', null, `${i + 1} of ${questions.length}`), h('span')),
        section, below);
    }
  }

  function finish() {
    const missed = questions.filter((_, i) => !results[i]);
    render(view,
      h('header.top', null, h('h1', null, `${questions.length - missed.length} of ${questions.length} correct`)),
      missed.length ? h('section', null, h('h2', null, 'Words to look at again'),
        h('ul.missed', null, missed.map((w) => h('li', null, zh(w.w, 'strong'), h('span', null, h('em', null, w.p), ` ${w.en}`))))) : null,
      h('div.below', null,
        h('button.primary', { type: 'button', onclick: () => run(view, words, pool, kind) }, 'Another ten'),
        h('button.text', { type: 'button', onclick: () => home(view, words) }, 'All quizzes')));
  }

  ask(0);
}
