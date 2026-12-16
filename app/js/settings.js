import { h, toast, show as render } from './dom.js';
import { state, save, reset, backup, merge } from './store.js';
import { dayKey } from './srs.js';
import { say } from './parts.js';

export function home(view, levels, reload) {
  const s = state.settings;
  const set = (k, v) => { s[k] = v; save(); };
  const select = (label, key, options, note) => h('label.field', null, h('span', null, label, note ? h('small', null, note) : null),
    h('select', { onchange: (e) => { const raw = e.target.value; set(key, typeof s[key] === 'number' ? Number(raw) : raw); if (key === 'rate') say('你好'); } },
      options.map(([v, t]) => h('option', { value: String(v), selected: s[key] === v }, t))));

  const offline = h('p.note', null, 'Checking offline copy...');
  offlineStatus().then((t) => { offline.textContent = t; });

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const picked = file.files[0];
    file.value = '';
    if (!picked) return;
    try {
      const { cards, log, updated } = merge(state, JSON.parse(await picked.text()));
      state.cards = cards;
      state.log = log;
      save();
      toast(updated ? `Added progress for ${updated} words.` : 'This device was already up to date.');
    } catch (e) {
      toast(e instanceof SyntaxError ? "That file isn't an HSK Cards backup." : e.message);
    }
  } });

  render(view,
    h('header.top', null, h('h1', null, 'Settings')),
    h('section.group', null,
      h('h2', null, 'Study'),
      select('New words a day', 'newPerDay', [5, 10, 15, 20, 30].map((n) => [n, String(n)])),
      select('Front of card', 'front', [['hanzi', 'Characters'], ['english', 'English'], ['sound', 'Sound']]),
      select('Voice speed', 'rate', [[0.6, 'Slow'], [0.8, 'Relaxed'], [1, 'Normal']])),
    h('section.group', null,
      h('h2', null, 'Levels'),
      levels.map((l) => h('label.field', null, h('span', null, `HSK ${l.level}`, h('small', null, `${l.count} words`)),
        h('input', { type: 'checkbox', checked: s.levels.includes(l.level), onchange: (e) => {
          const next = levels.map((x) => x.level).filter((x) => (x === l.level ? e.target.checked : s.levels.includes(x)));
          if (!next.length) { e.target.checked = true; toast('Keep at least one level on.'); return; }
          set('levels', next);
          reload();
        } })))),
    h('section.group', null,
      h('h2', null, 'Your progress'),
      h('p.note', null, 'Saved only on this device. Save a backup now and then, or to move progress to another device. Loading one keeps the newest result for each word.'),
      h('div.actions', null,
        h('button.secondary', { type: 'button', onclick: exportBackup }, 'Save backup'),
        h('button.secondary', { type: 'button', onclick: () => file.click() }, 'Load backup'), file),
      h('button.text.danger', { type: 'button', onclick: () => {
        if (confirm('Erase all progress on this device? This can\'t be undone.')) { reset(); toast('Progress erased.'); }
      } }, 'Erase progress')),
    h('section.group', null, h('h2', null, 'Offline'), offline));
}

async function offlineStatus() {
  if (!('serviceWorker' in navigator)) return 'Offline use needs a secure (https) address. This address isn\'t one.';
  const keys = await caches.keys();
  const ready = navigator.serviceWorker.controller && keys.some((k) => k.startsWith('hsk-cards-'));
  return ready ? 'Ready. Everything is stored on this device, so the app opens without internet.' : 'Still downloading. Close and reopen the app while online to finish.';
}

async function exportBackup() {
  const name = `hsk-cards-${dayKey(Date.now())}.json`;
  const file = new File([backup()], name, { type: 'application/json' });
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast("Couldn't save the backup."); }
    return;
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
