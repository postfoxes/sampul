// Where a title's data comes from: one search and one loader for every kind.
import { createHttp } from './sources/http.js';
import { createAniList } from './sources/anilist.js';
import { createOpenLibrary } from './sources/openlibrary.js';
import { createITunes } from './sources/itunes.js';
import { AppError, ErrorCode } from './errors.js';
import { readIsbn, splitVolume } from './logic/isbn.js';
import { parseTitleId, withVolume } from './logic/titles.js';
import { SNAPSHOT_MAX_AGE_MS } from './logic/rules.js';

export const SOURCE_NAME = { book: 'Open Library', comic: 'Open Library', manga: 'AniList', album: 'iTunes' };

/** @param {{ http?: Function, getStored: (id: string) => Promise<object|null> }} deps */
export function createSources({ http = createHttp(), getStored }) {
  const anilist = createAniList(http);
  const openlibrary = createOpenLibrary(http);
  const itunes = createITunes(http);
  const seen = new Map();   // results shown this session, so the entry form opens without a second request

  async function find(kind, q, opts) {
    const code = kind === 'album' ? null : readIsbn(q);
    if (code && !code.ok) throw new AppError(ErrorCode.VALIDATION_FAILED, 'ISBN ini salah ketik. Periksa lagi angkanya.');
    if (kind === 'album') return { items: await itunes.search(q, opts) };
    if (kind === 'manga') {
      if (!code) return { items: await anilist.search(q, opts) };
      // AniList has no ISBNs: Open Library names the book, AniList supplies the series.
      const book = await openlibrary.byIsbn(code.isbn, 'book', opts);
      if (!book) return { items: [] };
      const { name, volume } = splitVolume(book.title.main);
      const items = await anilist.search(name, opts);
      return { items: volume ? items.filter(w => w.format !== 'One-shot').map(w => withVolume(w, volume)) : items, note: `ISBN ini milik "${book.title.main}".` };
    }
    if (code) { const w = await openlibrary.byIsbn(code.isbn, kind, opts); return { items: w ? [w] : [] }; }
    return { items: await openlibrary.search(q, kind, opts) };
  }

  return {
    /** @returns {Promise<{ items: object[], note?: string }>} */
    async search(kind, q, opts = {}) {
      const res = await find(kind, q, opts);
      const ids = new Set();
      const items = res.items.filter(w => !ids.has(w.id) && ids.add(w.id));
      for (const w of items) seen.set(w.id, w);
      return { ...res, items };
    },

    /**
     * Snapshot for a new entry. The stored copy is used while it is fresh, and when the source cannot be
     * reached. An Open Library title never refreshes: its name may have been corrected by the user. Nor does an
     * album with tracks: ratings refer to its track ids.
     */
    async loadTitle(titleId, opts = {}) {
      const key = parseTitleId(titleId);
      if (!key) throw new AppError(ErrorCode.TITLE_NOT_FOUND);
      const base = titleId.replace(/:v\d+$/, '');
      let stored = await getStored(titleId);
      if (!stored && base !== titleId) {   // the series is in the collection: a volume of it works offline too
        const series = await getStored(base);
        if (series) stored = withVolume(series, key.volumeNumber);
      }
      if (stored && (key.source === 'manual' || key.source === 'openlibrary' || stored.tracks?.length || Date.now() - stored.fetchedAt < SNAPSHOT_MAX_AGE_MS)) return stored;
      if (key.source === 'manual') throw new AppError(ErrorCode.TITLE_NOT_FOUND);
      const hit = seen.get(titleId) || seen.get(base);
      if (hit && key.source !== 'itunes') return withVolume(hit, key.volumeNumber);   // album results have no track list yet
      let work;
      try {
        if (key.source === 'anilist') work = await anilist.getById(key.sourceId, opts);
        else if (key.source === 'itunes') work = await itunes.getById(key.sourceId, opts);
        else work = await openlibrary.getById(key.sourceId, key.kind, opts);
      } catch (err) {
        if (stored) return stored;
        throw err;
      }
      if (!work) { if (stored) return stored; throw new AppError(ErrorCode.TITLE_NOT_FOUND, 'Judul ini sudah tidak ada di sumbernya.'); }
      return withVolume(work, key.volumeNumber);
    },
  };
}
