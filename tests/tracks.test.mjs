import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTrackRatings, formatDuration, mergeTrackRatings, parseTrackLines, trackSummary, tracksToText } from '../app/js/logic/tracks.js';

const names = text => parseTrackLines(text).map(t => t.name);

test('reads numbers and durations, skips blank lines', () => {
  assert.deepEqual(parseTrackLines('1. Airbag 4:44\r\n\n02 - Paranoid Android (6:27)\n'), [
    { id: 't1', disc: 1, number: 1, name: 'Airbag', durationMs: 284000 },
    { id: 't2', disc: 1, number: 2, name: 'Paranoid Android', durationMs: 387000 },
  ]);
  assert.deepEqual(names('1 Satu\n2 Dua'), ['Satu', 'Dua']);
  assert.deepEqual(parseTrackLines(''), []);
});

test('numbers that belong to a song name stay', () => {
  assert.deepEqual(names('7 Rings\n99 Problems'), ['7 Rings', '99 Problems']);
  assert.deepEqual(names('1 Thing'), ['1 Thing']);
  assert.deepEqual(names('4:44'), ['4:44']);
});

test('editing keeps ids by name, so track ratings survive reordering', () => {
  const old = parseTrackLines('Airbag 4:44\nLucky\nLucky');
  const next = parseTrackLines('Lucky\nBaru\nairbag', old);
  assert.deepEqual(next.map(t => t.id), ['t2', 't4', 't1']);
  assert.equal(next[2].durationMs, 284000);
  assert.deepEqual(parseTrackLines(tracksToText(old), old), old);
});

test('a corrected name keeps its id; a replaced track in a longer list does not', () => {
  const old = parseTrackLines('Sefia 5:07\nDua');
  assert.deepEqual(parseTrackLines('Sephia\nDua', old).map(t => [t.id, t.durationMs]), [['t1', 307000], ['t2', null]]);
  assert.deepEqual(parseTrackLines('Baru\nDua\nTiga', old).map(t => t.id), ['t3', 't2', 't4']);
});

test('cleanTrackRatings keeps valid marks of known tracks only', () => {
  const raw = JSON.parse('{"a":{"rating":85,"favorite":true,"x":1},"b":{"rating":8.5},"c":{"rating":null,"favorite":false},"d":{"favorite":true},"__proto__":{"rating":50},"e":7}');
  assert.deepEqual(cleanTrackRatings(raw), { a: { rating: 85, favorite: true }, d: { rating: null, favorite: true } });
  assert.deepEqual(Object.keys(cleanTrackRatings(raw, new Set(['a']))), ['a']);
  assert.deepEqual(cleanTrackRatings(null), {});
});

test('track summary and merge over several entries', () => {
  const tracks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const one = { a: { rating: 80, favorite: false }, gone: { rating: 10, favorite: true } };
  const two = { a: { rating: 90, favorite: true }, b: { rating: null, favorite: true } };
  assert.deepEqual(trackSummary(tracks, one), { total: 3, rated: 1, average: 80, favorites: 0 });
  assert.deepEqual(trackSummary(tracks, undefined), { total: 3, rated: 0, average: null, favorites: 0 });
  const m = mergeTrackRatings([one, two, undefined]);
  assert.deepEqual([m.a, m.b], [{ rating: 85, favorite: true }, { rating: null, favorite: true }]);
});

test('formatDuration', () => {
  assert.equal(formatDuration(61000), '1:01');
  assert.equal(formatDuration(null), '');
});
