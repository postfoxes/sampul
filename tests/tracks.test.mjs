import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, parseTrackLines, tracksToText } from '../app/js/logic/tracks.js';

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

test('formatDuration', () => {
  assert.equal(formatDuration(61000), '1:01');
  assert.equal(formatDuration(null), '');
});
