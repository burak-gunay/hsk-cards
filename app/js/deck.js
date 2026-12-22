// "My deck": the words picked by hand for the quizzes and loops. Saved as a list of word ids.
import { h, zh, toast, show as render } from './dom.js';
import { state, change } from './store.js';
import { plain } from './words.js';

// Picked words from the levels that are switched on. Picks from other levels are kept for later.
export const deckWords = (words) => {
  const picked = new Set(state.deck);
  return words.filter((w) => picked.has(w.id));
};

// Forgotten at least once after being learned, or being repeated daily in rush mode.
const missed = (id) => {
  const card = state.cards[id]?.state === 'known' ? state.cards[id].prev : state.cards[id];
  return Boolean(card && (card.lapses > 0 || card.daily > 0));
};
const FILTERS = [
  ['All', () => true, 'No words match.'],
  ['Studied', (id) => Boolean(state.cards[id]), 'No studied words here yet.'],
  ['Missed', missed, 'No missed words here. Words you forget in Study show up under Missed.'],
  ['Picked', (id) => state.deck.includes(id), 'Nothing picked here yet.'],
];

export function choose(view, words, close) {
  let query = '';
  let filter = FILTERS[0];
  const count = h('span.left', { role: 'status' });
  const none = h('p.empty', { hidden: true });
  const save = (edit) => {
    if (!change((s) => { s.deck = [...new Set(edit(s.deck))]; })) toast("Couldn't save your deck. This device may be out of storage.");
    refresh();
  };

  const rows = words.map((w) => {
    const box = h('input', { type: 'checkbox', onchange: () => save((d) => (box.checked ? [...d, w.id] : d.filter((id) => id !== w.id))) });
    return { id: w.id, box, text: plain(`${w.w} ${w.p} ${w.en}`),
      el: h('li', null, h('label.pick', null, box, zh(w.w, 'strong'), h('span', null, h('span.pinyin', null, w.p), ` ${w.en}`))) };
  });
  const addAll = h('button.text', { type: 'button', onclick: () => { const ids = rows.filter((r) => !r.el.hidden).map((r) => r.id); save((d) => [...d, ...ids]); } });
  const clear = h('button.text.danger', { type: 'button', onclick: () => { if (confirm('Remove every word from your deck? Your study progress stays.')) save(() => []); } }, 'Clear deck');

  function refresh() {
    const picked = new Set(state.deck);
    rows.forEach((r) => { r.box.checked = picked.has(r.id); });
    const n = deckWords(words).length;
    count.textContent = `${n} picked`;
    clear.disabled = !state.deck.length;
    const shown = rows.filter((r) => !r.el.hidden);
    addAll.textContent = `Add all ${shown.length} shown`;
    addAll.disabled = shown.every((r) => picked.has(r.id));
  }
  // Runs on search and filter only, so a word you untick under Picked stays put.
  function apply() {
    let shown = 0;
    for (const r of rows) {
      const hit = r.text.includes(query) && filter[1](r.id);
      r.el.hidden = !hit;
      shown += hit;
    }
    none.textContent = filter[2];
    none.hidden = shown > 0;
    refresh();
  }
  const filters = FILTERS.map((f) => h('button', { type: 'button', 'aria-pressed': String(f === filter), onclick: (e) => {
    filter = f;
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    apply();
  } }, f[0]));

  render(view,
    h('header.bar-top.stay', null, h('button.text', { type: 'button', onclick: close }, 'Done'), count, h('span')),
    h('header.top', null, h('h1', null, 'My deck'), h('p', null, 'Tick the words you want to practise. They don\'t need to be studied first.')),
    h('input.search', { type: 'search', placeholder: 'Chinese, pinyin or English', 'aria-label': 'Search words', oninput: (e) => { query = plain(e.target.value.trim()); apply(); }, autocapitalize: 'off', autocorrect: 'off' }),
    h('div.segments.four', { role: 'group', 'aria-label': 'Show' }, filters),
    h('div.deck-actions', null, addAll, clear),
    h('ul.list', null, rows.map((r) => r.el)), none);
  apply();
  window.scrollTo(0, 0);
}
