// Checks typed quiz answers.
const MARKS = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 };

// "nǐ hǎo", "ni3 hao3" and "nihao" become the same letters, plus whichever tones were given.
function parse(text) {
  let letters = '';
  const tones = [];
  for (const c of text.toLowerCase().replace(/u:/g, 'v').normalize('NFD')) {
    if (MARKS[c]) tones.push(MARKS[c]);
    else if (c === '\u0308') letters = `${letters.slice(0, -1)}v`;
    else if (/[1-4]/.test(c)) tones.push(Number(c));
    else if (/[a-z]/.test(c)) letters += c;
  }
  return { letters, tones: tones.join('') };
}

// Returns 'right', 'tones' (sounds right, tones wrong) or 'wrong'. Tones are optional.
export function checkPinyin(word, typed) {
  const t = parse(typed);
  if (!t.letters) return 'wrong';
  let best = 'wrong';
  for (const option of word.p.split('/')) {
    const o = parse(option);
    if (o.letters !== t.letters) continue;
    // 不 and 一 change tone in context, so either tone is fine for them.
    const same = /^[不一]/.test(word.w) ? o.tones.slice(1) === t.tones.slice(1) : o.tones === t.tones;
    if (!t.tones || same) return 'right';
    best = 'tones';
  }
  return best;
}

const clean = (s) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z' ]/g, ' ').replace(/'/g, '')
  .replace(/\s+/g, ' ').trim().replace(/^(to be|to|a|an|the) (?=\S)/, '');

function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

export const meanings = (word) => word.en.replace(/\([^)]*\)/g, ' ').split(/[,;]/).map(clean).filter(Boolean);

export function checkMeaning(word, typed) {
  const t = clean(typed);
  return Boolean(t) && meanings(word).some((m) => m === t || (m.length >= 5 && oneTypo(m, t)));
}

// Grammar words have descriptions rather than translations, so typing them would be guesswork.
export const typeable = (word) => !/particle|measure word|prefix|suffix/.test(word.en);

export const overlaps = (a, b) => meanings(a).some((m) => meanings(b).includes(m));

// Words that are safe to offer as wrong answers. 会 is both "can" and "meeting", so 会议 (meeting) is never offered for either.
export function wrongChoices(word, words) {
  const same = [word, ...words.filter((w) => w.w === word.w)];
  return words.filter((w) => w.w !== word.w && !same.some((s) => overlaps(w, s)));
}

// The first three that all read differently, in both languages: 星期 and 周 are both "week", so only one is used.
export function threeDifferent(words) {
  const picked = [];
  for (const w of words) {
    if (picked.length < 3 && !picked.some((p) => p.en === w.en || p.w === w.w)) picked.push(w);
  }
  return picked;
}

const hanzi = (s) => s.normalize('NFKC').replace(/[^\p{Script=Han}]/gu, '');
// 面条 is as good as 面条儿, but 哪 is not 哪儿.
const withoutEr = (w) => (w.length > 2 && w.endsWith('儿') ? w.slice(0, -1) : w);
const isThirdPerson = (w) => /^[他她它]/.test(w);

// Returns 'right', 'wrong', 'empty' when no characters were typed, or the other word in the list that also fits.
export function checkHanzi(word, typed, words) {
  const t = hanzi(typed);
  if (!t) return 'empty';
  if (withoutEr(t) === withoutEr(word.w)) return 'right';
  const other = words.find((w) => withoutEr(w.w) === withoutEr(t));
  // 他, 她 and 它 are told apart by the prompt, so they don't stand in for each other.
  if (!other || (isThirdPerson(other.w) && isThirdPerson(word.w)) || !overlaps(other, word)) return 'wrong';
  return other;
}
