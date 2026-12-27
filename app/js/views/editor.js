// Entry form for new and existing entries.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { logError } from '../errorlog.js';
import { ErrorCode } from '../errors.js';
import { REVIEW_MAX, STATUSES, todayLocal } from '../logic/rules.js';
import { cover } from './cover.js';
import { creatorLine, displayTitle, factLine } from '../logic/titles.js';
import { ratingInput, repeatLabel, statusLabel, toast } from './ui.js';

const FIELD_LABEL = { rating: 'Rating', status: 'Status', finishedOn: 'Tanggal', review: 'Review' };

function form(work, initial, { isNew, entryId }) {
  const today = todayLocal();
  const art = h('div');
  const showArt = r => mount(art, cover(work, { rating: r }));
  const rating = ratingInput({ value: initial.rating, id: 'f-rating', onChange: showArt });
  showArt(initial.rating);

  const status = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Status' },
    STATUSES.map(v => h('label', null,
      h('input', { type: 'radio', name: 'status', value: v, checked: initial.status === v }),
      h('span', null, statusLabel(v, work.kind)))));
  const date = h('input', { type: 'date', id: 'f-date', class: 'input', value: initial.finishedOn, max: today, required: true });
  const dupWarn = h('p', { class: 'msg msg-warn', role: 'status', hidden: true }, 'Sudah ada catatan judul ini di tanggal ini.');
  const liked = h('button', { type: 'button', class: 'like', 'aria-pressed': String(initial.liked) }, icon('heart'), h('span', null, 'Suka'));
  liked.addEventListener('click', () => liked.setAttribute('aria-pressed', String(liked.getAttribute('aria-pressed') !== 'true')));
  const repeat = h('input', { type: 'checkbox', checked: initial.repeat });
  const review = h('textarea', { id: 'f-review', class: 'input textarea', rows: 6, maxlength: REVIEW_MAX });
  review.value = initial.review;
  const counter = h('span', { class: 'counter' });
  const spoiler = h('input', { type: 'checkbox', checked: initial.spoiler });
  const syncReview = () => {
    counter.textContent = `${review.value.length.toLocaleString('id-ID')} / ${REVIEW_MAX.toLocaleString('id-ID')}`;
    counter.hidden = review.value.length < REVIEW_MAX * 0.8;
    spoiler.disabled = review.value.trim() === '';
    if (spoiler.disabled) spoiler.checked = false;
  };
  review.addEventListener('input', syncReview);
  const checkDup = async () => { dupWarn.hidden = !(date.value && await entries.checkDuplicate(work.id, date.value, entryId)); };
  date.addEventListener('change', checkDup);

  const errorBox = h('div', { role: 'alert' });
  const save = h('button', { class: 'btn btn-wide', type: 'submit' }, 'Simpan');
  const el = h('form', { class: 'form', novalidate: true, dataset: { kind: work.kind } },
    h('div', { class: 'form-work' }, art,
      h('div', null, h('h2', null, displayTitle(work)), h('p', null, creatorLine(work)), h('p', null, factLine(work)))),
    h('fieldset', { class: 'field' }, h('legend', null, 'Rating'), rating.el),
    h('fieldset', { class: 'field' }, h('legend', null, 'Status'), status),
    h('div', { class: 'field' }, h('label', { for: 'f-date', class: 'field-label' }, 'Tanggal'), date, dupWarn),
    h('div', { class: 'field-row' }, liked, h('label', { class: 'check' }, repeat, h('span', null, repeatLabel(work.kind)))),
    h('div', { class: 'field' },
      h('div', { class: 'field-head' }, h('label', { for: 'f-review', class: 'field-label' }, 'Review'), counter),
      review,
      h('label', { class: 'check' }, spoiler, h('span', null, 'Mengandung spoiler'))),
    errorBox,
    h('div', { class: 'form-actions' }, save,
      h('a', { class: 'btn btn-ghost btn-wide', href: isNew ? href('add') : href('entryDetail', { entryId }) }, 'Batal')));

  el.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    mount(errorBox);
    save.disabled = true;
    const fields = {
      rating: rating.value,
      status: status.querySelector('input:checked')?.value,
      finishedOn: date.value,
      liked: liked.getAttribute('aria-pressed') === 'true',
      repeat: repeat.checked,
      review: review.value,
      spoiler: spoiler.checked,
    };
    try {
      const saved = isNew ? await entries.create(fields, work) : await entries.update(entryId, fields);
      toast('Catatan disimpan.');
      location.replace(href('entryDetail', { entryId: saved.id }));
    } catch (err) {
      save.disabled = false;
      const bad = err.code === ErrorCode.VALIDATION_FAILED ? err.details?.fields || {} : {};
      if (err.code !== ErrorCode.VALIDATION_FAILED) logError(err, { where: 'entry.save' });
      mount(errorBox, h('p', { class: 'msg msg-error' }, err.message),
        Object.entries(bad).map(([k, v]) => h('p', { class: 'msg msg-error' }, `${FIELD_LABEL[k] || k} ${v}.`)));
    }
  });
  syncReview();
  checkDup();
  return el;
}

export function newEntryView({ titleId }) {
  const body = h('div');
  Promise.all([entries.getTitle(titleId), entries.countsByTitle()]).then(([work, counts]) => {
    if (!work) {
      mount(body, h('section', { class: 'empty' }, h('h2', null, 'Judul ini belum tersimpan'),
        h('p', null, 'Isian judul hilang saat halaman dimuat ulang sebelum catatannya disimpan.'),
        h('a', { class: 'btn', href: href('add') }, 'Isi lagi')));
      return;
    }
    mount(body, form(work, {
      rating: null, status: 'completed', finishedOn: todayLocal(), liked: false,
      repeat: counts.has(titleId), review: '', spoiler: false,
    }, { isNew: true }));
  }).catch(err => mount(body, h('p', { class: 'msg msg-error' }, err.message)));
  return { title: 'Catatan baru', back: true, body };
}

export function editEntryView({ entryId }) {
  const body = h('div');
  entries.get(entryId)
    .then(e => mount(body, form(e.work, e, { isNew: false, entryId })))
    .catch(err => mount(body, h('p', { class: 'msg msg-error' }, err.message), h('a', { class: 'btn btn-ghost', href: href('diary') }, 'Ke Diary')));
  return { title: 'Ubah catatan', back: true, body };
}
