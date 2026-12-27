import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creatorLine, displayTitle, factLine, isTitleId, normalizeTitle, otherTitle, parseTitleId, seriesId, sourceLink, withVolume } from '../app/js/logic/titles.js';
import { parseRoute, href } from '../app/js/router.js';

const UUID = '0b6c3e1a-1f2d-4c5b-9a8e-7d6c5b4a3f21';
const MANUAL = `manual:${UUID}`;
const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('parseTitleId reads every key format and rejects the rest', () => {
  const p = (source, kind, sourceId, volumeNumber = null) => ({ source, kind, sourceId, volumeNumber });
  assert.deepEqual(parseTitleId('anilist-manga:30002'), p('anilist', 'manga', '30002'));
  assert.deepEqual(parseTitleId('anilist-manga:30002:v3'), p('anilist', 'manga', '30002', 3));
  assert.deepEqual(parseTitleId('ol-book:OL307247W'), p('openlibrary', 'book', 'OL307247W'));
  assert.deepEqual(parseTitleId('ol-comic:OL16799356W:v2'), p('openlibrary', 'comic', 'OL16799356W', 2));
  assert.deepEqual(parseTitleId('itunes:1097861387'), p('itunes', 'album', '1097861387'));
  assert.deepEqual(parseTitleId(MANUAL), p('manual', null, null));
  for (const bad of ['anilist:1', 'anilist-manga:0', 'anilist-manga:1:v0', 'ol-book:OL1W:v2', 'ol-book:307247', 'itunes:1:v1', 'manual:xyz', 21, null, '__proto__', 'itunes:1 ']) {
    assert.equal(isTitleId(bad), false, String(bad));
  }
});

test('normalizeTitle copies known fields only and checks cover hosts', () => {
  const raw = JSON.parse('{"__proto__":{"polluted":1},"id":"anilist-manga:5:v2","title":{"main":"  Test  ","english":"<b>x</b>"},"creators":[{"name":" A "},{"name":""},null,"x"],"cover":{"medium":"javascript:alert(1)","large":"https://s4.anilist.co/a.jpg","color":"red"},"genres":["A",3,""],"year":99999,"evil":true}');
  const t = normalizeTitle(raw, 1000);
  assert.equal({}.polluted, undefined);
  assert.equal('evil' in t, false);
  assert.equal(t.kind, 'manga');
  assert.equal(t.volumeNumber, 2);
  assert.equal(t.title.main, 'Test');
  assert.deepEqual(t.creators, [{ name: 'A', role: null }]);
  assert.deepEqual(t.cover, { medium: null, large: 'https://s4.anilist.co/a.jpg', color: null });
  assert.deepEqual([t.genres, t.year, t.fetchedAt], [['A'], null, 1000]);
  assert.ok('title' in fieldsOf(() => normalizeTitle({ id: 'itunes:1', title: {} })));
  assert.ok('kind' in fieldsOf(() => normalizeTitle({ id: 'itunes:1', kind: 'book', title: { main: 'x' } })));
  assert.ok('kind' in fieldsOf(() => normalizeTitle({ id: MANUAL, kind: 'film', title: { main: 'x' } })));
});

test('manual covers: only a JPEG data URL, never a remote address', () => {
  const at = medium => normalizeTitle({ id: MANUAL, kind: 'book', title: { main: 'x' }, cover: { medium } }).cover.medium;
  assert.equal(at('data:image/jpeg;base64,AAAA'), 'data:image/jpeg;base64,AAAA');
  for (const bad of ['data:image/svg+xml;base64,AAAA', 'https://example.com/a.jpg', 'data:image/jpeg;base64,A"onload=']) assert.equal(at(bad), null);
  assert.equal(normalizeTitle({ id: 'itunes:1', title: { main: 'x' }, cover: { medium: 'data:image/jpeg;base64,AAAA' } }).cover.medium, null);
});

test('volumes belong to manga and comics, tracks to albums', () => {
  const make = (kind, extra) => normalizeTitle({ id: MANUAL, kind, title: { main: 'x' }, ...extra });
  assert.equal(make('comic', { volumeNumber: 3 }).volumeNumber, 3);
  assert.equal(make('book', { volumeNumber: 3 }).volumeNumber, null);
  const tracks = [{ id: 't1', name: 'Satu' }, { id: 't1', name: 'Ganda' }, { id: 'bad id', name: 'x' }, { id: 't2', name: '' }];
  assert.deepEqual(make('album', { tracks }).tracks, [{ id: 't1', disc: 1, number: 1, name: 'Satu', durationMs: null }]);
  assert.deepEqual(make('manga', { tracks }).tracks, []);
});

test('withVolume switches between the series and one volume', () => {
  const series = normalizeTitle({ id: 'anilist-manga:5', title: { main: 'Bleach' }, volumes: 74 }, 9);
  const v = withVolume(series, 15);
  assert.deepEqual([v.id, v.volumeNumber, v.volumes, v.fetchedAt], ['anilist-manga:5:v15', 15, 74, 9]);
  assert.deepEqual(withVolume(v, null), series);
  assert.equal(seriesId(v.id), series.id);
  assert.equal(seriesId(MANUAL), MANUAL);
  const album = normalizeTitle({ id: 'itunes:1', title: { main: 'x' } });
  assert.equal(withVolume(album, 2), album);
  assert.equal(sourceLink(v).url, 'https://anilist.co/manga/5');
  assert.equal(sourceLink({ id: MANUAL, source: 'manual' }), null);
});

test('display lines', () => {
  assert.equal(displayTitle({ title: { main: 'Bleach' }, volumeNumber: 15 }), 'Bleach · Vol. 15');
  assert.equal(displayTitle({ title: { main: 'Bleach' }, volumeNumber: null }), 'Bleach');
  assert.equal(otherTitle({ title: { main: 'BLEACH', english: 'Bleach', native: null } }), null);
  assert.equal(displayTitle(undefined), 'Tanpa judul');
  assert.equal(creatorLine({ creators: ['A', 'B', 'C', 'D', 'A'].map(name => ({ name })) }), 'A, B, C, dkk.');
  assert.equal(factLine({ kind: 'album', year: 2000, tracks: [{}, {}] }), 'Album · 2000 · 2 lagu');
});

test('routes round-trip and bad addresses open the diary', () => {
  for (const [name, params] of [['diary', {}], ['search', {}], ['lists', {}], ['list', { listId: '00000000-0000-4000-8000-000000000001' }], ['listStory', { listId: '00000000-0000-4000-8000-000000000001' }],
    ['story', { entryId: '00000000-0000-4000-8000-000000000001' }], ['longReview', { entryId: '00000000-0000-4000-8000-000000000001' }], ['slides', { entryId: '00000000-0000-4000-8000-000000000001' }], ['entryNew', { titleId: 'ol-comic:OL5W:v2' }], ['entryDetail', { entryId: UUID }],
    ['entryEdit', { entryId: UUID }], ['title', { titleId: MANUAL }], ['titleEdit', { titleId: MANUAL }], ['manualNew', { kind: 'album' }]]) {
    assert.deepEqual(parseRoute(href(name, params)), { name, params, redirected: false });
  }
  for (const bad of ['#/judul/itunes:0', '#/judul/baru/film', '#/xyz']) assert.equal(parseRoute(bad).redirected, true, bad);
});
