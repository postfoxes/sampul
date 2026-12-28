// Pure helpers for Story cards and slides (no DOM): text wrapping, colours, words, file names.
import { KIND_LABEL } from './titles.js';

export const CARD_W = 1080;
export const CARD_H = 1920;
export const SAFE_TOP = 250;    // Instagram covers about 250 px at the top and bottom
export const SAFE_BOTTOM = 250;
export const THEMES = ['cover', 'dark', 'light'];
export const TRACKS_ON_CARD = 5;

/**
 * Greedy word wrap. `measure(str)` returns width in px. Words longer than a line are split by character.
 * When more than `maxLines` lines are needed the last kept line ends with "…".
 * @returns {string[]}
 */
export function wrapText(text, maxWidth, measure, maxLines = Infinity) {
  if (maxLines < 1) return [];
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  const pushWord = (w) => {
    const next = line ? `${line} ${w}` : w;
    if (measure(next) <= maxWidth) { line = next; return; }
    if (line) lines.push(line);
    if (measure(w) <= maxWidth) { line = w; return; }
    let part = '';
    for (const ch of w) {
      if (measure(part + ch) > maxWidth && part) { lines.push(part); part = ch; } else part += ch;
    }
    line = part;
  };
  words.forEach(pushWord);
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  // Drop whole words first so the line does not end mid-word; fall back to characters.
  while (last.includes(' ') && measure(`${last}…`) > maxWidth) last = last.slice(0, last.lastIndexOf(' '));
  while (last && measure(`${last}…`) > maxWidth) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last.replace(/[\s.,;:!?-]+$/, '')}…`;
  return kept;
}

// ---------- colours ----------

/** Obi colour and the text on it, per kind (same values as app.css). */
export const OBI = Object.freeze({
  book: { bg: '#1c6b50', ink: '#ffffff' },
  manga: { bg: '#c22f22', ink: '#ffffff' },
  comic: { bg: '#2450b8', ink: '#ffffff' },
  album: { bg: '#f0b429', ink: '#14181d' },
});

const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgbToHex = (rgb) => `#${rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Colours for a theme. `cover` darkens the cover colour until white text has at least 7:1 contrast,
 * so every card stays readable whatever the artwork.
 */
export function themeColors(theme, coverColor) {
  if (theme === 'light') return { bg: '#eef1f3', ink: '#14181d', mute: '#56606a', rule: '#c2cad1', board: '#14181d', heart: '#b3261e' };
  if (theme === 'dark') return { bg: '#14181d', ink: '#e9edf0', mute: '#9ba6b0', rule: '#38424c', board: '#56606a', heart: '#ff8a80' };
  const base = hexToRgb(coverColor) || hexToRgb('#4a5566');
  const night = [20, 24, 29];
  let t = 0.4;
  let bg = rgbToHex(mix(base, night, t));
  while (contrast(bg, '#ffffff') < 7 && t < 0.95) { t += 0.05; bg = rgbToHex(mix(base, night, t)); }
  return { bg, ink: '#ffffff', mute: 'rgba(255,255,255,0.78)', rule: 'rgba(255,255,255,0.28)', board: 'rgba(255,255,255,0.55)', heart: '#ff8a80' };
}

// ---------- words ----------

/** Facts under the title. The kind itself is already on the obi, so only a more exact format is named. */
export function cardFacts(w, repeat = false) {
  return [
    w.format && w.format !== KIND_LABEL[w.kind] && w.format,
    w.year,
    w.volumeNumber == null && w.volumes && `${w.volumes} volume`,
    w.pages && `${w.pages} halaman`,
    w.tracks?.length && `${w.tracks.length} lagu`,
    repeat && (w.kind === 'album' ? 'dengar ulang' : 'baca ulang'),
  ].filter(Boolean).join(' · ');
}

const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
/** "Selesai dibaca 3 Januari 2026", "Didengar …", "Masih dibaca, …". */
export function finishedLine(entry) {
  const [y, m, d] = entry.finishedOn.split('-').map(Number);
  const date = longDate.format(new Date(y, m - 1, d));
  const verb = entry.work.kind === 'album' ? 'didengar' : 'dibaca';
  if (entry.status === 'ongoing') return `Masih ${verb}, ${date}`;
  if (entry.status === 'dropped') return `Berhenti ${verb} ${date}`;
  return verb === 'didengar' ? `Didengar ${date}` : `Selesai dibaca ${date}`;
}

/** Favourite tracks of an album entry in album order, with their rating. */
export function favoriteTracks(entry, max = TRACKS_ON_CARD) {
  const marks = entry.trackRatings || {};
  return (entry.work?.tracks || []).filter(t => marks[t.id]?.favorite).slice(0, max)
    .map(t => ({ name: t.name, rating: marks[t.id].rating ?? null }));
}

/** "12 album" when all titles are of one kind, else "12 judul". */
export function countLabel(works) {
  const kinds = new Set(works.map(w => w.kind));
  return `${works.length} ${kinds.size === 1 ? KIND_LABEL[[...kinds][0]].toLowerCase() : 'judul'}`;
}

/** Text for file names and page addresses: a-z, 0-9 and single hyphens, at most 40. */
export const slug = (text, fallback) => String(text ?? '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 40).replace(/-+$/, '') || fallback;
export const cardFileName = (title, finishedOn) => `sampul-${slug(title, 'judul')}-${finishedOn}.png`;
export const listFileName = title => `sampul-list-${slug(title, 'tanpa-nama')}.png`;
