// Drawing helpers shared by Story cards (1080×1920) and slides (1080×1920 or 1080×1440). The card wears an obi like a cover does:
// a band in the kind's colour that carries the rating.
import { CARD_H, CARD_W, OBI, THEMES, contrast, rgbToHex, themeColors, wrapText } from './logic/card.js';
import { formatRating } from './logic/rules.js';
import { KIND_LABEL } from './logic/titles.js';

const FAMILY = '"Archivo", system-ui, sans-serif';

export function newCanvas(height = CARD_H) {
  const cv = document.createElement('canvas');
  cv.width = CARD_W; cv.height = height;
  return cv;
}

/** Set the font; returns a function that measures text in it. */
export function font(ctx, weight, size) {
  ctx.font = `${weight} ${size}px ${FAMILY}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = size >= 56 ? `${(-size * 0.025).toFixed(1)}px` : '0px';
  return s => ctx.measureText(s).width;
}

export async function fontsReady() {
  await Promise.all([400, 650, 800].map(w => document.fonts?.load(`${w} 40px ${FAMILY}`))).catch(() => {});
}

/** Draw text and return its width. */
export function text(ctx, str, x, y, color, align = 'left') {
  ctx.fillStyle = color; ctx.textAlign = align;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
  return ctx.measureText(str).width;
}

// ---------- covers ----------

const images = new Map();   // url -> image or null, the last few
const IMAGES_KEPT = 40;

async function decode(url) {
  const img = new Image();
  if (!url.startsWith('data:')) img.crossOrigin = 'anonymous';   // without it the canvas cannot be exported
  img.referrerPolicy = 'no-referrer';
  let timer;
  const loaded = new Promise((resolve, reject) => {
    img.onload = resolve; img.onerror = () => reject(new Error('cover'));
    timer = setTimeout(() => reject(new Error('timeout')), 12_000);
  });
  img.src = url;
  try { await loaded; return img; } finally { clearTimeout(timer); }
}

/** The picture of a title, or null when there is none or it cannot be loaded (the name is drawn instead). */
export async function loadCover(work, size = 'large') {
  const url = work?.cover?.[size] || work?.cover?.medium;
  if (!url) return null;
  if (images.has(url)) return images.get(url);
  let img = null;
  // A copy cached by a plain <img> may lack the CORS headers; a second address gets a fresh one.
  try { img = await decode(url); } catch {
    if (!url.startsWith('data:')) { try { img = await decode(`${url}${url.includes('?') ? '&' : '?'}cors=1`); } catch { /* no picture */ } }
  }
  if (img) images.set(url, img);   // a failure may be temporary: try again next time
  if (images.size > IMAGES_KEPT) images.delete(images.keys().next().value);
  return img;
}

/** Main colour of a title's cover: from the source, else the average of the picture. */
function coverColor(work, img) {
  if (work?.cover?.color || !img) return work?.cover?.color || null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, 1, 1);
  return rgbToHex([...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]);
}

/** Paint the background; returns the colours to use on it. */
export function background(ctx, theme, work, img, veil = 0.8) {
  const t = THEMES.includes(theme) ? theme : 'cover';
  const c = themeColors(t, coverColor(work, img));
  const { height } = ctx.canvas;
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD_W, height);
  if (t === 'cover' && img) {
    // Cheap blur that works in every browser: shrink to a tiny canvas, then scale up with smoothing.
    const tiny = document.createElement('canvas');
    tiny.width = 18; tiny.height = 24;
    tiny.getContext('2d').drawImage(img, 0, 0, 18, 24);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tiny, -80, -80, CARD_W + 160, height + 160);
    ctx.globalAlpha = veil; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, CARD_W, height);
    ctx.restore();
  }
  return c;
}

/** Size of a cover inside a box, in the picture's own shape (books 2:3 and albums 1:1 without a picture). */
export function coverSize(work, img, maxW, maxH) {
  const ratio = img ? Math.max(0.45, Math.min(1.6, img.naturalWidth / img.naturalHeight)) : work.kind === 'album' ? 1 : 2 / 3;
  const w = Math.min(maxW, maxH * ratio);
  return { w: Math.round(w), h: Math.round(w / ratio) };
}

export function drawCover(ctx, work, img, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = w * 0.09; ctx.shadowOffsetY = w * 0.03;
  ctx.fillStyle = img ? '#20262d' : '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  if (img) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / s, sh = h / s;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
    return;
  }
  const size = Math.round(w * 0.13);
  const left = work.kind === 'album' ? w * 0.38 : w * 0.09;
  const measure = font(ctx, 750, size);
  wrapText(work.title.main, w - left - w * 0.07, measure, 4).forEach((l, i) => text(ctx, l, x + left, y + w * 0.09 + size * (0.85 + i * 1.1), '#14181d'));
}

/** A small obi on a cover in a list: rating only. */
export function coverObi(ctx, work, rating, x, y, w, h) {
  const o = OBI[work.kind];
  ctx.fillStyle = o.bg;
  const size = Math.round(w * 0.17);
  if (work.kind === 'album') {
    ctx.fillRect(x, y, rating == null ? w * 0.1 : w * 0.34, h);
    if (rating != null) { font(ctx, 800, size); text(ctx, formatRating(rating), x + w * 0.17, y + size * 1.25, o.ink, 'center'); }
    return;
  }
  const bh = rating == null ? w * 0.1 : w * 0.27;
  const by = y + h * 0.9 - bh;
  ctx.fillRect(x, by, w, bh);
  if (rating != null) { font(ctx, 800, size); text(ctx, formatRating(rating), x + w * 0.07, by + bh / 2 + size * 0.36, o.ink); }
}

export function heart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + s / 2, y + s * 0.92);
  ctx.bezierCurveTo(x - s * 0.15, y + s * 0.5, x + s * 0.05, y - s * 0.05, x + s / 2, y + s * 0.25);
  ctx.bezierCurveTo(x + s * 0.95, y - s * 0.05, x + s * 1.15, y + s * 0.5, x + s / 2, y + s * 0.92);
  ctx.closePath();
  ctx.fill();
}

// ---------- the card's own obi ----------

export const BAND_W = 176;            // album: down the left side
const BAND_H = 176;                   // others: across the card, in front of the cover
/** Left edge of cover and text for a kind. */
export const columnX = kind => (kind === 'album' ? BAND_W + 56 : 88);

/**
 * Cover with the card's obi: across it, or beside it for an album. `right` is the last usable x;
 * `bottom` the last usable y for the album band.
 * The band runs off the card on both ends. Returns the drawn cover size.
 */
export function wrappedCover(ctx, entry, img, { y, maxH, right, bottom }) {
  const { work, rating, liked } = entry;
  const o = OBI[work.kind];
  const label = KIND_LABEL[work.kind];
  const x = columnX(work.kind);        // in line with the name of the app and the title
  if (work.kind === 'album') {
    const size = coverSize(work, img, right - x, maxH);
    drawCover(ctx, work, img, x, y, size.w, size.h);
    ctx.fillStyle = o.bg; ctx.fillRect(0, 0, BAND_W, ctx.canvas.height);
    const mid = BAND_W / 2;
    let ty = y;
    if (rating != null) {
      font(ctx, 800, rating === 100 ? 78 : 94); text(ctx, formatRating(rating), mid, ty + 74, o.ink, 'center');
      font(ctx, 650, 32); text(ctx, 'dari 10', mid, ty + 122, o.ink, 'center');
      ty += 160;
    }
    if (liked) heart(ctx, mid - 28, ty, 56, o.ink);
    ctx.save();
    ctx.translate(mid + 17, bottom); ctx.rotate(-Math.PI / 2);
    font(ctx, 750, 50); text(ctx, label, 0, 0, o.ink);
    ctx.restore();
    return size;
  }
  const size = coverSize(work, img, rating == null ? right - x : right - x - 330, maxH);
  drawCover(ctx, work, img, x, y, size.w, size.h);
  const bh = rating == null ? 92 : Math.min(BAND_H, Math.round(size.h * 0.32));
  const by = Math.round(y + size.h * 0.93 - bh);
  ctx.fillStyle = o.bg; ctx.fillRect(0, by, CARD_W, bh);
  const mid = by + bh / 2;
  font(ctx, 750, 50); const w = text(ctx, label, x + 24, mid + 18, o.ink);
  if (liked) heart(ctx, x + 24 + w + 22, mid - 24, 50, o.ink);
  if (rating != null) {
    font(ctx, 650, 36); const of = text(ctx, '/10', right, mid + bh * 0.3, o.ink, 'right');
    const big = Math.round(bh * 0.83); font(ctx, 800, big); text(ctx, formatRating(rating), right - of - 8, mid + big * 0.36, o.ink, 'right');
  }
  return size;
}

/** Colour of a small heart on the card: the obi colour where it can be seen, else the theme's. */
export const heartColor = (c, kind) => (/^#/.test(c.bg) && contrast(c.bg, OBI[kind].bg) >= 3 ? OBI[kind].bg : c.heart);

/** Name on the right of a line, shortened to fit. */
export function byline(ctx, name, right, y, maxW, color) {
  if (!name || maxW < 80) return;
  const measure = font(ctx, 650, 30);
  const line = wrapText(name, maxW, measure, 1)[0];
  if (line) text(ctx, line, right, y, color, 'right');
}

export function toFile(cv, name) {
  return new Promise((resolve, reject) => cv.toBlob(blob => {
    cv.width = cv.height = 0;   // give the memory back at once
    if (blob) resolve(new File([blob], name, { type: 'image/png' })); else reject(new Error('Gambar tidak bisa dibuat di browser ini.'));
  }, 'image/png'));
}
