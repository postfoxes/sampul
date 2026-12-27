// A cover wrapped in its obi: the paper strip that carries the rating and, by colour, the kind.
// Books, manga and comics wear it across the lower part; albums down the left side, as on Japanese pressings.
import { h } from '../dom.js';
import { formatRating } from '../logic/rules.js';
import { KIND_LABEL, creatorLine } from '../logic/titles.js';

const obiRating = r => (r === 100 ? '10' : formatRating(r));   // "10,0" is too wide for the strip

/**
 * Decorative: the caller must also give the rating and kind as text.
 * @param {object} work title snapshot
 * @param {{ size?: 'sm'|'lg', rating?: number|null }} [opts]
 */
export function cover(work, { size = 'sm', rating = null } = {}) {
  const url = work?.cover?.[size === 'lg' ? 'large' : 'medium'] || work?.cover?.medium || null;
  const art = h('div', { class: 'cover-art' });
  if (work?.cover?.color) art.style.backgroundColor = work.cover.color;   // shown while the picture loads
  const plain = () => {
    art.classList.add('is-plain');
    art.style.backgroundColor = '';
    art.replaceChildren(h('span', { class: 'cover-name' }, work?.title?.main || '?'),
      size === 'lg' ? h('span', { class: 'cover-by' }, creatorLine(work, 1)) : '');
  };
  if (url) {
    const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', plain);
    art.append(img);
  } else plain();
  return h('div', { class: `cover cover-${size}`, dataset: { kind: work?.kind || 'book' }, 'aria-hidden': 'true' },
    art,
    h('div', { class: ['obi', rating == null && 'obi-blank'] },
      rating != null && h('b', null, obiRating(rating)),
      size === 'lg' && h('span', null, KIND_LABEL[work?.kind])));
}
