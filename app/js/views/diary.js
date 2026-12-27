// Diary: entries grouped by month, newest first, 100 per page, filters.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { reminderBanner } from './banner.js';
import { formatMonth, heart, repeatLabel, statusLabel } from './ui.js';
import { formatRating, STATUSES } from '../logic/rules.js';
import { creatorLine, displayTitle, KIND_LABEL } from '../logic/titles.js';

const PAGE = 100;
const FIRST_ROWS = 12;
let renderSeq = 0;
const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
const RATING_MIN = [['', 'Semua rating'], ['90', '9,0 ke atas'], ['80', '8,0 ke atas'], ['70', '7,0 ke atas'], ['60', '6,0 ke atas'], ['50', '5,0 ke atas'], ['none', 'Tanpa rating']];

// Filter + scroll survive navigating to an entry and back.
const state = { filter: { q: '', kind: '', status: '', rating: '', year: '', liked: false }, pages: 1, scrollY: 0 };

function toQuery(f) {
  const out = {};
  if (f.q.trim()) out.q = f.q.trim();
  if (f.kind) out.kind = f.kind;
  if (f.status) out.status = f.status;
  if (f.year) out.year = Number(f.year);
  if (f.liked) out.liked = true;
  if (f.rating === 'none') out.unrated = true;
  else if (f.rating) out.ratingMin = Number(f.rating);
  return out;
}
const isFiltered = f => Boolean(f.q.trim() || f.kind || f.status || f.rating || f.year || f.liked);

function row(e) {
  const [y, m, d] = e.finishedOn.split('-').map(Number);
  const w = e.work;
  return h('li', null,
    h('a', { class: 'diary-row', href: href('entryDetail', { entryId: e.id }) },
      h('span', { class: 'day' }, h('b', null, String(d)), h('small', null, weekday.format(new Date(y, m - 1, d)))),
      cover(w, { rating: e.rating }),
      h('span', { class: 'diary-main' },
        h('strong', { class: 'diary-title' }, displayTitle(w)),
        h('span', { class: 'diary-by' }, [KIND_LABEL[w?.kind], creatorLine(w, 2)].filter(Boolean).join(' · ')),
        h('span', { class: 'visually-hidden' }, e.rating == null ? 'Tanpa rating' : `Rating ${formatRating(e.rating)} dari 10`),
        h('span', { class: 'diary-meta' },
          e.liked && heart(),
          e.repeat && h('span', { role: 'img', 'aria-label': repeatLabel(w?.kind) }, icon('repeat')),
          e.review && h('span', { role: 'img', 'aria-label': 'Ada review' }, icon('review')),
          e.status !== 'completed' && h('span', { class: 'tag' }, statusLabel(e.status, w?.kind))))));
}

function groupByMonth(items) {
  const groups = [];
  for (const e of items) {
    const ym = e.finishedOn.slice(0, 7);
    if (groups.at(-1)?.ym !== ym) groups.push({ ym, items: [] });
    groups.at(-1).items.push(e);
  }
  return groups;
}

/** Open the diary on one year and kind (from Statistik), dropping other filters. */
export function diaryForYear(year, kind = '') {
  state.filter = { q: '', kind, status: '', rating: '', year: String(year), liked: false };
  state.pages = 1; state.scrollY = 0;
}

export function diaryView() {
  const f = state.filter;
  const q = h('input', { id: 'd-q', class: 'input search-input', type: 'search', placeholder: 'Cari judul atau nama', 'aria-label': 'Cari di diary', value: f.q, autocomplete: 'off' });
  const status = h('select', { id: 'd-status', class: 'input', 'aria-label': 'Status' },
    h('option', { value: '' }, 'Semua status'), STATUSES.map(v => h('option', { value: v }, statusLabel(v))));
  const kind = h('select', { id: 'd-kind', class: 'input', 'aria-label': 'Jenis' }, h('option', { value: '' }, 'Semua jenis'));
  const rating = h('select', { id: 'd-rating', class: 'input', 'aria-label': 'Rating' }, RATING_MIN.map(([v, l]) => h('option', { value: v }, l)));
  const year = h('select', { id: 'd-year', class: 'input', 'aria-label': 'Tahun' }, h('option', { value: '' }, 'Semua tahun'));
  const liked = h('input', { id: 'd-liked', type: 'checkbox', checked: f.liked });
  const reset = h('button', { type: 'button', class: 'link-btn', hidden: true }, 'Hapus filter');
  const activeCount = () => [f.kind, f.status, f.rating, f.year, f.liked].filter(Boolean).length;
  const toggle = h('button', { type: 'button', class: 'filter-toggle', 'aria-expanded': 'false', 'aria-controls': 'd-panel' }, icon('filter'), h('span', null, 'Filter'));
  const panel = h('div', { class: 'filter-panel', id: 'd-panel', hidden: true }, kind, status, rating, year,
    h('div', { class: 'filter-foot' }, h('label', { class: 'check' }, liked, h('span', null, 'Disukai')), reset));
  toggle.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); });
  status.value = f.status; rating.value = f.rating;

  const summary = h('p', { class: 'diary-summary', role: 'status' });
  const syncToggle = () => { const n = activeCount(); toggle.lastChild.textContent = n ? `Filter · ${n}` : 'Filter'; };
  const list = h('div', { class: 'diary' });
  const more = h('button', { class: 'btn btn-ghost more', type: 'button', hidden: true }, 'Muat lagi');
  const sentinel = h('div', { class: 'sentinel', 'aria-hidden': 'true' });

  const filters = h('div', { class: 'filters' }, h('div', { class: 'filter-head' }, q, toggle), panel);

  async function render() {
    reset.hidden = !isFiltered(f);
    syncToggle();
    const res = await entries.listDiary({ page: 1, limit: PAGE * state.pages, filter: toQuery(f) });
    const items = res.items;
    const total = (await entries.counts()).entries;
    filters.hidden = false;
    if (!total) {
      mount(list, h('section', { class: 'empty' },
        h('h2', null, 'Rakmu masih kosong'),
        h('p', null, 'Catat buku, manga, comic, atau album pertamamu.'),
        h('a', { class: 'btn', href: href('search') }, icon('search'), 'Cari judul')));
      filters.hidden = true;
      summary.textContent = ''; more.hidden = true;
      return;
    }
    if (!items.length) {
      mount(list, h('p', { class: 'msg' }, 'Tidak ada catatan yang cocok.'));
    } else {
      // Build and show the first screenful now, the rest on the next frame: typing in the filter
      // stays responsive with 5.000 catatan.
      const token = ++renderSeq;
      const lists = [];
      const sections = groupByMonth(items).map(g => {
        const ul = h('ul', { class: 'diary-list' });
        lists.push([ul, g.items]);
        return h('section', { class: 'month' }, h('h2', { class: 'month-title' }, formatMonth(g.ym), h('span', null, `${g.items.length}`)), ul);
      });
      let budget = FIRST_ROWS;
      const rest = [];
      for (const [ul, its] of lists) {
        const now = its.slice(0, Math.max(0, budget));
        ul.append(...now.map(row));
        budget -= now.length;
        if (now.length < its.length) rest.push([ul, its.slice(now.length)]);
      }
      const visible = sections.filter((_, i) => lists[i][0].childElementCount > 0);
      mount(list, visible);
      if (rest.length) requestAnimationFrame(() => setTimeout(() => {
        if (token !== renderSeq) return;
        for (const [ul, its] of rest) ul.append(...its.map(row));
        list.append(...sections.filter(s => !visible.includes(s)));
      }, 0));
    }
    summary.textContent = isFiltered(f) ? `${res.total} dari ${total}` : '';
    more.hidden = items.length >= res.total;
  }

  let t = null;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = q.value; state.pages = 1; render(); }, 150); });
  for (const [el, key] of [[kind, 'kind'], [status, 'status'], [rating, 'rating'], [year, 'year']]) {
    el.addEventListener('change', () => { f[key] = el.value; state.pages = 1; render(); });
  }
  liked.addEventListener('change', () => { f.liked = liked.checked; state.pages = 1; render(); });
  reset.addEventListener('click', () => {
    Object.assign(f, { q: '', kind: '', status: '', rating: '', year: '', liked: false });
    q.value = ''; kind.value = ''; status.value = ''; rating.value = ''; year.value = ''; liked.checked = false;
    state.pages = 1; render();
  });
  const loadMore = () => { state.pages += 1; render(); };
  more.addEventListener('click', loadMore);
  list.addEventListener('click', () => { state.scrollY = scrollY; });

  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !more.hidden) loadMore(); }, { rootMargin: '600px' });
  io.observe(sentinel);

  const root = h('div', null,
    reminderBanner(),
    filters,
    summary, list, more, sentinel);

  entries.finishedYears().then(ys => {
    year.append(...ys.map(y => h('option', { value: String(y) }, String(y))));
    year.value = f.year;
  });
  entries.usedKinds().then(ks => {
    kind.append(...ks.map(k => h('option', { value: k }, KIND_LABEL[k])));
    kind.value = f.kind;
    kind.hidden = ks.length < 2 && !f.kind;   // one kind only: nothing to choose
  });
  const off = entries.onChange(render);
  render().then(() => { if (state.scrollY) requestAnimationFrame(() => scrollTo(0, state.scrollY)); });
  new MutationObserver((_, obs) => { if (!root.isConnected) { io.disconnect(); off(); clearTimeout(t); obs.disconnect(); } })
    .observe(document.body, { childList: true, subtree: true });
  return { title: 'Diary', body: root };
}
