// ISBN typed or pasted into the search box. Pure.

/** Check digit of a compact ISBN-10 or ISBN-13. */
function valid(s) {
  const d = [...s].map(c => (c === 'X' ? 10 : Number(c)));
  if (s.length === 10) return d.reduce((sum, v, i) => sum + v * (10 - i), 0) % 11 === 0;
  return d.reduce((sum, v, i) => sum + v * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

/**
 * @returns {{ isbn: string, ok: boolean }|null} null when the text is not written like an ISBN;
 *   ok is false when the check digit is wrong (a typo)
 */
export function readIsbn(text) {
  const s = String(text ?? '').replace(/^\s*isbn(?:-1[03])?\s*:?/i, '').replace(/[\s-]/g, '').toUpperCase();
  if (!/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(s)) return null;
  return { isbn: s, ok: valid(s) };
}

/** "Bleach vol 15" → { name: 'Bleach', volume: 15 }; "Bleach, Vol. 3: Title" too. No number → volume null. */
export function splitVolume(title) {
  const t = String(title ?? '').trim();
  const m = /^(.+?)[\s,:(-]+(?:vol(?:ume)?\.?|jilid|#)\s*(\d{1,4})\b/i.exec(t) || /^(.+?)[\s,]+(\d{1,3})$/.exec(t);
  return m && Number(m[2]) > 0 ? { name: m[1].trim(), volume: Number(m[2]) } : { name: t, volume: null };
}
