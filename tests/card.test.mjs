import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardFacts, cardFileName, contrast, countLabel, favoriteTracks, finishedLine, listFileName, OBI, themeColors, wrapText } from '../app/js/logic/card.js';
import { SECTION_TITLES } from '../app/js/logic/longreview.js';
import { TITLE_KINDS } from '../app/js/logic/titles.js';

const mono = s => s.length * 10;

test('wrapText wraps, splits long words, and marks cut text', () => {
  assert.deepEqual(wrapText('satu dua tiga', 80, mono), ['satu dua', 'tiga']);
  assert.deepEqual(wrapText('abcdefghij', 40, mono), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(wrapText('satu dua tiga empat', 80, mono, 1), ['satu…']);
  assert.deepEqual(wrapText('satu', 80, mono, 0), []);
  assert.deepEqual(wrapText('', 80, mono), []);
});

test('text stays readable on every theme and obi', () => {
  for (const color of ['#ffffff', '#ffff00', '#000000', null]) assert.ok(contrast(themeColors('cover', color).bg, '#ffffff') >= 7);
  for (const t of ['dark', 'light']) { const c = themeColors(t); assert.ok(contrast(c.bg, c.mute) >= 4.5); }
  for (const k of TITLE_KINDS) {
    assert.ok(contrast(OBI[k].bg, OBI[k].ink) >= 4.5, k);
    assert.ok(SECTION_TITLES[k].length > 0, k);
  }
});

test('facts, dates, and counts', () => {
  assert.equal(cardFacts({ kind: 'album', year: 1997, tracks: [{}, {}] }, true), '1997 · 2 lagu · dengar ulang');
  assert.equal(cardFacts({ kind: 'manga', format: 'Manhwa', volumes: 5 }), 'Manhwa · 5 volume');
  const e = (kind, status) => ({ finishedOn: '2026-01-03', status, work: { kind } });
  assert.equal(finishedLine(e('book', 'completed')), 'Selesai dibaca 3 Januari 2026');
  assert.equal(finishedLine(e('album', 'completed')), 'Didengar 3 Januari 2026');
  assert.equal(finishedLine(e('comic', 'dropped')), 'Berhenti dibaca 3 Januari 2026');
  assert.equal(countLabel([{ kind: 'album' }, { kind: 'album' }]), '2 album');
  assert.equal(countLabel([{ kind: 'album' }, { kind: 'book' }]), '2 judul');
});

test('favoriteTracks keeps album order and the limit', () => {
  const entry = {
    work: { tracks: ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase() })) },
    trackRatings: { c: { rating: 90, favorite: true }, a: { rating: null, favorite: true }, b: { rating: 100, favorite: false } },
  };
  assert.deepEqual(favoriteTracks(entry), [{ name: 'A', rating: null }, { name: 'C', rating: 90 }]);
  assert.equal(favoriteTracks(entry, 1).length, 1);
  assert.deepEqual(favoriteTracks({ work: {} }), []);
});

test('file names', () => {
  assert.equal(cardFileName('Bumi Manusia: é', '2026-01-03'), 'sampul-bumi-manusia-e-2026-01-03.png');
  assert.equal(listFileName('★★'), 'sampul-list-tanpa-nama.png');
});
