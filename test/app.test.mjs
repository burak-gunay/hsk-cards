import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { schedule, plan, nextWord, dayKey, dayStart, group, stepsLeft, nextLabel as nextLabelFor } from '../app/js/srs.js';
import { checkPinyin, checkMeaning, checkHanzi, overlaps, wrongChoices, threeDifferent } from '../app/js/answers.js';
import { newLoop, remaining, answer, nextRound, shuffle } from '../app/js/loop.js';
import { stampedWorker } from '../tools/stamp.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const official = JSON.parse(read('official/syllabus.json'));
const levels = JSON.parse(read('app/data/levels.json'));
const deck = JSON.parse(read('app/data/hsk1.json'));
const word = (w) => deck.find((x) => x.w === w);
const noon = new Date(2026, 11, 16, 12).getTime();
const DAY = 86_400_000;

test('the official list is complete and in order', () => {
  assert.equal(official.length, 11000);
  official.forEach((r, i) => assert.equal(r[0], i + 1));
});

test('every level matches the official list, with unique ids and full content', () => {
  for (const { level, file, count } of levels) {
    const words = JSON.parse(read(`app/data/${file}`));
    const rows = official.filter((r) => r[1].split('（')[0] === level);
    const ids = new Set(rows.map((r) => `${r[2]}|${r[3]}`));
    assert.equal(words.length, count);
    assert.equal(new Set(words.map((w) => w.id)).size, count);
    for (const w of words) {
      assert.ok(ids.has(w.id), w.id);
      assert.ok(w.en && w.p, w.id);
      if (w.zh) assert.ok(w.zh.includes(w.w) && w.zp && w.tr, w.id);
    }
  }
  assert.deepEqual(levels.map((l) => [l.level, l.count]), [['1', 300], ['2', 200], ['3', 500]]);
});

const every = levels.flatMap((l) => JSON.parse(read(`app/data/${l.file}`)));

test('every word in every level has a full example and accepts its own answers', () => {
  for (const w of every) {
    assert.ok(w.zh && w.zp && w.tr, w.id);
    assert.ok(!/[{}|]/.test(w.zh + w.zp + w.tr + w.en), w.id);
    assert.match(w.zh, /[。！？]$/, w.id);
    assert.equal(checkHanzi(w, w.w, every), 'right', w.id);
    for (const p of w.p.split('/')) assert.equal(checkPinyin(w, p), 'right', w.id);
  }
});

test('words with the same characters keep their own reading', () => {
  const get = (id) => every.find((w) => w.id === id);
  assert.ok(get('过|guo').zp.includes('guo ') && get('过|guò').zp.startsWith('Guò'));
  assert.ok(get('得|děi').zp.includes('děi') && get('得|dé').zp.includes('dé') && get('还|huán').zp.includes('huán'));
  assert.notEqual(get('花1|huā').en, get('花2|huā').en);
});

test('a new word is learned in two steps, then spaced out', () => {
  let c = schedule(undefined, true, noon);
  assert.equal(c.state, 'learning');
  c = schedule(c, true, c.due);
  assert.deepEqual([c.state, c.ivl], ['review', 1]);
  const seen = [c.ivl];
  for (let i = 0; i < 4; i++) { c = schedule(c, true, c.due); seen.push(c.ivl); }
  assert.deepEqual(seen, [1, 3, 8, 20, 50]);
});

test('forgetting always brings a word back sooner than remembering', () => {
  for (const ivl of [1, 2, 5, 30, 200]) {
    const c = { state: 'review', ivl, ease: 1.3, lapses: 0, due: noon, last: noon - DAY };
    assert.ok(schedule(c, false, noon).due < schedule(c, true, noon).due);
    assert.ok(schedule(c, true, noon).ivl > ivl);
  }
});

test('a forgotten word comes back soon and keeps part of its interval', () => {
  const c = schedule({ state: 'review', ivl: 30, ease: 2.5, lapses: 0, due: noon, last: noon }, false, noon);
  assert.deepEqual([c.state, c.lapses, c.due - noon], ['learning', 1, 600_000]);
  assert.equal(schedule(c, true, c.due).ivl, 9);
});

test('the study day rolls over at 4am', () => {
  assert.equal(dayKey(new Date(2026, 11, 17, 3, 59)), '2026-12-16');
  assert.equal(dayKey(new Date(2026, 11, 17, 4)), '2026-12-17');
  assert.equal(dayStart(noon).getHours(), 4);
});

test('a full first day ends, and respects the new word limit', () => {
  const cards = {};
  let now = noon, fresh = 0, last = null, turns = 0;
  for (;;) {
    const w = nextWord(plan(deck.map((x) => ({ ...x, order: 0 })), cards, 10 - fresh, now), cards, now, last);
    if (!w) break;
    if (!cards[w.id]) fresh++;
    cards[w.id] = schedule(cards[w.id], true, now);
    last = w.id; now += 5000;
    assert.ok(++turns < 100);
  }
  assert.deepEqual([fresh, turns], [10, 20]);
});

test('words marked as known leave the schedule, and unmarking restores them', async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { state, toggleKnown, merge } = await import('../app/js/store.js');
  const [a, b] = deck;
  const before = schedule(schedule(undefined, true, noon), true, noon);
  state.cards = { [a.id]: before };
  toggleKnown(a.id); toggleKnown(b.id);
  assert.equal(group(state.cards[a.id]), 'known');
  const p = plan([a, b].map((w) => ({ ...w, order: 0 })), state.cards, 10, noon + 40 * DAY);
  assert.equal(p.learning.length + p.due.length + p.fresh.length + p.unseen, 0);
  const restored = merge({ cards: {}, log: {} }, JSON.parse(JSON.stringify({ app: 'hsk-cards', version: 1, cards: state.cards, log: {} })));
  assert.equal(restored.updated, 2);
  toggleKnown(a.id); toggleKnown(b.id);
  assert.deepEqual(state.cards, { [a.id]: before });
});

test('two open tabs never overwrite each other', async () => {
  let saved = null;
  globalThis.localStorage = { getItem: () => saved, setItem: (_, v) => { saved = v; } };
  const a = await import('../app/js/store.js?tab=a');
  const b = await import('../app/js/store.js?tab=b');
  a.change((s) => { s.cards.one = { last: 1 }; a.tally(s, 'd', { fresh: 1 }); });
  b.change((s) => { s.cards.two = { last: 2 }; b.tally(s, 'd', { fresh: 1 }); s.settings.newPerDay = 20; });
  a.change((s) => { s.cards.three = { last: 3 }; a.tally(s, 'd', { fresh: 1 }); });
  const out = JSON.parse(saved);
  assert.deepEqual(Object.keys(out.cards), ['one', 'two', 'three']);
  assert.deepEqual([out.log.d.fresh, out.settings.newPerDay], [3, 20]);
});

test('if storage is full, this session still keeps its answers', async () => {
  const old = JSON.stringify({ version: 1, cards: {}, log: {}, settings: {} });
  globalThis.localStorage = { getItem: () => old, setItem() { throw new Error('full'); } };
  const s = await import('../app/js/store.js?full');
  assert.equal(s.change((x) => { x.cards.one = { last: 1 }; }), false);
  s.sync();
  assert.ok(s.state.cards.one);
});

test('every "Got it" moves the day forward by one step', () => {
  const cards = {};
  const words = deck.slice(0, 10).map((x) => ({ ...x, order: 0 }));
  let now = noon, fresh = 0, last, left = 20;
  while (left) {
    const p = plan(words, cards, 10 - fresh, now);
    assert.equal(stepsLeft(p, cards), left--);
    const w = nextWord(p, cards, now, last);
    if (!cards[w.id]) fresh++;
    cards[w.id] = schedule(cards[w.id], true, now);
    last = w.id; now += 5000;
  }
  assert.equal(stepsLeft(plan(words, cards, 0, now), cards), 0);
});

test('typed pinyin', () => {
  for (const t of ['nǐhǎo', 'ni3 hao3', 'nihao', 'Nǐ hǎo']) assert.equal(checkPinyin(word('你好'), t), 'right', t);
  assert.equal(checkPinyin(word('你好'), 'ni2hao3'), 'tones');
  assert.equal(checkPinyin(word('你好'), 'nihai'), 'wrong');
  for (const t of ['nǚér', "nǚ'ér", 'nv3er2', 'nüer']) assert.equal(checkPinyin(word('女儿'), t), 'right', t);
  for (const t of ['shei', 'shui2']) assert.equal(checkPinyin(word('谁'), t), 'right', t);
  for (const t of ['bú kèqi', 'bu4 ke4 qi5']) assert.equal(checkPinyin(word('不客气'), t), 'right', t);
  assert.equal(checkPinyin(word('爱'), ''), 'wrong');
});

test('typed characters', () => {
  const check = (w, t) => { const r = checkHanzi(word(w), t, deck); return r.w ?? r; };
  for (const [w, t] of [['你好', '你好'], ['你好', ' 你好。'], ['面条儿', '面条'], ['面条儿', '面条儿'], ['有点儿', '有点']]) assert.equal(check(w, t), 'right', t);
  for (const [w, t] of [['商店', '店'], ['哪儿', '哪里'], ['星期日', '星期天'], ['汉语', '中文']]) assert.equal(check(w, t), t);
  for (const [w, t] of [['哪儿', '哪'], ['女儿', '女'], ['她们', '他们'], ['它', '他'], ['茶', '菜'], ['医生', '医院'], ['买', '卖']]) assert.equal(check(w, t), 'wrong', t);
  for (const t of ['ni hao', '', '。']) assert.equal(check('你好', t), 'empty');
  for (const w of deck) assert.equal(checkHanzi(w, w.w, deck), 'right');
});

test('typed meaning', () => {
  for (const t of ['love', 'to love', 'Love!']) assert.ok(checkMeaning(word('爱'), t), t);
  for (const t of ['father', 'dad']) assert.ok(checkMeaning(word('爸爸'), t), t);
  assert.ok(checkMeaning(word('医院'), 'hosptal'));
  assert.ok(checkMeaning(word('是'), 'to be'));
  assert.ok(!checkMeaning(word('茶'), 'ten'));
  assert.ok(!checkMeaning(word('爱'), ''));
});

test('a wrong choice in a quiz is never another meaning of the same characters', () => {
  const all = levels.flatMap(({ file }) => JSON.parse(read(`app/data/${file}`)));
  for (const w of all) {
    const choices = wrongChoices(w, all);
    assert.ok(choices.length >= 3, w.id);
    for (const s of all.filter((x) => x.w === w.w)) assert.ok(!choices.some((c) => c.w === w.w || overlaps(c, s)), w.id);
  }
  const twins = all.filter((w) => w.en === 'week' || w.w === '会');
  assert.equal(twins.length, 4);
  assert.equal(threeDifferent(twins).length, 2);
  const can = all.find((w) => w.w === '会' && w.en.startsWith('can'));
  assert.ok(!wrongChoices(can, all).some((c) => c.w === '会议'));
});

test('loop practice asks every studied word each round, and missed words come back', () => {
  const studied = deck.slice(0, 12);
  let loop = newLoop(), queue = shuffle(studied), last;
  for (let round = 1; round <= 3; round++) {
    assert.equal(loop.round, round);
    const missed = queue[0].id;
    const asked = [];
    while (queue.length) {
      const id = queue[0].id;
      assert.notEqual(id, last);
      asked.push(id); last = id;
      ({ queue, loop } = answer(queue, loop, !(id === missed && asked.length === 1)));
    }
    assert.equal(new Set(asked).size, 12);
    assert.equal(asked.length, 13);
    assert.equal(asked.lastIndexOf(missed), 4);
    assert.equal(remaining(studied, loop).length, 0);
    assert.deepEqual(remaining(deck.slice(0, 13), loop), [deck[12]]);
    ({ queue, loop } = nextRound(studied, loop, last));
  }
});

test('merging a backup keeps the newest result per word', async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { merge } = await import('../app/js/store.js');
  const card = (last) => ({ state: 'review', ivl: 1, ease: 2.5, lapses: 0, due: last, last });
  const out = merge({ cards: { a: card(5), b: card(5) }, log: {} }, { app: 'hsk-cards', version: 1, cards: { a: card(9), b: card(1), c: card(1), d: {} }, log: {} });
  assert.deepEqual([out.cards.a.last, out.cards.b.last, out.updated, 'd' in out.cards], [9, 5, 2, false]);
  assert.throws(() => merge({ cards: {}, log: {} }, { hello: 1 }));
});

test('the offline copy is up to date (if this fails, run npm run build)', () => {
  assert.equal(read('app/sw.js'), stampedWorker().src);
});

test('the harder loop checks missed words twice and rests words known fast', async () => {
  const { newHardLoop, answerHard, nextHardRound, remaining } = await import('../app/js/loop.js');
  const studied = deck.slice(0, 6);
  let loop = newHardLoop(), queue = [...studied];
  const asked = [];
  while (queue.length) {
    const w = queue[0];
    asked.push(w.id);
    const right = !(w === studied[1] && asked.filter((x) => x === w.id).length === 1);
    ({ queue, loop } = answerHard(queue, loop, right, w === studied[0] ? 1000 : 9000));
  }
  assert.equal(asked.filter((x) => x === studied[1].id).length, 3); // missed, right, right again
  assert.equal(remaining(studied, loop).length, 0);
  ({ queue, loop } = nextHardRound(studied, loop));
  assert.equal(queue.length, 6); // one quick answer is not enough to rest
  while (queue.length) ({ queue, loop } = answerHard(queue, loop, true, queue[0] === studied[0] ? 1000 : 9000));
  ({ queue, loop } = nextHardRound(studied, loop));
  assert.deepEqual(loop.skip, [studied[0].id]);
  assert.equal(queue.length, 5);
  assert.ok(!queue.includes(studied[0]));
  assert.equal(remaining(studied, loop).length, 5);
  while (queue.length) ({ queue, loop } = answerHard(queue, loop, true, 9000));
  ({ queue, loop } = nextHardRound(studied, loop));
  assert.equal(queue.length, 6); // back after resting one round
});

test('harder wrong choices look or sound alike, and are never also right', async () => {
  const { harderChoices } = await import('../app/js/alike.js');
  const { overlaps } = await import('../app/js/answers.js');
  for (const word of deck) {
    const c = harderChoices(word, deck);
    assert.equal(c.length, 3, word.id);
    assert.equal(new Set([word.en, ...c.map((x) => x.en)]).size, 4, word.id);
    assert.ok(c.every((x) => x.w !== word.w && !overlaps(x, word)), word.id);
  }
  const big = deck.find((w) => w.w === '大');
  assert.ok(harderChoices(big, deck).some((x) => /[太天夫]/.test(x.w)));
});

test('rush mode: no gap over a week, and a missed word comes back daily for three days', () => {
  let c = schedule(schedule(undefined, true, noon, true), true, noon, true);
  const gaps = [c.gap ?? c.ivl], ivls = [c.ivl];
  for (let i = 0; i < 5; i++) { c = schedule(c, true, c.due, true); gaps.push(c.gap ?? c.ivl); ivls.push(c.ivl); }
  assert.deepEqual(gaps, [1, 3, 7, 7, 7, 7]);
  assert.deepEqual(ivls.slice(0, 5), [1, 3, 8, 20, 50]); // memory strength grows as usual
  assert.equal(group(c), 'learned');

  c = schedule({ state: 'review', ivl: 20, ease: 2.5, lapses: 0, due: noon, last: noon - 20 * DAY }, false, noon, true);
  c = schedule(c, true, c.due, true); // relearned the same day
  const days = [];
  for (let i = 0; i < 4; i++) { days.push([c.gap ?? c.ivl, c.daily ?? 0]); c = schedule(c, true, c.due, true); }
  assert.deepEqual(days, [[1, 3], [1, 2], [1, 1], [6, 0]]);
  assert.equal(nextLabelFor(schedule({ state: 'review', ivl: 30, ease: 2.5, lapses: 0, due: noon, last: noon }, true, noon, true)), 'Next: in 7 days');
});

test('turning rush mode on brings forward words due later than a week', () => {
  const w = { ...deck[0], order: 0 };
  const cards = { [w.id]: { state: 'review', ivl: 40, ease: 2.5, lapses: 0, due: noon + 32 * DAY, last: noon - 8 * DAY } };
  assert.equal(plan([w], cards, 0, noon).due.length, 0);
  assert.equal(plan([w], cards, 0, noon, true).due.length, 1);
});

test('loading a backup adds its deck to the one here, and old backups without a deck still load', async () => {
  const { merge } = await import('../app/js/store.js');
  const base = { app: 'hsk-cards', version: 1, cards: {}, log: {} };
  const here = { cards: {}, log: {}, deck: ['a', 'b'] };
  assert.deepEqual(merge(here, { ...base, deck: ['b', 'c', 7] }).deck, ['a', 'b', 'c']);
  assert.deepEqual(merge(here, base).deck, ['a', 'b']);
});
