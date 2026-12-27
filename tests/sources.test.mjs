import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from '../app/js/sources/http.js';
import { createSources } from '../app/js/sources.js';
import { genresFrom, mapDoc } from '../app/js/sources/openlibrary.js';
import { mapAlbum } from '../app/js/sources/itunes.js';
import { mapMedia } from '../app/js/sources/anilist.js';
import { readIsbn, splitVolume } from '../app/js/logic/isbn.js';
import { SNAPSHOT_MAX_AGE_MS } from '../app/js/logic/rules.js';

const reply = (status, body) => ({ status, ok: status < 400, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const http = (fetch, extra) => createHttp({ fetch, sleep: async () => {}, isOnline: () => true, ...extra });
const code = async p => { try { await p; } catch (e) { return typeof e.code === 'string' ? e.code : e.name; } return 'ok'; };

const BERSERK = { id: 30002, title: { romaji: 'Berserk', english: 'Berserk', native: 'ベルセルク' }, countryOfOrigin: 'JP', format: 'MANGA', startDate: { year: 1989 }, volumes: null, genres: ['Action'],
  coverImage: { large: 'https://s4.anilist.co/l.jpg', extraLarge: 'https://s4.anilist.co/x.jpg', color: '#d6861a' },
  staff: { edges: [{ role: 'Story & Art (vols 1-41)', node: { name: { full: 'Kentarou Miura' } } }, { role: 'Translator (Polish)', node: { name: { full: 'X' } } }] } };
const YEAR_ONE = { key: '/works/OL253475W', title: 'Batman', subtitle: 'Year One', author_name: ['Frank Miller'], cover_i: 2996338, first_publish_year: 1986, number_of_pages_median: 144, subject: ['Comics & graphic novels, superheroes', 'nyt:x'],
  editions: { docs: [{ title: 'Batman', subtitle: 'Tahun Pertama', cover_i: 749311 }] } };
const OKC = { wrapperType: 'collection', collectionId: 1097861387, collectionName: 'OK Computer', artistName: 'Radiohead', releaseDate: '1997-05-21T07:00:00Z', primaryGenreName: 'Alternative', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a.png/100x100bb.jpg' };
const song = (trackId, discNumber, trackNumber, trackName) => ({ wrapperType: 'track', kind: 'song', trackId, discNumber, trackNumber, trackName, trackTimeMillis: 1000 });

test('http: errors, 404, one retry, cancel', async () => {
  assert.deepEqual(await http(async () => reply(200, '\n\n{"a":1}'))('u'), { a: 1 });
  assert.equal(await http(async () => reply(404, ''))('u'), null);
  assert.equal(await code(http(async () => reply(429, ''))('u')), 'RATE_LIMITED');
  assert.equal(await code(http(async () => reply(403, ''))('u', { limitStatus: [403] })), 'RATE_LIMITED');
  assert.equal(await code(http(async () => reply(500, ''))('u')), 'UPSTREAM_ERROR');
  assert.equal(await code(http(async () => reply(200, '<html>'))('u')), 'UPSTREAM_ERROR');
  assert.equal(await code(http(null, { isOnline: () => false })('u')), 'NETWORK_OFFLINE');
  let n = 0;
  assert.deepEqual(await http(async () => { if (n++ === 0) throw new TypeError('x'); return reply(200, {}); })('u'), {});
  n = 0;
  assert.equal(await code(http(async () => { n += 1; throw new TypeError('x'); })('u')), 'NETWORK_OFFLINE');
  assert.equal(n, 2);
  const abort = new DOMException('x', 'AbortError');
  assert.equal(await code(http(async () => { throw abort; })('u')), 'AbortError');
});

test('AniList: makers only, English names for manhwa', () => {
  const w = mapMedia(BERSERK, 5);
  assert.deepEqual([w.id, w.title.main, w.year, w.format, w.cover.medium], ['anilist-manga:30002', 'Berserk', 1989, null, 'https://s4.anilist.co/l.jpg']);
  assert.deepEqual(w.creators.map(p => p.name), ['Kentarou Miura']);
  const k = mapMedia({ ...BERSERK, countryOfOrigin: 'KR', title: { romaji: 'Na Honjaman Level Up', english: 'Solo Leveling' } });
  assert.deepEqual([k.title.main, k.format], ['Solo Leveling', 'Manhwa']);
});

test('Open Library: subtitle joins the title, an ISBN shows its own edition', () => {
  assert.equal(mapDoc(YEAR_ONE, 'comic').title.main, 'Batman: Year One');
  const ed = mapDoc(YEAR_ONE, 'comic', { edition: true });
  assert.deepEqual([ed.id, ed.title.main, ed.cover.medium], ['ol-comic:OL253475W', 'Batman: Tahun Pertama', 'https://covers.openlibrary.org/b/id/749311-M.jpg']);
  assert.equal(mapDoc({ key: '/works/OL1W', title: 'X', subtitle: 'A Novel' }, 'book').title.main, 'X');
  assert.deepEqual(genresFrom(['Fiction, science fiction, general', 'Fantasy fiction', 'Indonesia', 'nyt:history=1']), ['Fantasy', 'Science fiction', 'Fiction']);
  assert.deepEqual(genresFrom(undefined), []);
});

test('iTunes: cover sizes, format suffix, tracks', () => {
  const w = mapAlbum(OKC, [song(9, 1, 1, 'Airbag')]);
  assert.deepEqual([w.id, w.year, w.cover.large], ['itunes:1097861387', 1997, 'https://is1-ssl.mzstatic.com/image/thumb/a.png/1000x1000bb.jpg']);
  assert.deepEqual(w.tracks, [{ id: '9', disc: 1, number: 1, name: 'Airbag', durationMs: 1000 }]);
  const s = mapAlbum({ ...OKC, collectionName: 'Creep - EP' });
  assert.deepEqual([s.title.main, s.format], ['Creep', 'EP']);
});

test('ISBN and volume reading', () => {
  assert.deepEqual(readIsbn('ISBN 978-1-4012-0752-6'), { isbn: '9781401207526', ok: true });
  assert.deepEqual(readIsbn('0-8044-2957-X'), { isbn: '080442957X', ok: true });
  assert.equal(readIsbn('9781401207527').ok, false);
  for (const t of ['1984', 'Bumi Manusia', '2001 9 1', '1234567890123', '']) assert.equal(readIsbn(t), null, t);
  assert.deepEqual(splitVolume('Bleach vol 15'), { name: 'Bleach', volume: 15 });
  assert.deepEqual(splitVolume('One Piece, Vol. 3: Sesuatu'), { name: 'One Piece', volume: 3 });
  assert.deepEqual(splitVolume('Naruto 7'), { name: 'Naruto', volume: 7 });
  assert.deepEqual(splitVolume('Berserk'), { name: 'Berserk', volume: null });
});

/** Answers by address and records every request. */
function fake({ stored = null } = {}) {
  const calls = [];
  const s = createSources({
    getStored: async () => stored,
    http: async (url, opts) => {
      calls.push(url);
      const u = new URL(url);
      if (u.host === 'graphql.anilist.co') return { data: opts.body.variables.id ? { Media: BERSERK } : { Page: { media: [BERSERK, BERSERK, { id: 0 }] } } };
      if (u.host === 'openlibrary.org') return { docs: u.searchParams.get('q').startsWith('isbn:') ? [{ ...YEAR_ONE, editions: { docs: [{ title: 'Berserk vol 3' }] } }] : u.searchParams.get('q').includes('subject:') ? [] : [YEAR_ONE] };
      if (u.searchParams.get('country') === 'ID') return { results: [] };
      return { results: u.pathname === '/lookup' ? [OKC, song(2, 2, 1, 'C'), song(1, 1, 2, 'B'), song(3, 1, 1, 'A')] : [OKC] };
    },
  });
  return { s, calls };
}

test('search: duplicates and broken results dropped; comics retry without the subject filter', async () => {
  const { s, calls } = fake();
  assert.deepEqual((await s.search('manga', 'berserk')).items.map(w => w.id), ['anilist-manga:30002']);
  assert.equal((await s.search('comic', 'batman: "year" one')).items.length, 1);
  assert.equal(new URL(calls.at(-1)).searchParams.get('q'), 'batman year one');
  assert.equal(await code(s.search('book', '9781401207527')), 'VALIDATION_FAILED');
});

test('manga by ISBN: Open Library names the volume, AniList gives the series', async () => {
  const { s } = fake();
  const r = await s.search('manga', '9781401207526');
  assert.deepEqual(r.items.map(w => [w.id, w.volumeNumber]), [['anilist-manga:30002:v3', 3]]);
  assert.match(r.note, /Berserk vol 3/);
});

test('loadTitle: albums get tracks in order from the second store; searched titles need no request', async () => {
  const { s, calls } = fake();
  await s.search('album', 'ok computer');
  const w = await s.loadTitle('itunes:1097861387');
  assert.deepEqual(w.tracks.map(t => t.name), ['A', 'B', 'C']);
  await s.search('manga', 'berserk');
  const n = calls.length;
  assert.equal((await s.loadTitle('anilist-manga:30002:v5')).volumeNumber, 5);
  assert.equal(calls.length, n);
});

test('loadTitle: fresh or corrected copies stay, stale ones are kept when the source fails', async () => {
  const old = { id: 'x', fetchedAt: Date.now() - SNAPSHOT_MAX_AGE_MS - 1 };
  const fresh = { id: 'x', fetchedAt: Date.now() };
  const down = stored => createSources({ getStored: async () => stored, http: async () => { throw Object.assign(new Error('x'), { code: 'NETWORK_OFFLINE' }); } });
  assert.equal(await fake({ stored: fresh }).s.loadTitle('itunes:1'), fresh);
  assert.equal(await fake({ stored: old }).s.loadTitle('ol-book:OL1W'), old);
  assert.equal(await down(old).loadTitle('itunes:1'), old);
  const rated = { ...old, tracks: [{ id: '1' }] };
  assert.equal(await fake({ stored: rated }).s.loadTitle('itunes:1097861387'), rated);
  assert.equal(await code(down(null).loadTitle('itunes:1')), 'NETWORK_OFFLINE');
});
