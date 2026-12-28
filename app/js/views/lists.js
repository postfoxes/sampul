// List: the page of all lists and the list editor. A list is ranked or plain, and may mix kinds.
// The order changes by dragging the grip (pointer events, works with touch) or with the up/down buttons.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as rankings from '../rankings.js';
import * as entries from '../entries.js';
import { logError } from '../errorlog.js';
import { KINDS, KIND_LABEL as LIST_KIND, LIST_MAX, LIST_TITLE_MAX, moveItem } from '../logic/ranking.js';
import { creatorLine, displayTitle, KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';
import { cover } from './cover.js';
import { confirmDialog, score, toast } from './ui.js';
import { listBlogSection } from './blog.js';
import { listState } from '../blog.js';

// ---------- all lists ----------

export function listsView() {
  const out = h('div', null, h('p', { class: 'msg', role: 'status' }, 'Memuat…'));
  const create = h('button', { class: 'btn', type: 'button' }, icon('plus'), 'Buat list');
  create.addEventListener('click', async () => {
    create.disabled = true;
    try { location.hash = href('list', { listId: (await rankings.create()).id }); } catch (err) {
      logError(err, { where: 'lists.create' }); toast(err.message); create.disabled = false;
    }
  });
  (async () => {
    const [all, known] = await Promise.all([rankings.list(), entries.listCandidates()]);
    if (!all.length) {
      mount(out, h('section', { class: 'empty' }, h('h2', null, 'Belum ada list'),
        h('p', null, known.length ? 'Susun judul dari Diary jadi peringkat atau kumpulan, lalu bagikan ke Story.' : 'List disusun dari judul yang sudah dicatat. Catat satu judul dulu.'),
        known.length ? create : h('a', { class: 'btn', href: href('search') }, icon('search'), 'Cari judul')));
      return;
    }
    const rating = new Map(known.map(k => [k.titleId, k.rating]));
    const works = await Promise.all(all.map(l => Promise.all(l.items.slice(0, 5).map(entries.getTitle))));
    mount(out, create, h('ul', { class: 'lists' }, all.map((l, i) => h('li', null,
      h('a', { class: 'list-card', href: href('list', { listId: l.id }) },
        h('strong', null, l.title),
        h('span', { class: 'note' }, `${LIST_KIND[l.kind]} · ${l.items.length} judul`),
        h('span', { class: 'shelf' }, works[i].filter(Boolean).map(w => cover(w, { rating: rating.get(w.id) ?? null }))))))));
  })().catch(err => { logError(err, { where: 'lists.load' }); mount(out, h('p', { class: 'msg msg-error' }, err.message)); });
  return { title: 'List', body: out };
}

// ---------- adding titles ----------

/** Dialog with the logged titles that are not on the list yet. Several can be added before it closes. */
function pickTitles(known, isListed, onPick) {
  const q = h('input', { class: 'input search-input', type: 'search', placeholder: 'Cari judul atau nama', 'aria-label': 'Cari di Diary', autocomplete: 'off' });
  const kind = h('select', { class: 'input', 'aria-label': 'Jenis' }, h('option', { value: '' }, 'Semua'),
    TITLE_KINDS.filter(k => known.some(x => x.work.kind === k)).map(k => h('option', { value: k }, KIND_LABEL[k])));
  const list = h('ul', { class: 'pick-list' });
  const dlg = h('dialog', { class: 'dialog pick', 'aria-label': 'Tambah judul' },
    h('div', { class: 'pick-head' }, h('h2', null, 'Tambah judul'), h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Selesai')),
    h('div', { class: 'filter-head' }, q, kind), list);
  const draw = () => {
    const term = q.value.trim().toLowerCase();
    const rows = known.filter(k => !isListed(k.titleId) && (!kind.value || k.work.kind === kind.value)
      && (!term || [displayTitle(k.work), k.work.title.english, k.work.title.native, creatorLine(k.work, 20)].filter(Boolean).join(' ').toLowerCase().includes(term)));
    mount(list, rows.slice(0, 200).map(k => h('li', null, h('button', { class: 'pick-row', type: 'button', onclick: (ev) => {
      onPick(k.titleId);
      ev.currentTarget.closest('li').remove();
      if (!list.children.length) draw();
    } }, cover(k.work, { rating: k.rating }),
    h('span', { class: 'result-text' }, h('strong', null, displayTitle(k.work)), h('span', null, [KIND_LABEL[k.work.kind], creatorLine(k.work, 1)].filter(Boolean).join(' · '))),
    icon('plus')))),
    !rows.length && h('li', { class: 'msg' }, term || kind.value ? 'Tidak ada yang cocok.' : 'Semua judul di Diary sudah masuk.'));
  };
  q.addEventListener('input', draw);
  kind.addEventListener('change', draw);
  addEventListener('hashchange', () => dlg.close(), { once: true });
  dlg.addEventListener('close', () => dlg.remove());
  draw();
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- one list ----------

export function listView({ listId }) {
  const body = h('div', { class: 'form' }, h('p', { class: 'msg', role: 'status' }, 'Memuat…'));
  let rec = null;
  let known = [];
  const works = new Map();
  let ratings = new Map();
  let blogBlock = null;
  let saving = Promise.resolve();

  const name = h('input', { id: 'l-title', class: 'input list-name', maxlength: LIST_TITLE_MAX, autocomplete: 'off' });
  const kinds = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Jenis list' },
    KINDS.map(k => h('label', null, h('input', { type: 'radio', name: 'l-kind', value: k }), h('span', null, LIST_KIND[k]))));
  const slots = h('ol', { class: 'slots' });
  const live = h('p', { class: 'visually-hidden', role: 'status' });
  const hint = h('p', { class: 'note' });
  const story = h('a', { class: 'btn', href: href('listStory', { listId }) }, icon('share'), 'Kartu Story');
  const nameOf = id => displayTitle(works.get(id));

  /** The screen changes first; writes are chained so they land in order. */
  function commit(patch, announce) {
    Object.assign(rec, patch);
    draw();
    if (announce) live.textContent = announce;
    saving = saving.then(() => rankings.save(listId, patch)).catch(err => {
      logError(err, { where: 'lists.save' });
      toast(`Perubahan belum tersimpan. ${err.message}`);
    });
  }

  function move(from, to) {
    if (to < 0 || to >= rec.items.length) return;
    const id = rec.items[from];
    commit({ items: moveItem(rec.items, from, to) }, `${nameOf(id)} sekarang di urutan ${to + 1}.`);
    const row = slots.children[to];
    (row.querySelector(`[data-move="${to < from ? 'up' : 'down'}"]:not(:disabled)`) || row.querySelector('[data-move]:not(:disabled)'))?.focus();
  }

  function row(id, i) {
    const btn = (label, ic, onclick, attrs) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${label} ${nameOf(id)}`, onclick, ...attrs }, icon(ic));
    const li = h('li', { class: 'slot', dataset: { id } },
      h('span', { class: 'grip', 'aria-hidden': 'true' }, icon('grip')),
      rec.kind === 'ranked' && h('b', { class: 'slot-no' }, String(i + 1)),
      cover(works.get(id), { rating: ratings.get(id) ?? null }),
      h('span', { class: 'result-text' },
        h('a', { href: href('title', { titleId: id }) }, h('strong', null, nameOf(id))),
        h('span', null, ratings.has(id) ? score(ratings.get(id)) : 'Tidak ada di Diary')),
      h('span', { class: 'slot-actions' },
        btn('Naikkan', 'up', () => move(i, i - 1), { disabled: i === 0, dataset: { move: 'up' } }),
        btn('Turunkan', 'down', () => move(i, i + 1), { disabled: i === rec.items.length - 1, dataset: { move: 'down' } }),
        btn('Keluarkan', 'close', () => commit({ items: rec.items.filter(x => x !== id) }, `${nameOf(id)} dikeluarkan dari list.`))));
    li.querySelector('.grip').addEventListener('pointerdown', ev => startDrag(ev, li));
    return li;
  }

  // The row follows the pointer and changes place when it passes the middle of a neighbour.
  function startDrag(ev, li) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const grip = ev.currentTarget;
    grip.setPointerCapture(ev.pointerId);
    li.classList.add('is-dragging');
    let lastY = ev.clientY + scrollY;
    let offset = 0;
    const swap = (first, second) => { const before = li.offsetTop; slots.insertBefore(first, second); offset -= li.offsetTop - before; };
    const onMove = e => {
      if (e.clientY < 90) scrollBy(0, -12); else if (e.clientY > innerHeight - 130) scrollBy(0, 12);
      offset += e.clientY + scrollY - lastY;
      lastY = e.clientY + scrollY;
      // A fast drag can pass several rows between two events.
      const mid = () => li.offsetTop + offset + li.offsetHeight / 2;
      const middle = el => el.offsetTop + el.offsetHeight / 2;
      while (li.previousElementSibling && mid() < middle(li.previousElementSibling)) swap(li, li.previousElementSibling);
      while (li.nextElementSibling && mid() > middle(li.nextElementSibling)) swap(li.nextElementSibling, li);
      li.style.transform = `translateY(${offset}px)`;
    };
    const onUp = () => {
      for (const t of ['pointermove', 'pointerup', 'pointercancel']) grip.removeEventListener(t, t === 'pointermove' ? onMove : onUp);
      const items = [...slots.children].map(x => x.dataset.id);
      const to = items.indexOf(li.dataset.id);
      if (to !== rec.items.indexOf(li.dataset.id)) commit({ items }, `${nameOf(li.dataset.id)} sekarang di urutan ${to + 1}.`);
      else { li.classList.remove('is-dragging'); li.style.transform = ''; }
    };
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', onUp);
    grip.addEventListener('pointercancel', onUp);
  }

  function draw() {
    for (const i of kinds.querySelectorAll('input')) i.checked = i.value === rec.kind;
    slots.classList.toggle('is-ranked', rec.kind === 'ranked');
    mount(slots, rec.items.map(row));
    hint.textContent = !rec.items.length ? (known.length ? 'List ini masih kosong.' : 'Catat satu judul dulu, lalu tambahkan ke sini.')
      : rec.items.length > 1 ? 'Seret titik-titik di kiri untuk mengubah urutan. Perubahan langsung tersimpan.' : 'Perubahan langsung tersimpan.';
    story.hidden = !rec.items.length;
    blogBlock?.update();
  }

  const add = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => pickTitles(known, id => rec.items.includes(id), id => {
    if (rec.items.length >= LIST_MAX) { toast(`Satu list memuat paling banyak ${LIST_MAX} judul.`); return; }
    works.set(id, known.find(k => k.titleId === id).work);
    commit({ items: [...rec.items, id] }, `${nameOf(id)} masuk di urutan ${rec.items.length + 1}.`);
  }) }, icon('plus'), 'Tambah judul');

  const saveName = () => { const t = name.value.replace(/\s+/g, ' ').trim(); if (rec && t && t !== rec.title) commit({ title: t }); };
  let timer = null;
  name.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(saveName, 500); });
  name.addEventListener('blur', () => { clearTimeout(timer); saveName(); if (!name.value.trim()) name.value = rec.title; });
  kinds.addEventListener('change', ev => commit({ kind: ev.target.value }));

  const del = h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
    if (!await confirmDialog({ title: `Hapus list "${rec.title}"?`, text: `Catatan di Diary tidak ikut terhapus.${listState(listId) ? ' Data list ini ada di blog dan tetap publik. Tarik dulu dari blog bila tidak ingin begitu.' : ''}`, confirmLabel: 'Hapus', danger: true })) return;
    try {
      clearTimeout(timer);
      await saving;
      const { undo } = await rankings.remove(listId);
      location.replace(href('lists'));
      toast('List dihapus.', { actionLabel: 'Urungkan', onAction: async () => { location.hash = href('list', { listId: (await undo()).id }); } });
    } catch (err) { logError(err, { where: 'lists.remove' }); toast(err.message); }
  } }, icon('trash'), 'Hapus list');

  (async () => {
    [rec, known] = await Promise.all([rankings.get(listId), entries.listCandidates()]);
    rec = { ...rec };
    ratings = new Map(known.map(k => [k.titleId, k.rating]));
    for (const id of rec.items) works.set(id, await entries.getTitle(id));
    name.value = rec.title;
    blogBlock = listBlogSection(() => ({ list: rec, titleById: works, sourceById: new Map(known.map(k => [k.titleId, k])) }), saveName);
    add.hidden = !known.length;
    mount(body,
      h('div', { class: 'field' }, h('label', { for: 'l-title', class: 'field-label' }, 'Nama list'), name),
      kinds, h('div', { class: 'slots-box' }, slots, hint, live), h('div', { class: 'actions' }, add, story, del), blogBlock.el);
    draw();
    addEventListener('hashchange', () => { clearTimeout(timer); saveName(); }, { once: true });
  })().catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'List tidak ditemukan'), h('p', null, err.message),
    h('a', { class: 'btn', href: href('lists') }, 'Ke List'))));
  return { title: 'List', back: true, body };
}
