// Lists: an ordered list of titles of any kind, with or without ranks. Pure: no DOM, no IndexedDB.
// Kind 'ranked': position 0 is number 1. Kind 'plain': the order is display order only.
// Stored in the IndexedDB store `rankings`.
import { AppError, ErrorCode } from '../errors.js';
import { isTitleId } from './titles.js';

export const KINDS = Object.freeze(['ranked', 'plain']);
export const KIND_LABEL = Object.freeze({ ranked: 'Berperingkat', plain: 'Tanpa peringkat' });
export const LIST_TITLE_MAX = 60;
/** Guard against corrupt data, not a product limit. */
export const LIST_MAX = 1000;
export const DEFAULT_TITLE = Object.freeze({ ranked: 'Favoritku', plain: 'List baru' });

/**
 * Validate and copy the editable fields of a list (only known fields, new objects).
 * Items: unique title ids (see titles.js), at most LIST_MAX.
 * @returns {{ title: string, kind: 'ranked'|'plain', items: string[] }}
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function validateRanking(input) {
  const fields = {};
  const kind = input?.kind;
  if (!KINDS.includes(kind)) fields.kind = 'ranked atau plain';
  const title = typeof input?.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (!title) fields.title = 'wajib diisi';
  else if (title.length > LIST_TITLE_MAX) fields.title = `maks ${LIST_TITLE_MAX} karakter`;
  const items = input?.items ?? [];
  if (!Array.isArray(items) || !items.every(isTitleId)) fields.items = 'daftar judul tidak valid';
  else if (new Set(items).size !== items.length) fields.items = 'judul ganda';
  else if (items.length > LIST_MAX) fields.items = `maks ${LIST_MAX} judul`;
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, undefined, { fields });
  return { title, kind, items: [...items] };
}

/** Move the item at `from` to `to` (both clamped). Returns a new array. */
export function moveItem(items, from, to) {
  const out = [...items];
  if (from < 0 || from >= out.length) return out;
  const t = Math.max(0, Math.min(out.length - 1, to));
  const [x] = out.splice(from, 1);
  out.splice(t, 0, x);
  return out;
}

/** titleIds that leave the ranking set when `before` becomes `after` (for snapshot clean-up). */
export function removedIds(before, after) {
  const keep = new Set(after);
  return before.filter(id => !keep.has(id));
}

/**
 * Candidates for a list: every title in the collection with its latest rating, best first.
 * @param {Array<{id:string, titleId:string, rating:number|null, finishedOn:string, createdAt:number}>} entries
 */
export function candidates(entries) {
  const best = new Map();
  for (const e of entries) {
    const prev = best.get(e.titleId);
    if (!prev || e.finishedOn > prev.finishedOn || (e.finishedOn === prev.finishedOn && e.createdAt > prev.createdAt)) best.set(e.titleId, e);
  }
  return [...best.values()]
    .map(e => ({ titleId: e.titleId, entryId: e.id, rating: e.rating, finishedOn: e.finishedOn }))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.finishedOn > a.finishedOn ? 1 : b.finishedOn < a.finishedOn ? -1 : 0));
}
