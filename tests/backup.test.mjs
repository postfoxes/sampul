import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_FORMAT, REMIND_AFTER_MS, backupFileName, buildBackup, needsBackupReminder, parseBackup, planMerge } from '../app/js/logic/backup.js';
import { normalizeTitle } from '../app/js/logic/titles.js';

const TODAY = '2026-12-27';
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const manga = normalizeTitle({ id: 'anilist-manga:30002:v3', title: { main: 'Berserk' } }, 1000);
const album = normalizeTitle({ id: 'itunes:1097861387', title: { main: 'OK Computer' }, tracks: [{ id: '11', name: 'Airbag' }, { id: '12', name: 'Let Down' }] }, 1000);
const picture = `data:image/jpeg;base64,${'A'.repeat(400)}`;
const manual = normalizeTitle({ id: `manual:${uid(9)}`, kind: 'comic', title: { main: 'Si Buta' }, cover: { medium: picture, large: picture } }, 1000);
const entry = (n, work, extra = {}) => ({ id: uid(n), titleId: work.id, rating: 80, status: 'completed', finishedOn: '2026-12-01', liked: false, repeat: false, review: 'Bagus.', spoiler: false, ...(work.kind === 'album' ? { trackRatings: {} } : {}), createdAt: 5000, updatedAt: 5000, ...extra });
const long = n => ({ entryId: uid(n), mode: 'sections', hook: 'Pembuka', pullQuote: '', theme: 'dark', ratio: '3:4', sections: [{ id: 's1', title: 'Cerita', body: 'Isi.', rating: 90, spoiler: false }], slides: [], createdAt: 6000, updatedAt: 6000 });
const list = (n, items) => ({ id: uid(n), title: 'Terbaik', kind: 'ranked', items, createdAt: 7000, updatedAt: 7000 });
const file = (data, extra = {}) => JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, appVersion: '0.5.0', exportedAt: '2026-12-27T09:00:00+07:00', data, ...extra });
const parse = text => parseBackup(text, { schemaVersion: 1, today: TODAY });

test('round trip keeps volumes, track ratings, own pictures, long reviews and lists', () => {
  const data = {
    titles: [manga, album, manual],
    entries: [entry(1, manga), entry(2, album, { trackRatings: { 11: { rating: 95, favorite: true } } })],
    longReviews: [long(1)], rankings: [list(5, [manual.id, album.id])],
  };
  const p = parse(JSON.stringify(buildBackup(data, { schemaVersion: 1, appVersion: '0.5.0' })));
  assert.deepEqual({ titles: p.titles, entries: p.entries, longReviews: p.longReviews, rankings: p.rankings }, data);
  assert.deepEqual(p.skipped, []);
});

test('other files are refused; a Cinescope backup is named', () => {
  const code = c => e => e.code === c;
  assert.throws(() => parse('bukan json'), code('IMPORT_INVALID_FILE'));
  assert.throws(() => parse('[]'), code('IMPORT_INVALID_FILE'));
  assert.throws(() => parse(file({ titles: {} })), code('IMPORT_INVALID_FILE'));
  assert.throws(() => parse(file({}, { schemaVersion: 2 })), code('IMPORT_UNSUPPORTED_VERSION'));
  assert.throws(() => parse(file({}, { format: 'cinescope-backup', schemaVersion: 5 })), /Cinescope/);
});

test('bad records are skipped and reported, the rest is kept', () => {
  const p = parse(file({
    titles: [manga, album, { id: 'anilist:1', title: { main: 'Anime' } }],
    entries: [
      entry(1, manga), entry(1, manga), entry(2, manga, { rating: 101 }), entry(3, manga, { finishedOn: '2999-01-01' }),
      { ...entry(4, manga), titleId: 'itunes:5' }, { ...entry(5, manga), id: '<script>' }, 'teks',
      entry(6, album, { trackRatings: { 11: { rating: 500, favorite: true }, 99: { rating: 80, favorite: false } } }),
    ],
    longReviews: [long(1), long(8)],
    rankings: [list(5, [manga.id, 'itunes:5'])],
  }));
  assert.deepEqual(p.entries.map(e => e.id), [uid(1), uid(6)]);
  assert.deepEqual(p.entries[1].trackRatings, { 11: { rating: null, favorite: true } });
  assert.deepEqual(p.rankings[0].items, [manga.id]);
  assert.deepEqual(p.longReviews.map(r => r.entryId), [uid(1)]);
  assert.equal(p.skipped.length, 8);
});

test('only known fields are copied and prototypes stay clean', () => {
  const raw = JSON.stringify(entry(1, manga)).replace('{', '{"__proto__":{"isAdmin":true},"extra":1,');
  const p = parse(`{"format":"${BACKUP_FORMAT}","schemaVersion":1,"data":{"__proto__":{"polluted":1},"titles":[${JSON.stringify(manga)}],"entries":[${raw}]}}`);
  assert.equal({}.polluted, undefined);
  assert.equal(p.entries[0].isAdmin, undefined);
  assert.deepEqual(Object.keys(p.entries[0]).sort(), Object.keys(entry(1, manga)).sort());
});

test('merge adds what is new and never overwrites entries or lists', () => {
  const newer = { ...album, fetchedAt: 2000 };
  const parsed = { titles: [manga, newer], entries: [entry(1, manga), entry(2, album)], longReviews: [long(1), long(2)], rankings: [list(5, [album.id]), list(6, [manga.id])] };
  const plan = planMerge({ entryIds: new Set([uid(1)]), titleById: new Map([[manga.id, manga], [album.id, album]]), longReviewIds: new Set([uid(1)]), rankingIds: new Set([uid(5)]) }, parsed);
  assert.deepEqual(plan.entries.map(e => e.id), [uid(2)]);
  assert.ok(plan.titles.includes(newer));
  assert.deepEqual(plan.longReviews.map(r => r.entryId), [uid(2)]);
  assert.deepEqual(plan.rankings.map(r => r.id), [uid(6)]);
  assert.equal(plan.skippedExisting, 1);
});

test('backup reminder and file name', () => {
  const now = 100 * REMIND_AFTER_MS;
  const e = at => [{ createdAt: at, updatedAt: at }];
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: [], now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: e(now - 1000), now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: e(now - REMIND_AFTER_MS - 1), now }), true);
  assert.equal(needsBackupReminder({ lastBackupAt: now - REMIND_AFTER_MS - 5, entries: e(now - REMIND_AFTER_MS - 9), now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: now - REMIND_AFTER_MS - 5, entries: e(now - 9), now }), true);
  assert.equal(backupFileName(new Date(2026, 11, 7)), 'sampul-2026-12-07.json');
});
