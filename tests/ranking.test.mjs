import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRanking, moveItem, removedIds, candidates, KINDS, LIST_MAX, LIST_TITLE_MAX } from '../app/js/logic/ranking.js';
import { AppError } from '../app/js/errors.js';

const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.ok(e instanceof AppError); assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('validateRanking copies known fields and trims the title', () => {
  const r = validateRanking({ title: '  Top   10 2026 ', kind: 'ranked', items: ['anilist-manga:3', 'itunes:1', 'manual:00000000-0000-4000-8000-000000000000'], __proto__: { evil: 1 }, extra: 'x' });
  assert.deepEqual(r, { title: 'Top 10 2026', kind: 'ranked', items: ['anilist-manga:3', 'itunes:1', 'manual:00000000-0000-4000-8000-000000000000'] });
  assert.equal(Object.getPrototypeOf(r), Object.prototype);
});

test('validateRanking rejects bad kind, title, items and too many items', () => {
  assert.deepEqual(Object.keys(fieldsOf(() => validateRanking({ title: '', kind: 'x', items: [] }))).sort(), ['kind', 'title']);
  assert.ok(fieldsOf(() => validateRanking({ title: 'a'.repeat(LIST_TITLE_MAX + 1), kind: 'plain' })).title);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'plain', items: ['anilist-manga:1', 'anilist-manga:1'] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'plain', items: ['anilist-manga:1', 2] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'plain', items: ['anilist-manga:0'] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'plain', items: Array.from({ length: LIST_MAX + 1 }, (_, i) => `anilist-manga:${i + 1}`) })).items);
});

test('any number of titles', () => {
  const many = Array.from({ length: 150 }, (_, i) => `anilist-manga:${i + 1}`);
  assert.equal(validateRanking({ title: 'A', kind: 'plain', items: many }).items.length, 150);
  assert.deepEqual([...KINDS], ['ranked', 'plain']);
});

test('moveItem moves and clamps', () => {
  assert.deepEqual(moveItem([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
  assert.deepEqual(moveItem([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]);
  assert.deepEqual(moveItem([1, 2, 3], 1, 99), [1, 3, 2]);
  assert.deepEqual(moveItem([1, 2, 3], 5, 0), [1, 2, 3]);
});

test('removedIds lists what left', () => {
  assert.deepEqual(removedIds([5, 4, 3, 2, 1], [5, 4, 3]), [2, 1]);
});

test('candidates: one per title, latest entry wins, best rating first', () => {
  const list = candidates([
    { titleId: 'anilist-manga:1', rating: 60, finishedOn: '2025-01-01', createdAt: 1 },
    { titleId: 'anilist-manga:1', rating: 90, finishedOn: '2026-01-01', createdAt: 2 },   // newer: counts
    { titleId: 'anilist-manga:2', rating: 95, finishedOn: '2024-01-01', createdAt: 3 },
    { titleId: 'anilist-manga:3', rating: null, finishedOn: '2026-06-01', createdAt: 4 },
    { titleId: 'anilist-manga:4', rating: 90, finishedOn: '2026-03-01', createdAt: 5 },
  ]);
  assert.deepEqual(list.map(c => [c.titleId, c.rating]), [['anilist-manga:2', 95], ['anilist-manga:4', 90], ['anilist-manga:1', 90], ['anilist-manga:3', null]]);
});
