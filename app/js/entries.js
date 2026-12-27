// Entries module: the only writer of titles/entries (docs/design/design.md, "Data").
import { tx, req } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import {
  validateEntryInput, shouldReplaceTitle, compareDiary,
  filterEntries, paginate, averageRating, todayLocal,
  } from './logic/rules.js';
import { candidates } from './logic/ranking.js';
import { computeStats } from './logic/stats.js';
import { cleanTrackRatings } from './logic/tracks.js';
import { normalizeTitle, seriesId, TITLE_KINDS, withVolume } from './logic/titles.js';

export const UNDO_WINDOW_MS = 6000; // UI shows 5 s; 1 s slack

// In-memory copy of all data. Loaded once, updated after each commit.
let cache = null;
// All entries in diary order, kept until the next write (filtering keeps the order: no sort per keystroke).
let sorted = null;
const listeners = new Set();

async function load() {
  if (cache) return cache;
  const [titles, entries] = await tx(['titles', 'entries'], 'readonly', async (s) =>
    Promise.all([req(s.titles.getAll()), req(s.entries.getAll())]));
  cache = {
    titles: new Map(titles.map(a => [a.id, a])),
    entries: new Map(entries.map(e => [e.id, e])),
  };
  return cache;
}

/** Drop the in-memory copy (after import or external change). */
export function invalidate() { cache = null; sorted = null; emit(); }

/** Subscribe to data changes. Returns an unsubscribe function. */
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) { try { fn(); } catch { /* listener errors must not break writes */ } } }

// An entry as views use it: the stored record plus its title snapshot as `work`.
const view = (c, e) => ({ ...e, work: c.titles.get(e.titleId) });
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : fallbackUuid());
function fallbackUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map(v => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Create an entry for a title. Writes title snapshot + entry in one transaction.
 * @param {object} input EntryInput (rating, status, finishedOn, liked, review, spoiler, repeat?)
 * @param {object} workRaw title snapshot (from a source or the manual form)
 */
export async function create(input, workRaw) {
  const work = normalizeTitle(workRaw);
  const fields = validateEntryInput({
    status: 'completed', finishedOn: todayLocal(), liked: false, review: '', spoiler: false, rating: null,
    ...input, titleId: work.id,
  });
  const c = await load();
  const now = Date.now();
  const entry = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    const existing = await req(s.entries.index('byTitle').count(work.id));
    const stored = await req(s.titles.get(work.id));
    if (shouldReplaceTitle(stored, work, now)) await req(s.titles.put(work));
    const e = {
      id: newId(),
      titleId: work.id,
      rating: fields.rating,
      status: fields.status,
      finishedOn: fields.finishedOn,
      liked: fields.liked,
      repeat: fields.repeat ?? existing > 0,   // a second entry is a repeat
      review: fields.review,
      spoiler: fields.spoiler,
      ...(work.kind === 'album' ? { trackRatings: {} } : {}),   // filled in on the entry page
      createdAt: now,
      updatedAt: now,
    };
    await req(s.entries.add(e));
    return { e, work: shouldReplaceTitle(stored, work, now) ? work : stored };
  });
  c.titles.set(work.id, entry.work);
  staged.delete(work.id);
  c.entries.set(entry.e.id, entry.e);
  sorted = null;
  emit();
  return view(c, entry.e);
}

/** Update user-editable fields of an entry. Optionally refresh its title snapshot. */
export async function update(id, patch, workRaw) {
  const fields = validateEntryInput(patch, { partial: true });
  delete fields.titleId; // an entry never moves to another title
  const work = workRaw ? normalizeTitle(workRaw) : null;
  const c = await load();
  const saved = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    const next = { ...cur, ...fields, updatedAt: Date.now() };
    if (next.review === '') next.spoiler = false;
    await req(s.entries.put(next));
    let a = null;
    if (work && work.id === cur.titleId) {
      const stored = await req(s.titles.get(work.id));
      if (shouldReplaceTitle(stored, work)) { await req(s.titles.put(work)); a = work; }
    }
    return { next, a };
  });
  c.entries.set(id, saved.next);
  sorted = null;
  if (saved.a) c.titles.set(saved.a.id, saved.a);
  emit();
  return view(c, saved.next);
}

/**
 * Rate one track of an album entry and/or mark it as a favourite. Reads the stored entry inside the
 * transaction, so quick changes to different tracks cannot overwrite each other.
 * @param {{ rating?: number|null, favorite?: boolean }} patch
 */
export async function setTrack(entryId, trackId, patch) {
  const c = await load();
  const saved = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(entryId));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id: entryId });
    const work = await req(s.titles.get(cur.titleId));
    const ids = new Set((work?.tracks || []).map(t => t.id));
    if (!ids.has(trackId)) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Lagu ini tidak ada di albumnya.', { fields: { trackId: 'tidak dikenal' } });
    const ratings = { ...cur.trackRatings };
    ratings[trackId] = { rating: null, favorite: false, ...ratings[trackId], ...patch };
    const next = { ...cur, trackRatings: cleanTrackRatings(ratings, ids), updatedAt: Date.now() };
    await req(s.entries.put(next));
    return next;
  });
  c.entries.set(entryId, saved);
  sorted = null;
  emit();
  return view(c, saved);
}

/**
 * Delete an entry. If it was the title's last entry, the title snapshot is removed too,
 * unless a list still shows it.
 * @returns {Promise<{ undo: () => Promise<object>, expiresAt: number }>} undo restores both
 */
export async function remove(id) {
  const c = await load();
  const removed = await tx(['titles', 'entries', 'longReviews', 'rankings'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    await req(s.entries.delete(id));
    // The entry's long review goes with it (and comes back on undo).
    const longReview = (await req(s.longReviews.get(id))) || null;
    if (longReview) await req(s.longReviews.delete(id));
    const left = await req(s.entries.index('byTitle').count(cur.titleId));
    let work = null;
    // The snapshot goes with the last entry, unless a list still shows the title.
    const listed = left === 0 && (await req(s.rankings.getAll())).some(r => r.items.includes(cur.titleId));
    if (left === 0 && !listed) {
      work = await req(s.titles.get(cur.titleId));
      await req(s.titles.delete(cur.titleId));
    }
    return { cur, work, longReview };
  });
  c.entries.delete(id);
  sorted = null;
  if (removed.work) c.titles.delete(removed.work.id);
  emit();

  const expiresAt = Date.now() + UNDO_WINDOW_MS;
  let used = false;
  return {
    expiresAt,
    undo: async () => {
      if (used || Date.now() > expiresAt) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, 'Waktu untuk mengurungkan sudah habis.');
      used = true;
      await tx(['titles', 'entries', 'longReviews'], 'readwrite', async (s) => {
        if (removed.work) await req(s.titles.put(removed.work));
        await req(s.entries.put(removed.cur));
        if (removed.longReview) await req(s.longReviews.put(removed.longReview));
      });
      if (removed.work) c.titles.set(removed.work.id, removed.work);
      c.entries.set(id, removed.cur);
      sorted = null;
      emit();
      return view(c, removed.cur);
    },
  };
}

/** One entry with its title. */
export async function get(id) {
  const c = await load();
  const e = c.entries.get(id);
  if (!e) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
  return view(c, e);
}

/** Diary page: newest first, filtered. */
export async function listDiary({ page = 1, limit = 100, filter = {} } = {}) {
  const c = await load();
  sorted ||= [...c.entries.values()].sort(compareDiary);
  const items = filterEntries(sorted, c.titles, filter);
  const p = paginate(items, page, limit);
  return { ...p, items: p.items.map(e => view(c, e)) };
}

/**
 * All entries of one title plus average rating. For a series, `volumes` lists the volumes logged on their
 * own (oldest number first); the page also works when only volumes were logged.
 */
export async function listByTitle(titleId) {
  const c = await load();
  const volumes = [];
  if (seriesId(titleId) === titleId) {
    for (const w of c.titles.values()) {
      if (w.id === titleId || seriesId(w.id) !== titleId) continue;
      const own = [...c.entries.values()].filter(e => e.titleId === w.id);
      if (own.length) volumes.push({ work: w, count: own.length, avgRating: averageRating(own) });
    }
    volumes.sort((a, b) => a.work.volumeNumber - b.work.volumeNumber);
  }
  const work = c.titles.get(titleId) || (volumes.length ? withVolume(volumes[0].work, null) : null);
  if (!work) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
  const entries = [...c.entries.values()].filter(e => e.titleId === titleId).sort(compareDiary);
  const ratedVolumes = volumes.filter(v => v.avgRating != null);
  return {
    work, entries, avgRating: averageRating(entries), volumes,
    volumesAvg: averageRating(ratedVolumes.map(v => ({ rating: v.avgRating }))),
  };
}

/** True if an entry for this title already exists on this date (warning only). */
export async function checkDuplicate(titleId, finishedOn, exceptId) {
  const c = await load();
  for (const e of c.entries.values()) {
    if (e.titleId === titleId && e.finishedOn === finishedOn && e.id !== exceptId) return true;
  }
  return false;
}

/** Stored title snapshot, a manual title not saved yet, or null (lets the editor work offline). */
export async function getTitle(titleId) {
  const c = await load();
  return c.titles.get(titleId) || staged.get(titleId) || null;
}

/** Is this exact title in the collection? (getTitle also returns a manual title that is not saved yet.) */
export async function isStored(titleId) { return (await load()).titles.has(titleId); }

// Manual titles filled in but not yet saved with an entry. Kept in memory only, so a form that is
// abandoned leaves nothing behind (a title exists in the store only while an entry or list uses it).
const staged = new Map();

/** New key for a manual title. */
export const manualTitleId = () => `manual:${newId()}`;

/** Hold a manual title for the entry form. Returns the validated snapshot. */
export function stageTitle(raw) {
  const work = normalizeTitle({ ...raw, fetchedAt: Date.now() });
  if (work.source !== 'manual') throw new AppError(ErrorCode.VALIDATION_FAILED, 'Hanya judul manual.', { fields: { id: 'bukan judul manual' } });
  staged.set(work.id, work);
  return work;
}

/**
 * Manual titles are the user's own; Open Library names are often incomplete, so they may be corrected.
 * AniList and iTunes titles are refreshed from their source, which would undo a correction.
 */
export const canEditTitle = w => w?.source === 'manual' || w?.source === 'openlibrary';

/**
 * Change a title that is already in the collection (see canEditTitle).
 * @returns {Promise<object>} the saved snapshot
 */
export async function updateTitle(titleId, raw) {
  const work = normalizeTitle({ ...raw, id: titleId, fetchedAt: Date.now() });
  if (!canEditTitle(work)) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Judul ini mengikuti sumbernya.', { fields: { id: 'tidak bisa diubah' } });
  const c = await load();
  const changed = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    if (!await req(s.titles.get(titleId))) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
    await req(s.titles.put(work));
    if (work.kind !== 'album') return [];
    // Ratings of removed tracks go too: a track added later could get the same id.
    const ids = new Set(work.tracks.map(t => t.id));
    const out = [];
    for (const e of await req(s.entries.index('byTitle').getAll(titleId))) {
      const next = { ...e, trackRatings: cleanTrackRatings(e.trackRatings, ids) };
      if (Object.keys(next.trackRatings).length === Object.keys(e.trackRatings || {}).length) continue;
      await req(s.entries.put(next));
      out.push(next);
    }
    return out;
  });
  for (const e of changed) c.entries.set(e.id, e);
  if (changed.length) sorted = null;
  c.titles.set(titleId, work);
  staged.delete(titleId);
  emit();
  return work;
}

/** Number of entries per titleId (search results show "sudah dicatat"). */
export async function countsByTitle() {
  const c = await load();
  const m = new Map();
  for (const e of c.entries.values()) m.set(e.titleId, (m.get(e.titleId) || 0) + 1);
  return m;
}

/** Years that have entries, newest first (diary year filter). */
export async function finishedYears() {
  const c = await load();
  return [...new Set([...c.entries.values()].map(e => Number(e.finishedOn.slice(0, 4))))].sort((a, b) => b - a);
}

/** Kinds that have entries, in TITLE_KINDS order (diary kind filter). */
export async function usedKinds() {
  const c = await load();
  const present = new Set();
  for (const e of c.entries.values()) { const k = c.titles.get(e.titleId)?.kind; if (k) present.add(k); }
  return TITLE_KINDS.filter(k => present.has(k));
}

/** Titles that can go on a list, with their latest rating, best first. */
export async function listCandidates() {
  const c = await load();
  return candidates([...c.entries.values()]).map(x => ({ ...x, work: c.titles.get(x.titleId) })).filter(x => x.work);
}

/** Statistics over all entries, or one year and/or kind (see logic/stats.js). */
export async function stats(opts) {
  const c = await load();
  return computeStats([...c.entries.values()], c.titles, opts);
}

/** Counts for the settings/health view. */
export async function counts() {
  const c = await load();
  return { titles: c.titles.size, entries: c.entries.size };
}
