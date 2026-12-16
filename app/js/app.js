import { h, show as render } from './dom.js';
import { state, sync, change } from './store.js';
import * as study from './study.js';
import * as quiz from './quiz.js';
import * as words from './words.js';
import * as settings from './settings.js';

const view = document.getElementById('view');
let levels = [];
let deck = [];

const json = async (path) => {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
};

async function loadDeck() {
  const on = levels.filter((l) => state.settings.levels.includes(l.level));
  const lists = await Promise.all(on.map((l) => json(`data/${l.file}`)));
  deck = lists.flatMap((list, order) => list.map((w) => ({ ...w, order, level: on[order].level })));
}

function route() {
  const tab = ['study', 'quiz', 'words', 'settings'].find((t) => location.hash === `#${t}`) ?? 'study';
  for (const a of document.querySelectorAll('#tabs a')) {
    if (a.hash === `#${tab}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  study.stop();
  window.speechSynthesis?.cancel();
  if (tab === 'study') study.home(view, deck);
  if (tab === 'quiz') quiz.home(view, deck);
  if (tab === 'words') words.home(view, deck);
  if (tab === 'settings') settings.home(view, levels, loadDeck);
  window.scrollTo(0, 0);
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.target.closest('input, select, textarea')) return;
  // Space and Enter keep their normal job on a focused control.
  if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('button, a, summary')) return;
  if (study.onKey(e.key) !== undefined || e.key === ' ') e.preventDefault();
});
window.addEventListener('hashchange', route);
// Left open overnight, the Today screen should show the new day's words.
document.addEventListener('visibilitychange', () => { if (!document.hidden && view.querySelector('.today')) route(); });

// Another tab saved something. Leave a card or quiz in progress alone; it checks again when answered.
window.addEventListener('storage', () => {
  sync();
  if (deck.length && !view.querySelector('.bar-top')) route();
});

try {
  levels = await json('data/levels.json');
  const known = state.settings.levels.filter((x) => levels.some((l) => l.level === x));
  if (!known.length) change((s) => { s.settings.levels = [levels[0].level]; });
  await loadDeck();
  route();
  navigator.storage?.persist?.();
} catch (e) {
  console.error(e);
  render(view, h('section.today', null, h('h2', null, "The word list didn't load"), h('p', null, 'Check your connection, then try again.'),
    h('button.primary', { type: 'button', onclick: () => location.reload() }, 'Try again')));
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline copy unavailable:', e));
