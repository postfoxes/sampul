// Track list of an album. On an entry page every track can be rated and marked as a favourite; changes are
// saved at once, so an album can be rated while it plays. On the title page the list is read-only.
import { h, icon, mount } from '../dom.js';
import * as entries from '../entries.js';
import { logError } from '../errorlog.js';
import { formatRating } from '../logic/rules.js';
import { formatDuration, trackSummary } from '../logic/tracks.js';
import { heart, ratingInput, toast } from './ui.js';

const SAVE_DELAY_MS = 350;   // while the slider moves

function summaryText(tracks, ratings, editable) {
  const s = trackSummary(tracks, ratings);
  if (!s.rated && !s.favorites) return editable ? 'Ketuk kotak di kanan untuk memberi rating.' : '';
  return [s.rated && `${s.rated} dari ${s.total} lagu dinilai, rata-rata ${formatRating(s.average)}`, s.favorites && `${s.favorites} favorit`].filter(Boolean).join(' · ');
}

/** @param {{ entryId?: string }} [opts] with entryId the list is editable */
export function trackList(work, saved, { entryId } = {}) {
  const { tracks } = work;
  if (!tracks?.length) return null;
  const ratings = { ...saved };
  const mark = id => ratings[id] || { rating: null, favorite: false };
  const summary = h('p', { class: 'note', role: 'status' });
  const showSummary = () => { summary.textContent = summaryText(tracks, ratings, Boolean(entryId)); summary.hidden = !summary.textContent; };

  // One pending rating at a time: opening another track saves the previous one first.
  let pending = null;
  const store = async (id, patch) => {
    try { await entries.setTrack(entryId, id, patch); } catch (err) {
      logError(err, { where: 'track.save' });
      toast(`Rating lagu belum tersimpan. ${err.message}`);
    }
  };
  const flush = () => {
    if (!pending) return;
    clearTimeout(pending.timer);
    const { id, rating } = pending;
    pending = null;
    store(id, { rating });
  };
  const change = (id, rating) => {
    if (pending && pending.id !== id) flush();
    clearTimeout(pending?.timer);
    pending = { id, rating, timer: setTimeout(flush, SAVE_DELAY_MS) };
  };

  let open = null;   // { close }
  const rows = tracks.map((t, i) => {
    const name = h('span', { class: 'track-name' }, t.name, t.durationMs && h('span', { class: 'track-time' }, formatDuration(t.durationMs)));
    const number = h('span', { class: 'track-no' }, String(t.number));
    if (!entryId) {
      const m = mark(t.id);
      return { el: h('li', { class: 'track' }, h('div', { class: 'track-row' }, number, name, m.favorite ? heart() : h('span'),
        h('span', { class: 'track-score' }, m.rating != null && formatRating(m.rating)))) };
    }

    const fav = h('button', { type: 'button', class: 'track-fav', 'aria-label': `Favorit: ${t.name}` }, icon('heart'));
    const rate = h('button', { type: 'button', class: 'track-rate', 'aria-expanded': 'false' });
    const panel = h('div', { class: 'track-panel', hidden: true });
    const show = () => {
      const m = mark(t.id);
      fav.setAttribute('aria-pressed', String(m.favorite));
      rate.textContent = formatRating(m.rating);
      rate.classList.toggle('is-rated', m.rating != null);
      rate.setAttribute('aria-label', `${m.rating == null ? 'Beri rating' : `Rating ${formatRating(m.rating)}`}: ${t.name}`);
    };
    const row = {
      el: h('li', { class: 'track', dataset: { kind: 'album' } }, h('div', { class: 'track-row' }, number, name, fav, rate), panel),
      close() { panel.hidden = true; mount(panel); rate.setAttribute('aria-expanded', 'false'); open = null; flush(); },
      open(focus = true) {
        open?.close();
        const input = ratingInput({
          value: mark(t.id).rating, id: `t-${t.id}`,
          onChange: v => { ratings[t.id] = { ...mark(t.id), rating: v }; show(); showSummary(); change(t.id, v); },
        });
        const next = rows[i + 1];
        mount(panel, input.el, h('div', { class: 'track-panel-foot' },
          next && h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => next.open() }, 'Lagu berikutnya'),
          h('button', { type: 'button', class: 'btn', onclick: () => { row.close(); rate.focus(); } }, 'Tutup')));
        panel.hidden = false;
        rate.setAttribute('aria-expanded', 'true');
        open = row;
        if (focus) panel.querySelector('.rating-range').focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'nearest' });
      },
    };
    rate.addEventListener('click', () => (open === row ? row.close() : row.open()));
    fav.addEventListener('click', () => {
      ratings[t.id] = { ...mark(t.id), favorite: !mark(t.id).favorite };
      show(); showSummary();
      store(t.id, { favorite: ratings[t.id].favorite });
    });
    show();
    return row;
  });
  showSummary();
  if (entryId) {
    // Leaving the page or the app must not lose the last change.
    const leave = () => flush();
    addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', leave);
    addEventListener('hashchange', () => { leave(); removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', leave); }, { once: true });
  }

  const discs = [...new Set(tracks.map(t => t.disc))];
  return h('section', { class: 'tracks' }, h('h3', null, 'Daftar lagu'), summary,
    discs.map(d => [
      discs.length > 1 && h('h4', null, `Disc ${d}`),
      h('ol', null, rows.filter((_, i) => tracks[i].disc === d).map(r => r.el)),
    ]));
}
