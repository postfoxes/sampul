// Entry page (#/catatan/<id>) and title page (#/judul/<titleId>).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { confirmDialog, formatDate, heart, repeatLabel, score, statusLabel, toast } from './ui.js';
import { creatorLine, displayTitle, factLine } from '../logic/titles.js';
import { formatDuration } from '../logic/tracks.js';

function hero(work, rating) {
  const sub = [work.title.english, work.title.native].find(t => t && t !== work.title.main);
  return h('div', { class: 'hero' }, cover(work, { size: 'lg', rating }),
    h('div', null,
      h('h2', null, displayTitle(work)),
      sub && h('p', null, sub),
      creatorLine(work) && h('p', { class: 'hero-by' }, creatorLine(work)),
      h('p', null, factLine(work)),
      work.genres.length > 0 && h('p', null, work.genres.slice(0, 4).join(', '))));
}

const marks = (e, kind) => [
  e.liked && heart(),
  e.repeat && h('span', { class: 'tag' }, repeatLabel(kind)),
  e.status !== 'completed' && h('span', { class: 'tag' }, statusLabel(e.status, kind)),
];

function reviewBlock(e) {
  if (!e.review) return null;
  const text = h('p', { class: 'review-text' }, e.review);
  if (!e.spoiler) return h('div', { class: 'review' }, text);
  text.hidden = true;
  const reveal = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Buka review berisi spoiler');
  reveal.addEventListener('click', () => { text.hidden = false; reveal.remove(); });
  return h('div', { class: 'review' }, reveal, text);
}

function trackList(work) {
  if (!work.tracks?.length) return null;
  return h('section', { class: 'tracks' }, h('h3', null, 'Daftar lagu'),
    h('ol', null, work.tracks.map(t => h('li', null,
      h('span', { class: 'track-no' }, String(t.number)), h('span', null, t.name), h('span', { class: 'track-time' }, formatDuration(t.durationMs))))));
}

async function deleteEntry(e) {
  if (!await confirmDialog({ title: 'Hapus catatan ini?', confirmLabel: 'Hapus', danger: true })) return;
  const { undo } = await entries.remove(e.id);
  location.replace(href('diary'));
  toast('Catatan dihapus.', {
    actionLabel: 'Urungkan',
    onAction: async () => { const back = await undo(); location.hash = href('entryDetail', { entryId: back.id }); },
  });
}

const missing = err => h('section', { class: 'empty' }, h('h2', null, 'Tidak ditemukan'), h('p', null, err.message),
  h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'));

export function entryDetailView({ entryId }) {
  const body = h('div');
  entries.get(entryId).then(e => mount(body,
    hero(e.work, e.rating),
    h('div', { class: 'verdict' }, score(e.rating, { size: 'lg' }), marks(e, e.work.kind), h('span', { class: 'when' }, formatDate(e.finishedOn))),
    reviewBlock(e),
    h('div', { class: 'actions' },
      h('a', { class: 'btn', href: href('entryEdit', { entryId }) }, icon('edit'), 'Ubah'),
      h('a', { class: 'btn btn-ghost', href: href('title', { titleId: e.titleId }) }, 'Semua catatan'),
      h('button', { class: 'link-btn link-danger', type: 'button', onclick: () => deleteEntry(e).catch(err => toast(err.message)) }, icon('trash'), 'Hapus')),
    trackList(e.work),
  )).catch(err => mount(body, missing(err)));
  return { title: 'Catatan', back: true, body };
}

export function titleView({ titleId }) {
  const body = h('div');
  entries.listByTitle(titleId).then(({ work, entries: list, avgRating }) => mount(body,
    hero(work, avgRating),
    h('div', { class: 'verdict' }, score(avgRating, { size: 'lg' }),
      list.length > 1 && avgRating != null && h('span', { class: 'tag' }, 'Rata-rata'),
      h('span', { class: 'when' }, `${list.length} catatan`)),
    h('ul', { class: 'entry-list' }, list.map(e => h('li', null,
      h('a', { class: 'entry-row', href: href('entryDetail', { entryId: e.id }) },
        h('span', { class: 'entry-date' }, formatDate(e.finishedOn)), score(e.rating), marks(e, work.kind))))),
    h('div', { class: 'actions' },
      h('a', { class: 'btn', href: href('entryNew', { titleId }) }, icon('plus'), 'Catat lagi'),
      work.source === 'manual' && h('a', { class: 'btn btn-ghost', href: href('titleEdit', { titleId }) }, icon('edit'), 'Ubah judul')),
    trackList(work),
  )).catch(err => mount(body, missing(err)));
  return { title: 'Judul', back: true, body };
}
