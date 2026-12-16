// Uses the Chinese voice built into the device, so it works offline and ships no audio files.
const synth = window.speechSynthesis;
let voice = null;

function pick() {
  const zh = (synth?.getVoices() ?? []).filter((v) => /^zh[-_](CN|Hans)/i.test(v.lang) || /^cmn/i.test(v.lang));
  const score = (v) => (/premium|enhanced/i.test(v.name + v.voiceURI) ? 4 : 0) + (/tingting|ting-ting|lili|yue/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);
  voice = zh.sort((a, b) => score(b) - score(a))[0] ?? null;
}
pick();
synth?.addEventListener?.('voiceschanged', pick);

export const hasVoice = () => { if (!voice) pick(); return Boolean(voice); };

export function speak(text, rate) {
  if (!synth) return false;
  if (!voice) pick();
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  if (voice) u.voice = voice;
  u.rate = rate;
  synth.speak(u);
  return Boolean(voice);
}
