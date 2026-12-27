// Story card pages: #/catatan/<id>/story and #/list/<id>/story. Preview, theme, Bagikan / Unduh.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as rankings from '../rankings.js';
import { ErrorCode } from '../errors.js';
import { logError } from '../errorlog.js';
import { entryCard, listCard } from '../storycard.js';
import { canShareFiles, download, shareFile } from '../share.js';
import { getCardTheme, setCardTheme } from '../prefs.js';
import { favoriteTracks, THEMES } from '../logic/card.js';
import { displayTitle } from '../logic/titles.js';
import { toast } from './ui.js';

const THEME_LABEL = { cover: 'Warna sampul', dark: 'Gelap', light: 'Terang' };
/** Theme choice for cards and slides. */
export function themePicker(current, onChange) {
  const box = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Tema' },
    THEMES.map(t => h('label', null, h('input', { type: 'radio', name: 'card-theme', value: t, checked: t === current }), h('span', null, THEME_LABEL[t]))));
  box.addEventListener('change', ev => onChange(ev.target.value));
  return h('fieldset', { class: 'field' }, h('legend', null, 'Tema'), box);
}

/** `load` resolves to { name, draw({ theme, tracks }), hasTracks?, note? }. */
function cardPage(title, load, back) {
  const body = h('div', { class: 'story' }, h('p', { class: 'msg', role: 'status' }, 'Memuat…'));
  load().then(({ name, draw, hasTracks, note }) => {
    let theme = THEMES.includes(getCardTheme()) ? getCardTheme() : 'cover';
    let tracks = true;
    let file = null;   // ready before the click: share() must be called directly inside it
    let run = 0;
    const img = h('img', { class: 'story-img', alt: `Kartu Story ${name}`, width: 1080, height: 1920 });
    const frame = h('div', { class: 'story-frame', 'aria-busy': 'true' }, img);
    const status = h('p', { class: 'msg', role: 'status' });
    const share = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Bagikan');
    const save = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', disabled: true }, icon('download'), 'Unduh gambar');

    async function render() {
      const mine = ++run;
      file = null; share.disabled = save.disabled = true;
      frame.setAttribute('aria-busy', 'true');
      status.textContent = '';
      try {
        const f = await draw({ theme, tracks });
        if (mine !== run) return;
        file = f;
        if (img.src) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(f);
        share.hidden = !canShareFiles(f);
        save.className = share.hidden ? 'btn btn-wide' : 'btn btn-ghost btn-wide';
        share.disabled = save.disabled = false;
        if (share.hidden) status.textContent = 'Unduh, lalu unggah dari galeri ke Instagram Story.';
      } catch (err) {
        if (mine !== run) return;
        logError(err, { where: 'story.render' });
        status.textContent = `Kartu belum bisa dibuat. ${err.message}`;
      } finally { if (mine === run) frame.setAttribute('aria-busy', 'false'); }
    }
    share.addEventListener('click', () => {
      if (!file) return;
      shareFile(file, { title: name }).catch(err => {
        if (err.code === ErrorCode.SHARE_CANCELLED) return;
        download(file); toast(err.message);
      });
    });
    save.addEventListener('click', () => { if (file) { download(file); toast('Gambar diunduh.'); } });

    const trackBox = h('input', { type: 'checkbox', checked: true });
    trackBox.addEventListener('change', () => { tracks = trackBox.checked; render(); });
    mount(body, frame, h('div', { class: 'story-side' },
      themePicker(theme, t => { theme = t; setCardTheme(t); render(); }),
      hasTracks && h('label', { class: 'check' }, trackBox, h('span', null, 'Tampilkan lagu favorit')),
      note && h('p', { class: 'note' }, note),
      status, h('div', { class: 'form-actions' }, share, save)));
    render();
    addEventListener('hashchange', () => { run++; if (img.src) URL.revokeObjectURL(img.src); }, { once: true });
  }).catch(err => mount(body, h('section', { class: 'empty' },
    h('h2', null, 'Kartu belum bisa dibuat'), h('p', null, err.message), h('a', { class: 'btn', href: back }, 'Kembali'))));
  return { title, back: true, body };
}

export const storyView = ({ entryId }) => cardPage('Kartu Story', async () => {
  const entry = await entries.get(entryId);
  return {
    name: displayTitle(entry.work),
    draw: opts => entryCard(entry, opts),
    hasTracks: favoriteTracks(entry).length > 0,
    note: entry.spoiler && entry.review ? 'Review tidak ikut di kartu karena berisi spoiler.' : null,
  };
}, href('diary'));

export const listStoryView = ({ listId }) => cardPage('Kartu Story', async () => {
  const [list, known] = await Promise.all([rankings.get(listId), entries.listCandidates()]);
  const rating = new Map(known.map(k => [k.titleId, k.rating]));
  const places = (await Promise.all(list.items.map(async id => ({ work: await entries.getTitle(id), rating: rating.get(id) ?? null })))).filter(p => p.work);
  if (!places.length) throw new Error('List ini belum berisi judul.');
  return { name: list.title, draw: opts => listCard(list, places, opts) };
}, href('list', { listId }));
