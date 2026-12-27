// Books and comics from Open Library (no key). The data does not tell the two apart: the caller says which.
import { normalizeTitle } from '../logic/titles.js';

const ENDPOINT = 'https://openlibrary.org/search.json';
const FIELDS = 'key,title,subtitle,author_name,cover_i,first_publish_year,number_of_pages_median,subject,editions,editions.title,editions.subtitle,editions.cover_i';
const COMIC_ONLY = '(subject:comic* OR subject:"graphic novels" OR subject:manga)';

// Open Library subjects are free text ("nyt:…", place names). Keep only what works as a genre.
const GENRES = ['Fantasy', 'Science fiction', 'Romance', 'Mystery', 'Horror', 'Thriller', 'Adventure', 'Humor', 'Poetry', 'Drama',
  'Biography', 'Autobiography', 'History', 'Philosophy', 'Psychology', 'Science', 'Religion', 'Politics', 'Business', 'Cooking', 'Art', 'Travel', 'Superheroes', 'Fiction'];

export function genresFrom(subjects) {
  const seen = new Set((Array.isArray(subjects) ? subjects : []).flatMap(s => String(s).toLowerCase().split(/\s*[,/]\s*/))
    .map(s => s.replace(/ (fiction|stories)$/, m => (s === 'science fiction' ? m : ''))));
  return GENRES.filter(g => seen.has(g.toLowerCase())).slice(0, 4);
}

const fullTitle = d => {
  const sub = d?.subtitle && !/^(a |the )?novel$/i.test(d.subtitle) ? d.subtitle : null;
  return sub ? `${d.title}: ${sub}` : d?.title;
};

/** @param {'book'|'comic'} kind @param {{ edition?: boolean }} [opts] edition: show the edition that was asked for (ISBN) */
export function mapDoc(doc, kind, { edition = false } = {}, now = Date.now()) {
  const ed = edition ? doc?.editions?.docs?.[0] : null;
  const coverId = ed?.cover_i || doc?.cover_i;
  const cover = size => (Number.isInteger(coverId) && coverId > 0 ? `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg` : null);
  return normalizeTitle({
    id: `ol-${kind}:${String(doc?.key || '').replace('/works/', '')}`,
    title: { main: fullTitle(ed?.title ? ed : doc) },
    creators: [...new Set(doc?.author_name || [])].map(name => ({ name })),
    year: doc?.first_publish_year,
    pages: doc?.number_of_pages_median,
    genres: genresFrom(doc?.subject),
    cover: { medium: cover('M'), large: cover('L') },
  }, now);
}

export function createOpenLibrary(http) {
  const query = async (q, limit, kind, opts, signal) => {
    const res = await http(`${ENDPOINT}?${new URLSearchParams({ q, limit, fields: FIELDS })}`, { signal });
    return (res?.docs || []).flatMap(d => { try { return [mapDoc(d, kind, opts)]; } catch { return []; } });
  };
  return {
    async search(text, kind, { signal } = {}) {
      const q = text.replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();   // Solr operators would change the search
      if (!q) return [];
      if (kind === 'comic') {
        const found = await query(`${q} ${COMIC_ONLY}`, 20, kind, {}, signal);
        if (found.length) return found;
      }
      return query(q, 20, kind, {}, signal);
    },
    async byIsbn(isbn, kind, { signal } = {}) {
      return (await query(`isbn:${isbn}`, 1, kind, { edition: true }, signal))[0] || null;
    },
    async getById(workId, kind, { signal } = {}) {
      return (await query(`key:"/works/${workId}"`, 1, kind, {}, signal))[0] || null;
    },
  };
}
