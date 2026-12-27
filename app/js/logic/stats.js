// Collection statistics. Pure: no DOM, no IndexedDB. Every entry counts once, so a series and one of
// its volumes are two entries (docs/design/design.md, "Aturan").
import { averageRating } from './rules.js';
import { TITLE_KINDS } from './titles.js';

export const TOP_GENRES = 8;

/** Rating bucket 1–10 for a stored rating in tenths (10–100): 1,0–1,9 -> 1 … 9,0–9,9 -> 9, 10,0 -> 10. */
export const ratingBucket = r => Math.min(10, Math.floor(r / 10));

/**
 * @param {Array<{titleId:string, rating:number|null, status:string, finishedOn:string, liked:boolean, repeat:boolean}>} entries
 * @param {Map<string, {genres?: string[]}>} titleById
 * @param {{ year?: number|null, kind?: string|null }} [opts] limit to one kind and/or one year; perPeriod is then per month
 */
export function computeStats(entries, titleById, { year = null, kind = null } = {}) {
  const inYear = year ? entries.filter(e => e.finishedOn.startsWith(`${year}-`)) : entries;
  // Entries per kind for the chosen year, before the kind filter (the kind picker shows them all).
  const byKind = Object.fromEntries(TITLE_KINDS.map(k => [k, 0]));
  for (const e of inYear) { const k = titleById.get(e.titleId)?.kind; if (k in byKind) byKind[k] += 1; }
  const list = kind ? inYear.filter(e => titleById.get(e.titleId)?.kind === kind) : inYear;
  const total = list.length;
  const rated = list.filter(e => e.rating != null);

  const ratingHistogram = Array.from({ length: 10 }, (_, i) => ({ bucket: i + 1, count: 0 }));
  for (const e of rated) ratingHistogram[ratingBucket(e.rating) - 1].count += 1;

  const periods = new Map();
  const genres = new Map();
  const status = { completed: 0, ongoing: 0, dropped: 0 };
  const titles = new Set();
  let liked = 0, repeat = 0;
  for (const e of list) {
    const key = year ? Number(e.finishedOn.slice(5, 7)) : Number(e.finishedOn.slice(0, 4));
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(e);
    for (const g of new Set(titleById.get(e.titleId)?.genres || [])) {
      if (!genres.has(g)) genres.set(g, []);
      genres.get(g).push(e);
    }
    if (e.status in status) status[e.status] += 1;
    titles.add(e.titleId);
    if (e.liked) liked += 1;
    if (e.repeat) repeat += 1;
  }

  const row = (key, items) => ({ key, count: items.length, average: averageRating(items) });
  let perPeriod;
  if (year) perPeriod = Array.from({ length: 12 }, (_, i) => row(i + 1, periods.get(i + 1) || []));
  else perPeriod = [...periods].sort((a, b) => b[0] - a[0]).map(([k, items]) => row(k, items));

  const topGenres = [...genres]
    .map(([g, items]) => ({ ...row(g, items), genre: g }))
    .sort((a, b) => b.count - a.count || (b.average ?? -1) - (a.average ?? -1) || a.genre.localeCompare(b.genre))
    .slice(0, TOP_GENRES);

  return {
    year, kind, byKind, total, titles: titles.size, rated: rated.length, average: averageRating(rated), liked, repeat, status,
    ratingHistogram, perPeriod, topGenres,
  };
}
