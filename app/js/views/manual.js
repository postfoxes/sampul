// Fill in or change a manual title (#/judul/baru/<jenis>, #/judul/manual:<uuid>/ubah).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { coverFromFile } from '../imagefile.js';
import { logError } from '../errorlog.js';
import { AppError } from '../errors.js';
import { cover } from './cover.js';
import { toast } from './ui.js';
import { typedTitle } from './search.js';
import { hasVolumes, KIND_LABEL, VOLUME_MAX, YEAR_MIN } from '../logic/titles.js';
import { parseTrackLines, tracksToText } from '../logic/tracks.js';

const thisYear = () => new Date().getFullYear();
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);

function field(id, label, control, note) {
  return h('div', { class: 'field' }, h('label', { for: id, class: 'field-label' }, label), control, note && h('p', { class: 'note' }, note));
}

/** The kind is fixed: it decides which fields exist. */
function manualForm(initial, { onSubmit, submitLabel, cancelHref }) {
  const { kind } = initial;
  const album = kind === 'album';
  const own = !initial.source || initial.source === 'manual';   // else a correction: volume and cover belong to the source
  const input = (id, attrs, value) => { const el = h('input', { id, class: 'input', autocomplete: 'off', ...attrs }); el.value = value ?? ''; return el; };
  const number = (id, max, value, placeholder) => input(id, { type: 'number', inputmode: 'numeric', min: 1, max, placeholder }, value);

  const title = input('m-title', { maxlength: 300, required: true }, initial.title?.main);
  const creators = input('m-creators', { maxlength: 400 }, (initial.creators || []).map(p => p.name).join(', '));
  const year = number('m-year', thisYear() + 5, initial.year, String(thisYear()));
  const pages = album ? null : number('m-pages', 100_000, initial.pages);
  const genres = input('m-genres', { maxlength: 300 }, (initial.genres || []).join(', '));

  // Series: the whole run or one volume.
  let scope = null;
  let volume = null;
  let volumeField = null;
  if (own && hasVolumes(kind)) {
    const one = initial.volumeNumber != null;
    scope = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Yang dinilai' },
      [['series', 'Seluruh seri', !one], ['volume', 'Satu volume', one]].map(([v, label, checked]) => h('label', null,
        h('input', { type: 'radio', name: 'm-scope', value: v, checked }), h('span', null, label))));
    volume = number('m-volume', VOLUME_MAX, initial.volumeNumber);
    volumeField = field('m-volume', 'Nomor volume', volume);
    const sync = () => { volumeField.hidden = scopeValue() !== 'volume'; };
    scope.addEventListener('change', () => { sync(); if (!volumeField.hidden) volume.focus(); });
    sync();
  }
  function scopeValue() { return scope?.querySelector('input:checked')?.value; }

  let tracks = null;
  if (album) {
    tracks = h('textarea', { id: 'm-tracks', class: 'input textarea', rows: 8 });
    tracks.value = tracksToText(initial.tracks);
  }

  // Cover: optional picture from the device.
  let art = initial.cover || { medium: null, large: null, color: null };
  const preview = h('div', { class: 'art-preview' });
  const file = h('input', { type: 'file', id: 'm-cover', class: 'visually-hidden', accept: 'image/*' });
  const clear = h('button', { type: 'button', class: 'link-btn' }, 'Hapus gambar');
  const artMsg = h('p', { class: 'msg msg-error', role: 'alert' });
  const showArt = () => {
    mount(preview, cover({ kind, title: { main: title.value.trim() || KIND_LABEL[kind] }, cover: art }));
    clear.hidden = !art.medium;
  };
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    artMsg.textContent = '';
    try { art = await coverFromFile(f); showArt(); } catch (err) { artMsg.textContent = err.message; }
  });
  clear.addEventListener('click', () => { art = { medium: null, large: null, color: null }; showArt(); });
  title.addEventListener('input', () => { if (!art.medium) showArt(); });
  showArt();

  const errorBox = h('div', { role: 'alert' });
  const save = h('button', { class: 'btn btn-wide', type: 'submit' }, submitLabel);

  const read = () => {
    const errors = [];
    const num = (el, label, min, max) => {
      if (!el || (el.value.trim() === '' && !el.validity.badInput)) return null;
      const v = Number(el.value);
      if (el.validity.badInput || !Number.isInteger(v) || v < min || v > max) errors.push(`${label} harus angka ${min}–${max}.`);
      return v;
    };
    if (!title.value.trim()) errors.push('Isi judul.');
    const raw = {
      kind,
      title: { main: title.value, english: initial.title?.english, native: initial.title?.native },
      creators: list(creators.value).map(name => ({ name, role: null })),
      year: num(year, 'Tahun', YEAR_MIN, thisYear() + 5),
      pages: num(pages, 'Jumlah halaman', 1, 100_000),
      genres: list(genres.value),
      volumeNumber: !own ? initial.volumeNumber : scopeValue() === 'volume' ? num(volume, 'Nomor volume', 1, VOLUME_MAX) : null,
      tracks: tracks ? parseTrackLines(tracks.value, initial.tracks) : [],
      cover: art,
    };
    if (scopeValue() === 'volume' && volume.value.trim() === '' && !volume.validity.badInput) errors.push('Isi nomor volume, atau pilih Seluruh seri.');
    return { raw, errors };
  };

  const form = h('form', { class: 'form', novalidate: true },
    field('m-title', scope ? 'Judul seri' : 'Judul', title),
    field('m-creators', album ? 'Artis' : 'Pengarang', creators, 'Pisahkan dengan koma bila lebih dari satu.'),
    scope && h('fieldset', { class: 'field' }, h('legend', null, 'Yang dinilai'), scope),
    volumeField,
    h('div', { class: 'field-pair' }, field('m-year', 'Tahun', year), pages && field('m-pages', 'Halaman', pages)),
    field('m-genres', 'Genre', genres),
    tracks && field('m-tracks', 'Daftar lagu', tracks, 'Satu lagu per baris. Nomor dan durasi boleh ikut ditempel.'),
    own && h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Sampul'),
      h('div', { class: 'art-row' }, preview,
        h('div', null, file, h('label', { for: 'm-cover', class: 'btn btn-ghost' }, icon('upload'), 'Pilih gambar'), clear)),
      artMsg),
    errorBox,
    h('div', { class: 'form-actions' }, save, h('a', { class: 'btn btn-ghost btn-wide', href: cancelHref }, 'Batal')));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const { raw, errors } = read();
    mount(errorBox, errors.map(e => h('p', { class: 'msg msg-error' }, e)));
    if (errors.length) return;
    save.disabled = true;
    try { await onSubmit(raw); } catch (err) {
      if (!(err instanceof AppError)) logError(err, { where: 'title.save' });
      mount(errorBox, h('p', { class: 'msg msg-error' }, err.message));
    } finally { save.disabled = false; }
  });
  return form;
}

/** The title is held in memory and saved with its first entry. */
export function manualNewView({ kind }) {
  return {
    title: `${KIND_LABEL[kind]} baru`,
    back: true,
    body: manualForm({ kind, title: { main: typedTitle(kind) } }, {
      submitLabel: 'Lanjut ke catatan',
      cancelHref: href('search'),
      onSubmit: async raw => {
        const work = entries.stageTitle({ ...raw, id: entries.manualTitleId() });
        location.hash = href('entryNew', { titleId: work.id });
      },
    }),
  };
}

export function titleEditView({ titleId }) {
  const body = h('div');
  entries.getTitle(titleId).then(work => {
    if (!entries.canEditTitle(work)) throw new Error('Judul ini tidak ditemukan atau tidak bisa diubah.');
    mount(body, manualForm(work, {
      submitLabel: 'Simpan',
      cancelHref: href('title', { titleId }),
      onSubmit: async raw => {
        await entries.updateTitle(titleId, { ...work, ...raw });
        toast('Judul disimpan.');
        location.replace(href('title', { titleId }));
      },
    }));
  }).catch(err => mount(body, h('p', { class: 'msg msg-error' }, err.message), h('a', { class: 'btn btn-ghost', href: href('diary') }, 'Ke Diary')));
  return { title: 'Ubah judul', back: true, body };
}
