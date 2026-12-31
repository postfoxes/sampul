// Backup file format, validation and merge planning. Pure: no DOM, no IndexedDB.
// The file is untrusted: only known fields are copied into new objects (no spread of raw objects, so
// "__proto__" keys cannot pollute prototypes), every field is type and length checked, and an invalid
// record is skipped and reported instead of failing the whole import.
import { AppError, ErrorCode } from '../errors.js';
import { validateEntryInput, shouldReplaceTitle, todayLocal, REVIEW_MAX } from './rules.js';
import { normalizeTitle } from './titles.js';
import { cleanTrackRatings } from './tracks.js';
import { validateLongReview, isEmptyLongReview } from './longreview.js';
import { validateRanking, LIST_MAX } from './ranking.js';

export const BACKUP_FORMAT = 'sampul-backup';
/** Manual covers are stored in the file, so it can grow well past the text itself. */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_RECORDS = 100_000;          // per store
export const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const ID_RE = /^[0-9a-fA-F-]{8,64}$/;   // what the router accepts

const pad = n => String(n).padStart(2, '0');

/** ISO 8601 with the local offset, e.g. 2026-12-21T09:30:00+07:00. */
export function localIso(d = new Date()) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

export const backupFileName = (d = new Date()) => `sampul-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;

/** The object written to the backup file. Stores are passed as arrays straight from IndexedDB. */
export function buildBackup({ titles, entries, longReviews, rankings = [] }, { schemaVersion, appVersion, now = new Date() }) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion,
    appVersion,
    exportedAt: localIso(now),
    data: { titles, entries, longReviews, rankings },
  };
}

const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (isObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const time = v => (Number.isFinite(v) && v > 0 ? Math.round(v) : null);

function cleanEntry(raw, titleById, today) {
  if (!isObj(raw)) return { reason: 'bukan objek' };
  const id = own(raw, 'id');
  if (typeof id !== 'string' || !ID_RE.test(id)) return { reason: 'id tidak valid' };
  const titleId = own(raw, 'titleId');
  if (!titleById.has(titleId)) return { id, reason: 'judul tidak ada di file' };
  const work = titleById.get(titleId);
  const review = own(raw, 'review');
  let fields;
  try {
    fields = validateEntryInput({
      titleId,
      rating: own(raw, 'rating') ?? null,
      status: own(raw, 'status'),
      finishedOn: own(raw, 'finishedOn'),
      liked: own(raw, 'liked') ?? false,
      repeat: own(raw, 'repeat') ?? false,
      review: typeof review === 'string' ? review.slice(0, REVIEW_MAX) : review,
      spoiler: own(raw, 'spoiler') ?? false,
    }, { today });
  } catch (err) {
    if (err instanceof AppError) return { id, reason: Object.keys(err.details?.fields || {}).join(', ') || 'tidak valid' };
    throw err;
  }
  const createdAt = time(own(raw, 'createdAt')) ?? Date.now();
  return {
    entry: {
      id, titleId: fields.titleId, rating: fields.rating, status: fields.status, finishedOn: fields.finishedOn,
      liked: fields.liked, repeat: fields.repeat ?? false, review: fields.review, spoiler: fields.spoiler,
      ...(work.kind === 'album' ? { trackRatings: cleanTrackRatings(own(raw, 'trackRatings'), new Set(work.tracks.map(t => t.id))) } : {}),
      createdAt, updatedAt: time(own(raw, 'updatedAt')) ?? createdAt,
    },
  };
}

function cleanLongReview(raw, entryIds) {
  if (!isObj(raw)) return { reason: 'bukan objek' };
  const entryId = own(raw, 'entryId');
  if (typeof entryId !== 'string' || !entryIds.has(entryId)) return { id: typeof entryId === 'string' ? entryId : undefined, reason: 'catatan tidak ada di file' };
  let data;
  try {
    // validateLongReview copies only known fields into new objects.
    data = validateLongReview({
      mode: own(raw, 'mode'), hook: own(raw, 'hook') ?? '', pullQuote: own(raw, 'pullQuote') ?? '',
      theme: own(raw, 'theme'), ratio: own(raw, 'ratio'), sections: own(raw, 'sections') ?? [], slides: own(raw, 'slides') ?? [],
    });
  } catch (err) {
    if (err instanceof AppError) return { id: entryId, reason: Object.keys(err.details?.fields || {}).join(', ') || 'tidak valid' };
    throw err;
  }
  if (isEmptyLongReview(data)) return { id: entryId, reason: 'kosong' };
  const createdAt = time(own(raw, 'createdAt')) ?? Date.now();
  return { review: { entryId, ...data, createdAt, updatedAt: time(own(raw, 'updatedAt')) ?? createdAt } };
}

function cleanRanking(raw, titleIds) {
  if (!isObj(raw)) return { reason: 'bukan objek' };
  const id = own(raw, 'id');
  if (typeof id !== 'string' || !ID_RE.test(id)) return { reason: 'id tidak valid' };
  const items = own(raw, 'items');
  // Titles missing from the file cannot be shown: drop those positions, keep the rest in order.
  const kept = Array.isArray(items) ? items.filter(a => titleIds.has(a)) : items;
  let data;
  try {
    data = validateRanking({ title: own(raw, 'title'), kind: own(raw, 'kind'), items: Array.isArray(kept) ? kept.slice(0, LIST_MAX) : kept });
  } catch (err) {
    if (err instanceof AppError) return { id, reason: Object.keys(err.details?.fields || {}).join(', ') || 'tidak valid' };
    throw err;
  }
  const createdAt = time(own(raw, 'createdAt')) ?? Date.now();
  return { ranking: { id, ...data, createdAt, updatedAt: time(own(raw, 'updatedAt')) ?? createdAt } };
}

/**
 * Parse and validate a backup file's text.
 * @param {string} text
 * @param {{ schemaVersion: number, today?: string }} app current schema version of the app
 * @returns {{ schemaVersion, appVersion, exportedAt, titles: object[], entries: object[], longReviews: object[], rankings: object[],
 *            skipped: { kind: 'titles'|'entries'|'longReviews'|'rankings', id?: any, reason: string }[] }}
 * @throws {AppError} IMPORT_INVALID_FILE, IMPORT_UNSUPPORTED_VERSION
 */
export function parseBackup(text, { schemaVersion, today = todayLocal() }) {
  if (typeof text !== 'string' || text.length > MAX_FILE_BYTES) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, 'File terlalu besar (maks 200 MB).');
  let root;
  try { root = JSON.parse(text); } catch { throw new AppError(ErrorCode.IMPORT_INVALID_FILE, undefined, { cause: 'json' }); }
  if (own(root, 'format') === 'cinescope-backup') throw new AppError(ErrorCode.IMPORT_INVALID_FILE, 'Ini file backup Cinescope. Impor di Cinescope, bukan di Sampul.', { cause: 'cinescope' });
  if (own(root, 'format') !== BACKUP_FORMAT) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, undefined, { cause: 'format' });
  const version = own(root, 'schemaVersion');
  if (!Number.isInteger(version) || version < 1) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, undefined, { cause: 'schemaVersion' });
  if (version > schemaVersion) throw new AppError(ErrorCode.IMPORT_UNSUPPORTED_VERSION, undefined, { fileVersion: version, appVersion: schemaVersion });
  const data = own(root, 'data');
  if (!isObj(data)) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, undefined, { cause: 'data' });
  const list = k => {
    const v = own(data, k);
    if (v == null) return [];
    if (!Array.isArray(v)) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, undefined, { cause: k });
    if (v.length > MAX_RECORDS) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, `Terlalu banyak data di file (${k}).`);
    return v;
  };
  const rawTitles = list('titles');
  const rawEntries = list('entries');
  const rawLong = list('longReviews');
  const rawRankings = list('rankings');

  const skipped = [];
  const titleById = new Map();
  for (const raw of rawTitles) {
    try {
      const a = normalizeTitle(raw, 0);   // missing fetchedAt = oldest, never overrides stored data
      const prev = titleById.get(a.id);
      if (!prev || a.fetchedAt > prev.fetchedAt) titleById.set(a.id, a);
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      const rid = own(raw, 'id');
      skipped.push({ kind: 'titles', id: typeof rid === 'string' || Number.isInteger(rid) ? String(rid).slice(0, 60) : undefined, reason: 'data judul tidak valid' });
    }
  }
  const entries = [];
  const entryIds = new Set();
  for (const raw of rawEntries) {
    const r = cleanEntry(raw, titleById, today);
    if (!r.entry) { skipped.push({ kind: 'entries', id: r.id, reason: r.reason }); continue; }
    if (entryIds.has(r.entry.id)) { skipped.push({ kind: 'entries', id: r.entry.id, reason: 'id ganda di file' }); continue; }
    entryIds.add(r.entry.id);
    entries.push(r.entry);
  }
  const rankings = [];
  const rankingIds = new Set();
  for (const raw of rawRankings) {
    const r = cleanRanking(raw, titleById);
    if (!r.ranking) { skipped.push({ kind: 'rankings', id: r.id, reason: r.reason }); continue; }
    if (rankingIds.has(r.ranking.id)) { skipped.push({ kind: 'rankings', id: r.ranking.id, reason: 'id ganda di file' }); continue; }
    rankingIds.add(r.ranking.id);
    rankings.push(r.ranking);
  }
  // A title used by no valid entry and no list is dropped.
  const used = new Set([...entries.map(e => e.titleId), ...rankings.flatMap(r => r.items)]);
  const titles = [...titleById.values()].filter(a => used.has(a.id));
  const longReviews = [];
  const longIds = new Set();
  for (const raw of rawLong) {
    const r = cleanLongReview(raw, entryIds);
    if (!r.review) { skipped.push({ kind: 'longReviews', id: r.id, reason: r.reason }); continue; }
    if (longIds.has(r.review.entryId)) { skipped.push({ kind: 'longReviews', id: r.review.entryId, reason: 'ganda di file' }); continue; }
    longIds.add(r.review.entryId);
    longReviews.push(r.review);
  }
  const appVersion = own(root, 'appVersion');
  const exportedAt = own(root, 'exportedAt');
  return {
    schemaVersion: version,
    appVersion: typeof appVersion === 'string' ? appVersion.slice(0, 20) : null,
    exportedAt: typeof exportedAt === 'string' && !Number.isNaN(Date.parse(exportedAt)) ? exportedAt.slice(0, 40) : null,
    titles, entries, longReviews, rankings, skipped,
  };
}

/**
 * What a "merge" import writes, given what is already stored.
 * Entries whose id exists are skipped; titles are written when missing or newer in the file;
 * a long review is written when its entry is new, or the stored entry has none yet.
 * Rankings are added when their id is not stored yet (a stored ranking is never overwritten).
 * @param {{ entryIds: Set<string>, titleById: Map<string, object>, longReviewIds: Set<string>, rankingIds?: Set<string> }} existing
 */
export function planMerge(existing, parsed) {
  const entries = parsed.entries.filter(e => !existing.entryIds.has(e.id));
  const rankingIds = existing.rankingIds || new Set();
  const rankings = (parsed.rankings || []).filter(r => !rankingIds.has(r.id));
  const needed = new Set([...entries.map(e => e.titleId), ...rankings.flatMap(r => r.items)]);
  const titles = parsed.titles.filter(a => {
    const stored = existing.titleById.get(a.id);
    return stored ? shouldReplaceTitle(stored, a) : needed.has(a.id);
  });
  const longReviews = parsed.longReviews.filter(r => !existing.longReviewIds.has(r.entryId));
  return {
    titles, entries, longReviews, rankings,
    skippedExisting: parsed.entries.length - entries.length,
  };
}

/**
 * Should the diary show the backup reminder? (more than 30 days since the last backup
 * and something changed since then; with no backup yet, 30 days after the first entry.)
 */
export function needsBackupReminder({ lastBackupAt, entries, now = Date.now() }) {
  if (!entries.length) return false;
  if (lastBackupAt == null) {
    const first = Math.min(...entries.map(e => e.createdAt));
    return now - first > REMIND_AFTER_MS;
  }
  if (now - lastBackupAt <= REMIND_AFTER_MS) return false;
  return entries.some(e => e.updatedAt > lastBackupAt);
}
