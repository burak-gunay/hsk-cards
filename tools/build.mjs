// Builds app/data from official/syllabus.json + content/hskN.txt, then stamps the offline cache.
// Usage: npm run build
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { baseWord, mainLevel, makeDictionary, readings, sentencePinyin, sentenceParts } from './pinyin.mjs';
import { stamp } from './stamp.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const rows = JSON.parse(read('official/syllabus.json'));

const POS = {
  动: 'verb', 名: 'noun', 形: 'adjective', 副: 'adverb', 量: 'measure word', 连: 'conjunction', 代: 'pronoun',
  介: 'preposition', 助: 'particle', 数: 'number', 后缀: 'suffix', 前缀: 'prefix', 数量: 'quantity', 叹: 'interjection', 拟声: 'sound word',
};
// Bracketed parts of speech belong to a higher level, so they are left out.
const posAtLevel = (pos) => pos.replace(/（[^）]*）/g, '').split('、').map((p) => POS[p.trim()]).filter(Boolean).join(', ');

const levels = [];
const allWords = [];
const files = readdirSync(new URL('content/', root)).filter((f) => /^hsk[\d-]+\.txt$/.test(f));
files.sort((a, b) => parseInt(a.slice(3), 10) - parseInt(b.slice(3), 10));

for (const file of files) {
  const level = file.slice(3, -4);
  const official = rows.filter((r) => mainLevel(r[1]) === level);
  const content = new Map();
  for (const line of read(`content/${file}`).split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [word, en, zh, tr, say] = line.split('|').map((s) => s.trim());
    if (content.has(word)) throw new Error(`${file}: "${word}" is listed twice`);
    content.set(word, { en, zh, tr, say });
  }
  const dictionary = makeDictionary(rows, Math.max(3, parseInt(level, 10)));
  const words = [];
  const missing = [];
  const problems = [];
  const pinyin = (text) => { try { return sentencePinyin(text, dictionary); } catch (e) { problems.push(e.message); return ''; } };
  for (const [, , word, py, pos] of official) {
    const key = [`${word} ${py}`, word, baseWord(word)].find((k) => content.has(k));
    const c = content.get(key);
    if (!c?.en) { missing.push(word); continue; }
    c.used = true;
    const out = { id: `${word}|${py}`, w: baseWord(word), p: py.replace('’', "'"), pos: posAtLevel(pos), en: c.en };
    if (c.zh) Object.assign(out, { zh: readings(c.zh).text, zp: pinyin(c.zh), tr: c.tr, zt: problems.length ? [] : sentenceParts(c.zh, dictionary) });
    if (c.say) out.say = c.say;
    words.push(out);
  }
  if (problems.length) throw new Error(`${file}:\n${problems.join('\n')}`);
  const unknown = [...content].filter(([, c]) => !c.used).map(([w]) => w);
  if (unknown.length) throw new Error(`${file}: not in the official HSK ${level} list: ${unknown.join(' ')}`);
  if (missing.length) console.warn(`HSK ${level}: ${missing.length} words have no English yet and are left out: ${missing.slice(0, 12).join(' ')}${missing.length > 12 ? ' ...' : ''}`);
  allWords.push(...words);
  writeFileSync(new URL(`app/data/hsk${level}.json`, root), `[\n${words.map((w) => JSON.stringify(w)).join(',\n')}\n]\n`);
  levels.push({ level, file: `hsk${level}.json`, count: words.length });
  console.log(`HSK ${level}: ${words.length} of ${official.length} words`);
}

// Meanings for every word in the example sentences, shown when a word is hovered or tapped.
// Words from the lists use their own meaning; the few others come from content/glosses.txt.
const glosses = {};
const addGloss = (w, p, en) => { (glosses[w] ??= []).some(([q]) => q === p) ? glosses[w].find(([q]) => q === p)[1] += `; ${en}` : glosses[w].push([p, en]); };
for (const w of allWords) addGloss(w.w, w.p.toLowerCase(), w.en);
for (const line of read('content/glosses.txt').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [w, p, en] = line.split('|').map((s) => s.trim());
  addGloss(w, p, en);
}
const noGloss = new Set();
for (const w of allWords) for (const [part, p] of w.zt ?? []) if (p !== undefined && !glosses[part]) noGloss.add(`${part}|${p.toLowerCase()}`);
if (noGloss.size) throw new Error(`Sentence words with no meaning. Add them to content/glosses.txt as word|pinyin|meaning:\n${[...noGloss].join('\n')}`);
writeFileSync(new URL('app/data/glosses.json', root), `${JSON.stringify(glosses)}\n`);

writeFileSync(new URL('app/data/levels.json', root), `${JSON.stringify(levels, null, 2)}\n`);
console.log(`Offline cache version: ${stamp()}`);
