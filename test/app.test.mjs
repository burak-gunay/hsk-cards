import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { schedule, plan, nextWord, dayKey, dayStart, group } from '../app/js/srs.js';
import { checkPinyin, checkMeaning } from '../app/js/answers.js';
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
  assert.equal(deck.length, 300);
});

test('a new word is learned in two steps, then spaced out', () => {
  let c = schedule(undefined, 'good', noon);
  assert.equal(c.state, 'learning');
  c = schedule(c, 'good', c.due);
  assert.deepEqual([c.state, c.ivl], ['review', 1]);
  const seen = [c.ivl];
  for (let i = 0; i < 4; i++) { c = schedule(c, 'good', c.due); seen.push(c.ivl); }
  assert.deepEqual(seen, [1, 3, 8, 20, 50]);
});

test('harder grades never wait longer than easier ones', () => {
  for (const ivl of [1, 2, 5, 30, 200]) {
    const c = { state: 'review', ivl, ease: 1.3, lapses: 0, due: noon, last: noon - DAY };
    const due = ['again', 'hard', 'good', 'easy'].map((g) => schedule(c, g, noon).due);
    assert.deepEqual(due, [...due].sort((a, b) => a - b));
  }
});

test('a forgotten word comes back soon and keeps part of its interval', () => {
  const c = schedule({ state: 'review', ivl: 30, ease: 2.5, lapses: 0, due: noon, last: noon }, 'again', noon);
  assert.deepEqual([c.state, c.lapses, c.due - noon], ['learning', 1, 600_000]);
  assert.equal(schedule(c, 'good', c.due).ivl, 9);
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
    cards[w.id] = schedule(cards[w.id], 'good', now);
    last = w.id; now += 5000;
    assert.ok(++turns < 100);
  }
  assert.deepEqual([fresh, turns], [10, 20]);
});

test('words marked as known leave the schedule, and unmarking restores them', async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { state, toggleKnown, merge } = await import('../app/js/store.js');
  const [a, b] = deck;
  const before = schedule(schedule(undefined, 'good', noon), 'good', noon);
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

test('typed pinyin', () => {
  for (const t of ['nǐhǎo', 'ni3 hao3', 'nihao', 'Nǐ hǎo']) assert.equal(checkPinyin(word('你好'), t), 'right', t);
  assert.equal(checkPinyin(word('你好'), 'ni2hao3'), 'tones');
  assert.equal(checkPinyin(word('你好'), 'nihai'), 'wrong');
  for (const t of ['nǚér', "nǚ'ér", 'nv3er2', 'nüer']) assert.equal(checkPinyin(word('女儿'), t), 'right', t);
  for (const t of ['shei', 'shui2']) assert.equal(checkPinyin(word('谁'), t), 'right', t);
  for (const t of ['bú kèqi', 'bu4 ke4 qi5']) assert.equal(checkPinyin(word('不客气'), t), 'right', t);
  assert.equal(checkPinyin(word('爱'), ''), 'wrong');
});

test('typed meaning', () => {
  for (const t of ['love', 'to love', 'Love!']) assert.ok(checkMeaning(word('爱'), t), t);
  for (const t of ['father', 'dad']) assert.ok(checkMeaning(word('爸爸'), t), t);
  assert.ok(checkMeaning(word('医院'), 'hosptal'));
  assert.ok(checkMeaning(word('是'), 'to be'));
  assert.ok(!checkMeaning(word('茶'), 'ten'));
  assert.ok(!checkMeaning(word('爱'), ''));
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
