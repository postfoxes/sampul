// Track list pasted as text, one track per line. Pure.
import { TRACKS_MAX } from './titles.js';

const DURATION = /\s+[([]?(\d{1,3}):([0-5]\d)[)\]]?$/;

export function formatDuration(ms) {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * "1. Airbag 4:44" → { number: 1, name: 'Airbag', durationMs: 284000 }.
 * A leading number is dropped only when it equals the line's position, so "7 Rings" keeps its name.
 * Tracks that were in `previous` under the same name keep their id, because ratings refer to it.
 * @param {string} text
 * @param {Array<{id:string,name:string,durationMs:number|null}>} [previous]
 */
export function parseTrackLines(text, previous = []) {
  const lines = String(text ?? '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, TRACKS_MAX);
  const free = [...previous];
  const parsed = lines.map((line, i) => {
    let name = line;
    let durationMs = null;
    const num = /^0*(\d{1,3})(?:[.)]| ?[-–])? (?=\S)/.exec(name);
    // A bare number ("1 Airbag") also needs a second numbered line, or a one-song list could lose its "1".
    const marked = num && /[.)–-]/.test(num[0]);
    if (num && Number(num[1]) === i + 1 && (marked || numbered(lines))) name = name.slice(num[0].length);
    const d = DURATION.exec(name);
    if (d) { name = name.slice(0, d.index); durationMs = (Number(d[1]) * 60 + Number(d[2])) * 1000 || null; }
    const at = free.findIndex(t => t.name.toLowerCase() === name.toLowerCase());
    const old = at >= 0 ? free.splice(at, 1)[0] : null;
    return { id: old?.id ?? null, disc: 1, number: i + 1, name, durationMs: durationMs ?? old?.durationMs ?? null };
  });
  const used = new Set(previous.map(t => t.id));
  let n = 1;
  for (const t of parsed) {
    if (t.id) continue;
    while (used.has(`t${n}`)) n += 1;
    t.id = `t${n}`;
    used.add(t.id);
  }
  return parsed;
}

const numbered = lines => lines.length > 1 && lines.every((l, i) => new RegExp(`^0*${i + 1}\\D`).test(l));

/** Inverse of parseTrackLines, for the edit form. */
export const tracksToText = tracks => (tracks || []).map(t => [t.name, formatDuration(t.durationMs)].filter(Boolean).join(' ')).join('\n');
