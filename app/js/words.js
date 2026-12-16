import { h, zh, toast, show as render } from './dom.js';
import { state, toggleKnown } from './store.js';
import { group } from './srs.js';
import { example, reveal, soundButton } from './parts.js';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f' ]/g, '').toLowerCase();
const STATUS = { new: 'Not started', learning: 'Learning', learned: 'Learned', known: 'Marked as known' };
const FILTERS = [['All', null], ['New', ['new']], ['Learning', ['learning']], ['Known', ['learned', 'known']]];

export function home(view, words) {
  let query = '';
  let groups = null;
  const none = h('p.empty', { hidden: true }, 'No words here.');
  const rows = words.map((w) => {
    const body = h('div.word-body');
    const statusLine = h('p.pos');
    const details = h('details', { ontoggle: () => {
      body.replaceChildren(...(details.open ? [
        h('div.hints', null,
          reveal('Pinyin', () => h('p.reveal.pinyin', null, w.p)),
          reveal('Meaning', () => h('p.reveal', null, w.en)),
          w.zh ? reveal('Example', () => example(w)) : null,
          soundButton(w)),
        statusLine] : []));
    } }, h('summary', null, zh(w.w)), body);
    const tick = h('button.tick', { type: 'button', 'aria-label': `I know ${w.w}`, onclick: () => {
      if (!toggleKnown(w.id)) toast("Couldn't save your progress. This device may be out of storage.");
      refresh();
    } });
    const refresh = () => {
      const g = group(state.cards[w.id]);
      tick.setAttribute('aria-pressed', String(g === 'known'));
      statusLine.textContent = [w.pos, STATUS[g]].filter(Boolean).join(', ');
    };
    refresh();
    return { id: w.id, el: h('li', null, details, tick), text: plain(`${w.w} ${w.p} ${w.en}`) };
  });

  // Runs on search and filter only, so a word you tick stays put and can be unticked.
  const apply = () => {
    let shown = 0;
    for (const r of rows) {
      const hit = r.text.includes(query) && (!groups || groups.includes(group(state.cards[r.id])));
      r.el.hidden = !hit;
      shown += hit;
    }
    none.hidden = shown > 0;
  };
  const filters = FILTERS.map(([label, value]) => h('button', { type: 'button', 'aria-pressed': String(value === null), onclick: (e) => {
    groups = value;
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    apply();
  } }, label));

  render(view,
    h('header.top', null, h('h1', null, 'Words'), h('p', null, 'Tick the words you already know and they won\'t come up in Study. Untick one to bring it back.')),
    h('input.search', { type: 'search', placeholder: 'Chinese, pinyin or English', 'aria-label': 'Search words', oninput: (e) => { query = plain(e.target.value.trim()); apply(); }, autocapitalize: 'off', autocorrect: 'off' }),
    h('div.segments.four', { role: 'group', 'aria-label': 'Show' }, filters),
    h('ul.words', null, rows.map((r) => r.el)), none);
}
