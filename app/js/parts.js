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

// The Chinese sentence first; its pinyin and English stay covered until tapped, unless `open`.
export function example(word, open = false) {
  const at = word.zh.indexOf(word.w);
  const sentence = h('p.sentence', { lang: 'zh-Hans' },
    ...(at < 0 ? [word.zh] : [word.zh.slice(0, at), h('mark', null, word.w), word.zh.slice(at + word.w.length)]));
  return h('div.example', null,
    h('div.example-row', null, sentence, h('button.sound.small', { type: 'button', 'aria-label': 'Play sentence', onclick: () => say(word.zh) }, speaker())),
    open ? [h('p.pinyin', null, word.zp), h('p', null, word.tr)] : h('div.hints', null,
      reveal('Pinyin', () => h('p.reveal.pinyin', null, word.zp)),
      reveal('English', () => h('p.reveal', null, word.tr))));
}

export function speaker() {
  const t = document.createElement('template');
  t.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a8 8 0 0 1 0 11"/></svg>';
  return t.content.firstChild;
}

export const soundButton = (word) => h('button.sound', { type: 'button', 'aria-label': 'Play sound', onclick: () => sayWord(word) }, speaker());
export { zh };
