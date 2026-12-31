// #/catatan/<id>/ulasan/slide: carousel preview, size, theme, Bagikan / Unduh semua.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as longReviews from '../longreviews.js';
import { ErrorCode } from '../errors.js';
import { plan, renderAll } from '../slides.js';
import { canShareFiles, shareFile, downloadAll } from '../share.js';
import { validateLongReview, RATIOS, SLIDES_MAX, isShareable, slideSizeOf } from '../logic/longreview.js';
import { themePicker } from './story.js';
import { toast } from './ui.js';
import { displayTitle } from '../logic/titles.js';

const RATIO_LABEL = { '9:16': '9:16 (vertikal)', '3:4': '3:4 (1080×1440)' };
/** Choice of slide size, here and in the editor. */
export function ratioPicker(current, onChange) {
  const box = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Ukuran gambar' },
    RATIOS.map(r => h('label', null, h('input', { type: 'radio', name: 'slide-ratio', value: r, checked: r === current }), h('span', null, RATIO_LABEL[r]))));
  box.addEventListener('change', ev => onChange(ev.target.value));
  return h('fieldset', { class: 'field' }, h('legend', null, 'Ukuran gambar'), box);
}

export function slidesView({ entryId }) {
  const body = h('div', { class: 'slides' }, h('p', { class: 'msg' }, 'Memuat…'));

  Promise.all([entries.get(entryId), longReviews.get(entryId)]).then(async ([entry, stored]) => {
    if (!stored) {
      mount(body, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada ulasan panjang'),
        h('a', { class: 'btn', href: href('longReview', { entryId }) }, 'Mulai menulis')));
      return;
    }
    const review = validateLongReview(stored);
    let theme = review.theme;
    let files = null;    // prepared ahead so Bagikan can call share() synchronously in the click
    let urls = [];
    let busy = 0;

    const strip = h('div', { class: 'slides-strip', tabindex: '0', 'aria-label': 'Pratinjau slide, geser ke samping' });
    const status = h('p', { class: 'msg', role: 'status' });
    const shareBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Bagikan');
    const dlBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', disabled: true }, icon('download'), 'Unduh semua');
    const themes = themePicker(theme, t => {
      theme = review.theme = t;
      saveAndDraw();
    });
    const ratios = ratioPicker(review.ratio, r => { review.ratio = r; saveAndDraw(); });
    function saveAndDraw() {
      longReviews.save(entryId, review).catch(err => toast(err.message));
      draw();
    }

    const release = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

    async function draw() {
      const my = ++busy;
      files = null; shareBtn.disabled = dlBtn.disabled = true;
      const slides = await plan(review);
      if (my !== busy) return;
      release();
      const { width, height } = slideSizeOf(review.ratio);
      const imgs = slides.map(s => h('img', { class: 'slide-img', style: { aspectRatio: `${width} / ${height}` }, width, height, alt: `Slide ${s.index} dari ${s.total}` }));
      mount(strip, imgs.map((img, i) => h('figure', { class: 'slide' }, img, h('figcaption', null, `${i + 1}/${slides.length}`))));
      const full = slides.filter(s => s.overflow).map(s => s.index);
      const blocked = !isShareable(slides);
      const blockMsg = slides.length > SLIDES_MAX
        ? `Terlalu panjang: ${slides.length} slide, maks ${SLIDES_MAX}. Pangkas ulasannya dulu.`
        : `Teks slide ${full.join(', ')} kepenuhan. Pangkas atau pindahkan sebagian ke slide baru.`;
      status.className = blocked ? 'msg msg-warn' : 'msg';
      if (blocked) status.textContent = blockMsg;
      try {
        if (!blocked) status.textContent = `Membuat slide 1/${slides.length}…`;
        const out = await renderAll(slides, entry, review, {
          theme,
          isCancelled: () => my !== busy,
          onSlide: (f, i, total) => {
            if (my !== busy) return;
            const u = URL.createObjectURL(f); urls.push(u); imgs[i].src = u;
            if (i + 1 < total && !blocked) status.textContent = `Membuat slide ${i + 2}/${total}…`;
          },
        });
        if (!out || my !== busy) return;
        files = out;
        const canShare = !blocked && canShareFiles(out);
        shareBtn.hidden = !canShare;
        dlBtn.className = canShare ? 'btn btn-ghost btn-wide' : 'btn btn-wide';
        shareBtn.disabled = blocked; dlBtn.disabled = blocked;
        if (!blocked) status.textContent = canShare ? `${out.length} slide siap.` : `${out.length} slide. Unduh, lalu unggah dari galeri di ${review.ratio === '3:4' ? 'Instagram' : 'TikTok (mode foto)'}.`;
      } catch (err) {
        if (my === busy) status.textContent = `Gagal membuat slide: ${err.message}`;
      }
    }

    shareBtn.addEventListener('click', () => {
      if (!files) return;
      shareFile(files, { title: displayTitle(entry.work) })   // no await before this call (user gesture)
        .catch(err => {
          if (err.code === ErrorCode.SHARE_CANCELLED) return;
          downloadAll(files);
          toast(err.message);
        });
    });
    dlBtn.addEventListener('click', () => { if (files) { downloadAll(files); toast(`${files.length} slide diunduh.`); } });

    mount(body,
      strip,
      h('div', { class: 'story-side' },
        ratios,
        themes,
        status,
        h('div', { class: 'form-actions' }, shareBtn, dlBtn),
        h('a', { class: 'link-btn', href: href('longReview', { entryId }) }, icon('edit'), 'Ubah ulasan')));
    draw();

    addEventListener('hashchange', () => { release(); busy++; }, { once: true });
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Tidak ditemukan'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));

  return { title: 'Slide ulasan', back: true, body };
}
