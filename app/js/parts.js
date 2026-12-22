// Pieces shared by the study, quiz and words screens.
import { h, zh, toast } from './dom.js';
import { state } from './store.js';
import { speak, hasVoice, hasRecording, playRecording } from './audio.js';

export function say(text) {
  speak(text, state.settings.rate);
  if (!hasVoice()) toast('No Chinese voice found. Add one in your device settings, under Accessibility > Spoken Content > Voices.');
}
export function sayWord(word) {
  if (!hasRecording(word.id)) { say(word.say ?? word.w); return; }
  playRecording(word.id, state.settings.rate).then((ok) => { if (!ok) say(word.say ?? word.w); });
}

// One practice-book square per character.
export const grid = (text) => h('div.grid', { lang: 'zh-Hans', style: `--n:${[...text].length}` }, [...text].map((c) => h('span.cell', null, c)));

// A button that is replaced by what it was hiding.
export function reveal(label, content) {
  const button = h('button.hint', { type: 'button', onclick: () => button.replaceWith(content()) }, label);
  return button;
}

// Meanings of the words in example sentences, for hovering or tapping them.
let glosses = {};
fetch('data/glosses.json').then((r) => r.json()).then((g) => { glosses = g; }).catch(() => {});
const toneless = (p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function gloss(w, p) {
  const all = glosses[w] ?? [];
  const exact = all.filter(([q]) => q === p.toLowerCase());
  const close = exact.length ? exact : all.filter(([q]) => toneless(q) === toneless(p)); // 不 and 一 change tone in sentences
  return (close.length ? close : all).map(([, en]) => en).join('; ');
}

const PUNCT = { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';' };

// The sentence and its pinyin, one span per word, linked by number. The card's own word is marked in both.
function sentenceParts(word) {
  const at = word.zh.indexOf(word.w);
  const chinese = [];
  const pinyin = [];
  let pos = 0;
  word.zt.forEach(([w, p], i) => {
    const mine = at >= 0 && pos < at + word.w.length && pos + w.length > at; // 边 inside 这边 marks the whole word
    pos += w.length;
    if (p === undefined) { chinese.push(w); pinyin.push(PUNCT[w] ?? w); return; }
    const span = (text) => h(`span.tok${mine ? '.mine' : ''}`, { 'data-i': String(i) }, text);
    chinese.push(span(w));
    pinyin.push(pinyin.length ? ' ' : '', span(p));
  });
  return { chinese, pinyin };
}

// Hovering (or tapping) a word in either line lights up both and shows its meaning.
function explain(box, word) {
  const tip = h('div.word-tip', { role: 'status', hidden: true });
  box.append(tip);
  let current = null;
  const show = (i) => {
    current = i;
    box.querySelectorAll('.tok.on').forEach((t) => t.classList.remove('on'));
    if (i === null) { tip.hidden = true; return; }
    const spans = box.querySelectorAll(`.tok[data-i="${i}"]`);
    spans.forEach((t) => t.classList.add('on'));
    const [w, p] = word.zt[i];
    // Before the answer is shown, the card's own word keeps its secret.
    const secret = box.dataset.hideOwn === 'true' && spans[0].classList.contains('mine');
    tip.replaceChildren(...(secret ? [h('span', null, "This card's word")]
      : [h('strong', { lang: 'zh-Hans' }, w), h('span.pinyin', null, p.toLowerCase()), h('span', null, gloss(w, p))]));
    tip.hidden = false;
    // Just above the Chinese word, kept inside the card.
    const anchor = spans[0].getBoundingClientRect();
    const area = box.getBoundingClientRect();
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - area.left - tip.offsetWidth / 2, 0), area.width - tip.offsetWidth);
    tip.style.left = `${left}px`;
    tip.style.top = `${anchor.top - area.top - tip.offsetHeight - 6}px`;
  };
  const at = (e) => e.target.closest?.('.tok')?.dataset.i ?? null;
  box.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') show(at(e)); });
  box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(null); });
  box.addEventListener('click', (e) => { const i = at(e); show(i === current ? null : i); });
}

// The Chinese sentence first; its pinyin and English stay covered until tapped, unless `open`.
// `hideOwn` keeps the card's own word unexplained until its answer is shown.
export function example(word, open = false, hideOwn = false) {
  const parts = word.zt?.length ? sentenceParts(word) : null;
  const at = word.zh.indexOf(word.w);
  const sentence = h('p.sentence', { lang: 'zh-Hans' },
    ...(parts ? parts.chinese : at < 0 ? [word.zh] : [word.zh.slice(0, at), h('mark', null, word.w), word.zh.slice(at + word.w.length)]));
  const pinyin = (cls) => h(cls, null, ...(parts ? parts.pinyin : [word.zp]));
  const box = h('div.example', null,
    h('div.example-row', null, sentence, h('button.sound.small', { type: 'button', 'aria-label': 'Play sentence', onclick: () => say(word.zh) }, speaker())),
    open ? [pinyin('p.pinyin'), h('p', null, word.tr)] : h('div.hints', null,
      reveal('Pinyin', () => pinyin('p.reveal.pinyin')),
      reveal('English', () => h('p.reveal', null, word.tr))));
  box.dataset.hideOwn = String(hideOwn);
  if (parts) explain(box, word);
  return box;
}

export function speaker() {
  const t = document.createElement('template');
  t.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a8 8 0 0 1 0 11"/></svg>';
  return t.content.firstChild;
}

export const soundButton = (word) => h('button.sound', { type: 'button', 'aria-label': 'Play sound', onclick: () => sayWord(word) }, speaker());
export { zh };
