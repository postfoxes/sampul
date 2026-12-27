import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats, ratingBucket } from '../app/js/logic/stats.js';

const titles = new Map([
  ['b', { kind: 'book', genres: ['Drama', 'History'] }], ['m', { kind: 'manga', genres: ['Drama', 'Drama'] }], ['a', { kind: 'album', genres: ['Rock'] }],
]);
const e = (titleId, finishedOn, rating, extra = {}) => ({ titleId, finishedOn, rating, status: 'completed', liked: false, repeat: false, ...extra });
const ENTRIES = [
  e('b', '2025-03-01', 85, { liked: true }), e('b', '2026-01-10', 90, { repeat: true }), e('m', '2026-01-20', 61),
  e('a', '2026-07-05', null, { status: 'dropped' }), e('a', '2024-12-31', 100, { status: 'ongoing' }),
];

test('ratings fall in buckets 1-10', () => {
  assert.deepEqual([10, 19, 20, 61, 99, 100].map(ratingBucket), [1, 1, 2, 6, 9, 10]);
});

test('totals over everything', () => {
  const s = computeStats(ENTRIES, titles);
  assert.deepEqual([s.total, s.titles, s.rated, s.average, s.liked, s.repeat], [5, 3, 4, 84, 1, 1]);
  assert.deepEqual(s.byKind, { book: 2, manga: 1, comic: 0, album: 2 });
  assert.deepEqual(s.status, { completed: 3, ongoing: 1, dropped: 1 });
  assert.deepEqual(s.ratingHistogram.map(b => b.count), [0, 0, 0, 0, 0, 1, 0, 1, 1, 1]);
  assert.deepEqual(s.perPeriod.map(p => [p.key, p.count, p.average]), [[2026, 3, 76], [2025, 1, 85], [2024, 1, 100]]);
  assert.deepEqual(s.topGenres[0], { key: 'Drama', genre: 'Drama', count: 3, average: 79 });
});

test('one year and one kind; the kind totals keep showing all kinds of that year', () => {
  const s = computeStats(ENTRIES, titles, { year: 2026, kind: 'book' });
  assert.equal(s.total, 1);
  assert.deepEqual(s.byKind, { book: 1, manga: 1, comic: 0, album: 1 });
  assert.equal(s.perPeriod.length, 12);
  assert.deepEqual(s.perPeriod[0], { key: 1, count: 1, average: 90 });
});
