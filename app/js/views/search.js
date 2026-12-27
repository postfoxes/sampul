// Cari: find a title in the source of its kind, or type it in by hand.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { sources, SOURCE_NAME } from '../catalog.js';
import { logError } from '../errorlog.js';
import { ErrorCode } from '../errors.js';
import { creatorLine, displayTitle, factLine, KIND_LABEL, otherTitle, TITLE_KINDS } from '../logic/titles.js';
import { cover } from './cover.js';

const PLACEHOLDER = { book: 'Judul, pengarang, atau ISBN', manga: 'Judul atau ISBN', comic: 'Judul, pengarang, atau ISBN', album: 'Album atau artis' };
// iTunes allows about 20 requests a minute, so it waits longer for the typing to stop.
const DELAY = { book: 450, manga: 450, comic: 450, album: 800 };
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

// Survives opening a result and coming back.
const state = { kind: 'book', q: '', scrollY: 0 };
/** What was typed when the user gave up searching: the manual form starts with it. */
export const typedTitle = kind => (kind === state.kind && !/^[\dXx\s-]+$/.test(state.q) ? state.q.trim() : '');

function resultRow(w, count) {
  return h('li', null, h('a', { class: 'result', href: href('entryNew', { titleId: w.id }) },
    cover(w),
    h('span', { class: 'result-text' },
      h('strong', null, displayTitle(w)),
      otherTitle(w) && h('span', null, otherTitle(w)),
      creatorLine(w) && h('span', null, creatorLine(w, 2)),
      h('span', null, factLine(w)),
      count > 0 && h('span', { class: 'result-logged' }, `Sudah dicatat ${count}×`))));
}

export function searchView() {
  const kinds = h('div', { class: 'segmented segmented-wide', role: 'radiogroup', 'aria-label': 'Jenis' },
    TITLE_KINDS.map(k => h('label', { dataset: { kind: k } },
      h('input', { type: 'radio', name: 's-kind', value: k, checked: k === state.kind }), h('span', null, KIND_LABEL[k]))));
  const q = h('input', { id: 's-q', class: 'input', type: 'search', 'aria-label': 'Cari judul baru', autocomplete: 'off', enterkeyhint: 'search', maxlength: 200 });
  q.value = state.q;
  const status = h('p', { class: 'msg', role: 'status' });
  const list = h('ul', { class: 'results' });
  const manual = h('p', { class: 'search-manual' });
  let ctrl = null;
  let timer = null;

  const sync = () => {
    q.placeholder = PLACEHOLDER[state.kind];
    mount(manual, h('span', null, 'Tidak ketemu?'), h('a', { class: 'btn btn-ghost', href: href('manualNew', { kind: state.kind }) }, `Isi ${KIND_LABEL[state.kind].toLowerCase()} manual`));
  };
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('msg-error', bad); };

  async function show({ items, note }, text) {
    const counts = await entries.countsByTitle();
    if (text !== state.q.trim()) return;
    mount(list, items.map(w => resultRow(w, counts.get(w.id) || 0)));
    if (!items.length) say(`Tidak ada hasil untuk "${text}" di ${SOURCE_NAME[state.kind]}.`);
    else say([note, `${items.length} hasil dari ${SOURCE_NAME[state.kind]}`].filter(Boolean).join(' '));
  }

  async function run() {
    clearTimeout(timer);
    ctrl?.abort();
    ctrl = null;
    const text = state.q.trim();
    const { kind } = state;
    if (text.length < 2) { mount(list); say(''); return; }
    const cacheKey = `${kind}|${text.toLowerCase()}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return show(hit.res, text);
    const mine = ctrl = new AbortController();
    say('Mencari…');
    list.classList.add('is-stale');
    try {
      const res = await sources.search(kind, text, { signal: mine.signal });
      if (mine !== ctrl) return undefined;
      cache.set(cacheKey, { at: Date.now(), res });
      await show(res, text);
    } catch (err) {
      if (mine !== ctrl) return undefined;   // a newer search took over
      mount(list);
      if (![ErrorCode.VALIDATION_FAILED, ErrorCode.NETWORK_OFFLINE, ErrorCode.RATE_LIMITED].includes(err.code)) logError(err, { where: 'search' });
      say(err.message, true);
      if (err.code !== ErrorCode.VALIDATION_FAILED) status.append(' ', h('button', { type: 'button', class: 'link-btn', onclick: run }, 'Coba lagi'));
    } finally { if (mine === ctrl) list.classList.remove('is-stale'); }
    return undefined;
  }

  q.addEventListener('input', () => { state.q = q.value; clearTimeout(timer); timer = setTimeout(run, DELAY[state.kind]); });
  kinds.addEventListener('change', () => { state.kind = kinds.querySelector('input:checked').value; mount(list); sync(); run(); });
  list.addEventListener('click', () => { state.scrollY = scrollY; });
  const form = h('form', { role: 'search', class: 'search-form' }, kinds, q);
  form.addEventListener('submit', ev => { ev.preventDefault(); q.blur(); run(); });

  const root = h('div', null, form, status, list, manual);
  sync();
  const back = state.scrollY;
  state.scrollY = 0;
  Promise.resolve(run()).then(() => { if (back && root.isConnected) requestAnimationFrame(() => scrollTo(0, back)); });
  addEventListener('hashchange', () => { clearTimeout(timer); ctrl?.abort(); ctrl = null; }, { once: true });
  return { title: 'Cari', body: root };
}
