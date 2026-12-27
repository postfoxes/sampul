// Tambah: choose what to log. Searching the sources is added in step 2; until then titles are typed in.
import { h } from '../dom.js';
import { href } from '../router.js';
import { KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';

const HINT = {
  book: 'Novel, nonfiksi, kumpulan cerpen',
  manga: 'Juga manhwa dan manhua, per seri atau per volume',
  comic: 'Komik lokal, Amerika, Eropa, per seri atau per volume',
  album: 'Album, EP, atau single, dengan daftar lagu',
};

export function addView() {
  return {
    title: 'Tambah',
    body: h('div', null,
      h('h2', { class: 'lead' }, 'Mau mencatat apa?'),
      h('ul', { class: 'kinds' }, TITLE_KINDS.map(k => h('li', null,
        h('a', { class: 'kind-row', href: href('manualNew', { kind: k }), dataset: { kind: k } },
          h('strong', null, KIND_LABEL[k]), h('span', null, HINT[k])))))),
  };
}
