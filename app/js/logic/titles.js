// Titles: one snapshot per book, manga, comic or album, or per volume of a series.
// Pure: no DOM, no IndexedDB. Keys and fields: docs/design/design.md, "Data".
import { AppError, ErrorCode } from '../errors.js';

export const TITLE_KINDS = Object.freeze(['book', 'manga', 'comic', 'album']);
export const KIND_LABEL = Object.freeze({ book: 'Buku', manga: 'Manga', comic: 'Comic', album: 'Album' });
export const TEXT_MAX = 500;
export const TRACKS_MAX = 300;
export const VOLUME_MAX = 9999;
export const YEAR_MIN = 1000;
export const YEAR_MAX = 2200;
/** Kinds that can be logged as a whole series or as one volume. */
export const hasVolumes = kind => kind === 'manga' || kind === 'comic';

const VOL = '(?::v([1-9]\\d{0,3}))?';
const NUM = '[1-9]\\d{0,11}';
const key = (source, kind) => m => ({ source, kind, sourceId: m[1], volumeNumber: m[2] ? Number(m[2]) : null });
const ID_RES = [
  [new RegExp(`^anilist-manga:(${NUM})${VOL}$`), key('anilist', 'manga')],
  [/^ol-book:(OL[1-9]\d{0,11}W)$/, key('openlibrary', 'book')],
  [new RegExp(`^ol-comic:(OL${NUM}W)${VOL}$`), key('openlibrary', 'comic')],
  [new RegExp(`^itunes:(${NUM})$`), key('itunes', 'album')],
  [/^manual:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, () => ({ source: 'manual', kind: null, sourceId: null, volumeNumber: null })],
];

/** Pattern for a title id inside a route (parseTitleId does the exact check). */
export const TITLE_ID_PATTERN = '(?:anilist-manga|ol-book|ol-comic|itunes|manual):[0-9A-Za-z:-]{1,48}';

/**
 * What a title id says about its title, or null when it is not a valid id.
 * `kind` is null for manual titles (the snapshot carries it).
 */
export function parseTitleId(id) {
  if (typeof id !== 'string' || id.length > 60) return null;
  for (const [re, fn] of ID_RES) {
    const m = re.exec(id);
    if (m) return fn(m);
  }
  return null;
}
export const isTitleId = id => parseTitleId(id) !== null;

const str = (v, max = TEXT_MAX) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const hexColor = v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null);

// Covers load only from the source's own image host. A manual title may carry a picture chosen by the
// user, stored as a JPEG data URL so it is part of the title and of every backup.
const COVER_HOST = {
  anilist: /^https:\/\/s4\.anilist\.co\//,
  openlibrary: /^https:\/\/covers\.openlibrary\.org\//,
  itunes: /^https:\/\/is\d-ssl\.mzstatic\.com\//,
};
export const COVER_DATA_MAX = 700_000;
const DATA_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
function coverUrl(v, source) {
  if (typeof v !== 'string') return null;
  if (source === 'manual') return v.length <= COVER_DATA_MAX && DATA_JPEG.test(v) ? v : null;
  return v.length < 600 && COVER_HOST[source]?.test(v) ? v : null;
}

const objects = (v, max) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').slice(0, max) : []);

function normalizeTracks(raw) {
  const seen = new Set();
  const out = [];
  for (const t of objects(raw, TRACKS_MAX)) {
    const name = str(t.name, 300);
    if (!name || typeof t.id !== 'string' || !/^[0-9A-Za-z]{1,24}$/.test(t.id) || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push({ id: t.id, disc: int(t.disc, 1, 99) ?? 1, number: int(t.number, 1, 999) ?? out.length + 1, name, durationMs: int(t.durationMs, 1, 86_400_000) });
  }
  return out;
}

/**
 * Validate a title snapshot and copy only its known fields into new objects (no prototype pollution).
 * Used for everything written to the `titles` store and read from backup files.
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function normalizeTitle(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const t = r.title && typeof r.title === 'object' ? r.title : {};
  const c = r.cover && typeof r.cover === 'object' ? r.cover : {};
  const id = parseTitleId(r.id);
  const fields = {};
  if (!id) fields.id = 'kunci judul tidak valid';
  const kind = id?.kind ?? (TITLE_KINDS.includes(r.kind) ? r.kind : null);
  if (id && !kind) fields.kind = 'harus buku, manga, comic, atau album';
  if (id?.kind && r.kind != null && r.kind !== id.kind) fields.kind = 'tidak cocok dengan kunci';
  const source = id?.source ?? null;
  const snap = {
    id: id ? r.id : null,
    kind,
    source,
    sourceId: id?.sourceId ?? null,
    title: { main: str(t.main), english: str(t.english), native: str(t.native) },
    creators: objects(r.creators, 20).map(p => ({ name: str(p.name, 200), role: str(p.role, 100) })).filter(p => p.name),
    year: int(r.year, YEAR_MIN, YEAR_MAX),
    format: str(r.format, 30),
    volumeNumber: source === 'manual' ? (hasVolumes(kind) ? int(r.volumeNumber, 1, VOLUME_MAX) : null) : id?.volumeNumber ?? null,
    volumes: hasVolumes(kind) ? int(r.volumes, 1, VOLUME_MAX) : null,
    pages: kind === 'album' ? null : int(r.pages, 1, 100_000),
    genres: Array.isArray(r.genres) ? r.genres.map(g => str(g, 40)).filter(Boolean).slice(0, 20) : [],
    cover: { medium: coverUrl(c.medium, source), large: coverUrl(c.large, source), color: hexColor(c.color) },
    tracks: kind === 'album' ? normalizeTracks(r.tracks) : [],
    fetchedAt: Number.isFinite(r.fetchedAt) ? r.fetchedAt : now,
  };
  if (!snap.title.main) fields.title = 'wajib judul';
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Data judul tidak valid.', { fields });
  return snap;
}

/** The id without its volume: what all volumes of a series share. Manual titles stand alone. */
export const seriesId = id => id.replace(/:v\d+$/, '');

/** The same title as one volume, or as the whole series when volume is null. Manual titles are returned as they are. */
export function withVolume(w, volume) {
  if (!hasVolumes(w.kind) || w.source === 'manual' || w.volumeNumber === volume) return w;
  return normalizeTitle({ ...w, id: seriesId(w.id) + (volume == null ? '' : `:v${volume}`) }, w.fetchedAt);
}

/** Page of the title at its source, or null for manual titles. */
export function sourceLink(w) {
  const id = encodeURIComponent(w?.sourceId ?? '');
  switch (w?.source) {
    case 'anilist': return { label: 'AniList', url: `https://anilist.co/manga/${id}` };
    case 'openlibrary': return { label: 'Open Library', url: `https://openlibrary.org/works/${id}` };
    case 'itunes': return { label: 'Apple Music', url: `https://music.apple.com/id/album/${id}` };
    default: return null;
  }
}

/** Name to show: the main title, plus the volume when one volume was logged ("Bleach · Vol. 15"). */
export function displayTitle(w) {
  const main = w?.title?.main || 'Tanpa judul';
  return Number.isInteger(w?.volumeNumber) ? `${main} · Vol. ${w.volumeNumber}` : main;
}

/** The other name worth showing under the main title, or null when it only repeats it. */
export const otherTitle = w => [w?.title?.english, w?.title?.native].find(t => t && t.toLowerCase() !== w.title.main.toLowerCase()) || null;

/** Author(s) or artist(s) as one line, or '' when unknown. */
export const creatorLine = (w, max = 3) => {
  const names = [...new Set((w?.creators || []).map(p => p.name))];
  return names.slice(0, max).join(', ') + (names.length > max ? ', dkk.' : '');
};

/** Facts under a title: "Manga · 1989 · 224 hlm.", "Album · 2000 · 12 lagu". */
export function factLine(w) {
  if (!w) return '';
  return [
    w.format || KIND_LABEL[w.kind],   // "Manhwa", "EP"
    w.year,
    w.volumeNumber == null && w.volumes && `${w.volumes} volume`,
    w.pages && `${w.pages} hlm.`,
    w.tracks?.length && `${w.tracks.length} lagu`,
  ].filter(Boolean).join(' · ');
}
