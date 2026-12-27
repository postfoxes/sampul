// Albums from the iTunes Search API (no key, about 20 requests a minute).
import { normalizeTitle } from '../logic/titles.js';

const HOST = 'https://itunes.apple.com';
const COUNTRIES = ['ID', 'US'];   // the Indonesian store first, then the largest one
const LIMIT = [403, 429];         // Apple answers 403 when the limit is reached

export function mapAlbum(a, songs = [], now = Date.now()) {
  // "Sephia - Single" / "Sephia - EP": the suffix is the format, not part of the name.
  const suffix = / - (Single|EP)$/.exec(a?.collectionName || '');
  const art = side => (typeof a?.artworkUrl100 === 'string' ? a.artworkUrl100.replace(/\/\d+x\d+bb\./, `/${side}x${side}bb.`) : null);
  return normalizeTitle({
    id: `itunes:${a?.collectionId}`,
    title: { main: suffix ? a.collectionName.slice(0, suffix.index) : a?.collectionName },
    creators: [{ name: a?.artistName }],
    year: Number(String(a?.releaseDate || '').slice(0, 4)) || null,
    format: suffix ? suffix[1] : null,
    genres: [a?.primaryGenreName],
    cover: { medium: art(300), large: art(1000) },
    tracks: songs.map(s => ({ id: String(s.trackId), disc: s.discNumber, number: s.trackNumber, name: s.trackName, durationMs: s.trackTimeMillis })),
  }, now);
}

export function createITunes(http) {
  const get = async (path, params, signal) =>
    (await http(`${HOST}/${path}?${new URLSearchParams(params)}`, { signal, limitStatus: LIMIT }))?.results || [];
  return {
    async search(term, { signal } = {}) {
      for (const country of COUNTRIES) {
        const found = (await get('search', { term, entity: 'album', limit: 25, country }, signal))
          .flatMap(a => { try { return [mapAlbum(a)]; } catch { return []; } });
        if (found.length) return found;
      }
      return [];
    },
    /** The album with its track list. */
    async getById(id, { signal } = {}) {
      for (const country of COUNTRIES) {
        const all = await get('lookup', { id, entity: 'song', limit: 200, country }, signal);
        const album = all.find(r => r.wrapperType === 'collection' && String(r.collectionId) === String(id));
        if (album) {
          const songs = all.filter(r => r.wrapperType === 'track' && r.kind === 'song')
            .sort((x, y) => (x.discNumber - y.discNumber) || (x.trackNumber - y.trackNumber));
          return mapAlbum(album, songs);
        }
      }
      return null;
    },
  };
}
