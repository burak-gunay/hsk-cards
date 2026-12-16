// Sentence pinyin, built from the official syllabus rather than guessed character by character.

// Things the syllabus doesn't list as words, or where the common reading differs from its first entry.
const EXTRA = {
  小明: 'Xiǎomíng', 王: 'Wáng', 英国: 'Yīngguó', 英国人: 'Yīngguórén', 中国人: 'Zhōngguórén',
  点儿: 'diǎnr', 玩儿: 'wánr', 后边: 'hòubian', 下边: 'xiàbian', 同学们: 'tóngxuémen', 孩子们: 'háizimen',
  有时间: 'yǒu shíjiān', 女生: 'nǚshēng', 杯: 'bēi', 没: 'méi', 零下: 'língxià', 得: 'de', 了: 'le', 地: 'de', 着: 'zhe', 还: 'hái', 都: 'dōu', 只: 'zhī',
};
const PUNCT = { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';' };

export const baseWord = (w) => w.replace(/\d+$/, '');
export const mainLevel = (lv) => lv.split('（')[0];

export function makeDictionary(rows, maxLevel) {
  const dict = new Map();
  const chars = new Map();
  for (const [, lv, word, py] of rows) {
    const w = baseWord(word);
    const first = py.split('/')[0].trim().replace('’', "'");
    if (w.length === 1 && !chars.has(w)) chars.set(w, first);
    if (parseInt(mainLevel(lv), 10) <= maxLevel && !dict.has(w)) dict.set(w, first);
  }
  for (const [w, p] of Object.entries(EXTRA)) dict.set(w, p);
  return { dict, chars };
}

const TONES = ['āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ'];
const firstTone = (p) => {
  for (const c of p.toLowerCase()) {
    const t = TONES.findIndex((set) => set.includes(c));
    if (t >= 0) return t + 1;
  }
  return 0;
};

export function sentencePinyin(text, { dict, chars }) {
  const tokens = [];
  for (let i = 0; i < text.length; ) {
    if (PUNCT[text[i]]) { tokens.push({ punct: PUNCT[text[i]] }); i++; continue; }
    let w = '';
    for (let n = Math.min(6, text.length - i); n > 0; n--) {
      if (dict.has(text.slice(i, i + n))) { w = text.slice(i, i + n); break; }
    }
    if (!w && chars.has(text[i])) w = text[i];
    if (!w) throw new Error(`No pinyin for "${text[i]}" in "${text}". Add it to EXTRA in tools/pinyin.mjs.`);
    tokens.push({ w, p: dict.get(w) ?? chars.get(w) });
    i += w.length;
  }
  // 不 and 一 change tone depending on what follows, and the syllabus prints them that way (bú kèqi, yìdiǎnr).
  tokens.forEach((t, i) => {
    const next = tokens[i + 1]?.p;
    if (!next) return;
    if (t.w === '不' && firstTone(next) === 4) t.p = 'bú';
    if (t.w === '一' && tokens[i - 1]?.w !== '第' && !/^[月日]$/.test(tokens[i + 1].w)) t.p = firstTone(next) === 4 ? 'yí' : 'yì';
  });
  let out = '';
  let start = true;
  for (const t of tokens) {
    if (t.punct) { out += t.punct; if ('.?!'.includes(t.punct)) start = true; continue; }
    out += (out ? ' ' : '') + (start ? t.p[0].toUpperCase() + t.p.slice(1) : t.p);
    start = false;
  }
  return out;
}
