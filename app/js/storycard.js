// Instagram Story cards: one entry, or a list. The background fills the card; content stays out of the
// 250 px at the top and bottom that Instagram covers.
import {
  CARD_H, CARD_W, SAFE_BOTTOM, SAFE_TOP, cardFacts, cardFileName, countLabel, favoriteTracks, finishedLine, listFileName, wrapText,
} from './logic/card.js';
import {
  background, byline, columnX, coverObi, coverSize, drawCover, font, fontsReady, heart, heartColor, loadCover, newCanvas, text, toFile, wrappedCover,
} from './canvas.js';
import { formatRating } from './logic/rules.js';
import { creatorLine, displayTitle } from './logic/titles.js';
import { getAuthor } from './prefs.js';

const RIGHT = CARD_W - 88;
const HEAD_Y = SAFE_TOP + 84;
const FOOT_Y = CARD_H - SAFE_BOTTOM - 64;
const TOP = HEAD_Y + 56;
const BOTTOM = FOOT_Y - 64;
const COVER_MIN = 460;
const QUOTE_LINES = 12;

const mark = (ctx, x, c) => { font(ctx, 800, 44); text(ctx, 'Sampul', x, HEAD_Y, c.ink); };

/** Largest title size that keeps the title to two lines; small sizes may use three. */
function fitTitle(ctx, title, width, sizes) {
  for (const size of sizes) {
    const last = size === sizes.at(-1);
    const measure = font(ctx, 800, size);
    const lines = wrapText(title, width, measure, last ? 3 : 2);
    const whole = !lines.at(-1).endsWith('…') && title.split(/\s+/).every(w => measure(w) <= width);
    if (last || whole) return { size, lines, h: Math.round(lines.length * size * 1.08) };
  }
  return null;
}

/** @param {object} entry entry with `.work` */
export async function entryCard(entry, { theme, tracks = true, author = getAuthor() } = {}) {
  const { work } = entry;
  const [img] = await Promise.all([loadCover(work), fontsReady()]);
  const cv = newCanvas();
  const ctx = cv.getContext('2d');
  const c = background(ctx, theme, work, img);
  const x = columnX(work.kind);
  const width = RIGHT - x;

  // Measure the text first; the cover takes the room that is left.
  const title = fitTitle(ctx, displayTitle(work), width, [88, 72, 60, 50]);
  const by = wrapText(creatorLine(work, 2), width, font(ctx, 650, 38), 1);
  const facts = wrapText(cardFacts(work, entry.repeat), width, font(ctx, 400, 34), 2);
  const favs = tracks ? favoriteTracks(entry) : [];
  const review = entry.spoiler ? '' : entry.review;
  let base = 52 + title.h + by.length * 54 + facts.length * 46;
  if (favs.length) base += 30 + favs.length * 58;
  const room = Math.floor((BOTTOM - TOP - COVER_MIN - base - 40) / 56);
  const quote = review ? wrapText(review, width, font(ctx, 400, 40), Math.max(0, Math.min(QUOTE_LINES, room))) : [];
  if (quote.length) base += 40 + quote.length * 56;

  const maxH = Math.min(work.kind === 'album' ? 850 : 800, BOTTOM - TOP - base);
  const probe = coverSize(work, img, work.kind === 'album' ? 850 : width, maxH);
  let y = TOP + Math.max(0, (BOTTOM - TOP - base - probe.h) * 0.4);
  const size = wrappedCover(ctx, entry, img, { y, maxH, right: RIGHT, bottom: BOTTOM });
  mark(ctx, x, c);

  y += size.h + 52;
  font(ctx, 800, title.size);
  for (const l of title.lines) { text(ctx, l, x, y + title.size * 0.8, c.ink); y += title.size * 1.08; }
  if (by.length) { font(ctx, 650, 38); y += 54; text(ctx, by[0], x, y - 10, c.ink); }
  font(ctx, 400, 34);
  for (const l of facts) { y += 46; text(ctx, l, x, y - 8, c.mute); }
  if (quote.length) {
    y += 40; font(ctx, 400, 40);
    for (const l of quote) { y += 56; text(ctx, l, x, y - 14, c.ink); }
  }
  if (favs.length) {
    y += 30;
    for (const t of favs) {
      y += 58;
      heart(ctx, x, y - 42, 34, heartColor(c, work.kind));
      let sw = 0;
      if (t.rating != null) { font(ctx, 800, 38); sw = text(ctx, formatRating(t.rating), RIGHT, y - 12, c.ink, 'right') + 24; }
      const measure = font(ctx, 400, 38);
      text(ctx, wrapText(t.name, width - 54 - sw, measure, 1)[0] || '', x + 54, y - 12, c.ink);
    }
  }
  font(ctx, 400, 30);
  const dw = text(ctx, finishedLine(entry), x, FOOT_Y, c.mute);
  byline(ctx, author, RIGHT, FOOT_Y, width - dw - 40, c.ink);
  return toFile(cv, cardFileName(displayTitle(work), entry.finishedOn));
}

// ---------- lists ----------

const PAD = 88;
const INNER = CARD_W - PAD * 2;
const GRID_MAX = 36;

/** Shelf board across the whole card. */
const board = (ctx, c, y) => { ctx.fillStyle = c.board; ctx.fillRect(0, y, CARD_W, 8); };

/** Covers standing side by side on one shelf. `cells`: { place, img, x, w }; bottom is the shelf's top edge. */
function shelf(ctx, c, cells, bottom, maxH) {
  for (const { place, img, x, w } of cells) {
    const s = coverSize(place.work, img, w, maxH);
    const left = x + Math.round((w - s.w) / 2);
    drawCover(ctx, place.work, img, left, bottom - s.h, s.w, s.h);
    coverObi(ctx, place.work, place.rating, left, bottom - s.h, s.w, s.h);
  }
  board(ctx, c, bottom);
}

/**
 * @param {{ title: string, kind: 'ranked'|'plain' }} list
 * @param {Array<{ work: object, rating: number|null }>} places in list order
 */
export async function listCard(list, places, { theme, author = getAuthor() } = {}) {
  const ranked = list.kind === 'ranked';
  const shown = places.slice(0, ranked ? 3 : GRID_MAX);
  const [imgs] = await Promise.all([Promise.all(shown.map((p, i) => loadCover(p.work, ranked || places.length <= 6 || i === 0 ? 'large' : 'medium'))), fontsReady()]);
  const cv = newCanvas();
  const ctx = cv.getContext('2d');
  const c = background(ctx, theme, places[0].work, imgs[0], 0.86);
  mark(ctx, PAD, c);
  const title = fitTitle(ctx, list.title, INNER, ranked && places.length > 6 ? [84, 70, 56] : [104, 88, 72, 60]);
  let y = TOP + 20;
  font(ctx, 800, title.size);
  for (const l of title.lines) { text(ctx, l, PAD, y + title.size * 0.8, c.ink); y += title.size * 1.08; }
  y += 44;
  (ranked ? rankedBody : shelvesBody)(ctx, c, places, imgs, y);
  font(ctx, 400, 30);
  const n = text(ctx, countLabel(places.map(p => p.work)), PAD, FOOT_Y, c.mute);
  byline(ctx, author, RIGHT, FOOT_Y, INNER - n - 40, c.ink);
  return toFile(cv, listFileName(list.title));
}

/** Numbers 1–3 stand on a shelf, largest first; the rest follow as rows, as many as fit. */
function rankedBody(ctx, c, places, imgs, top) {
  const top3 = places.slice(0, 3);
  const rest = places.slice(3);
  const gap = 36;
  const widths = [[560], [480, 388], [352, 256, 224]][top3.length - 1];
  const names = top3.map((p, i) => wrapText(displayTitle(p.work), widths[i], font(ctx, 650, 30), rest.length > 3 ? 2 : 3));
  const textH = 104 + Math.max(...names.map(n => n.length)) * 38;
  const avail = BOTTOM - top;
  const rowMin = 50;
  const covers = top3.map((p, i) => coverSize(p.work, imgs[i], widths[i], 760));
  const wanted = Math.max(...covers.map(s => s.h));
  // The covers give way to the rows, but keep at least 240 px.
  const maxH = Math.max(240, Math.min(wanted, avail - textH - 8 - (rest.length ? 30 + rest.length * rowMin : 0)));
  const room = Math.max(0, Math.floor((avail - maxH - textH - 38) / rowMin));
  const rows = rest.length <= room ? rest : rest.slice(0, Math.max(0, room - 1));
  const lines = Math.min(rest.length, room);
  const rowH = lines ? Math.min(74, Math.floor((avail - maxH - textH - 38) / lines)) : 0;
  const used = maxH + 8 + textH + (lines ? 30 + lines * rowH : 0);
  const bottom = Math.round(top + maxH + Math.max(0, (avail - used) * 0.4));
  let x = PAD;
  const cells = top3.map((place, i) => { const cell = { place, img: imgs[i], x, w: widths[i] }; x += widths[i] + gap; return cell; });
  shelf(ctx, c, cells, bottom, maxH);
  cells.forEach((cell, i) => {
    font(ctx, 800, 76); text(ctx, String(i + 1), cell.x, bottom + 84, c.ink);
    font(ctx, 650, 30);
    names[i].forEach((l, k) => text(ctx, l, cell.x, bottom + 128 + k * 38, c.ink));
  });
  let y = bottom + 8 + textH + 30;
  rows.forEach((p, i) => {
    ctx.fillStyle = c.rule; ctx.fillRect(PAD, y, INNER, 2);
    const base = y + rowH / 2 + 13;
    font(ctx, 800, 36); text(ctx, String(i + 4), PAD, base, c.mute);
    let sw = 0;
    if (p.rating != null) sw = text(ctx, formatRating(p.rating), RIGHT, base, c.ink, 'right') + 28;
    const measure = font(ctx, 400, 36);
    text(ctx, wrapText(displayTitle(p.work), INNER - 84 - sw, measure, 1)[0] || '', PAD + 84, base, c.ink);
    y += rowH;
  });
  if (rest.length > rows.length && lines) { font(ctx, 650, 34); text(ctx, `dan ${rest.length - rows.length} lainnya`, PAD + 84, y + rowH / 2 + 13, c.mute); }
}

/** Without ranks: shelves of covers, as large as the number of titles allows. */
function shelvesBody(ctx, c, places, imgs, top) {
  const avail = BOTTOM - top;
  const gap = 28;
  const ratio = places.every(p => p.work.kind === 'album') ? 1 : 1.5;
  const layout = (cols) => {
    const w = Math.min(520, Math.floor((INNER - gap * (cols - 1)) / cols));
    const fs = cols <= 3 ? 28 : 23;
    const label = cols <= 4 ? 16 + fs * 1.3 : 0;
    return { cols, w, fs, label, coverH: Math.round(w * ratio), h: Math.round(w * ratio + 8 + label + 34) };
  };
  let g = null, rows = 0;
  for (let cols = Math.min(places.length, 2); cols <= 6 && !g; cols++) {
    const k = layout(cols);
    rows = Math.ceil(places.length / cols);
    if (rows * k.h <= avail) g = k;
    else if (rows === 1) { k.coverH = avail - (k.h - k.coverH); k.h = avail; g = k; }
  }
  let count = places.length;
  if (!g) {
    g = layout(6);
    rows = Math.max(1, Math.floor(avail / g.h));
    count = Math.min(places.length, rows * 6, GRID_MAX);
    if (count < places.length) count -= 1;   // the last place says how many more there are
    rows = Math.ceil((count + 1) / 6);
  }
  let y = top + Math.max(0, (avail - rows * g.h) * 0.4);
  for (let r = 0; r < rows; r++) {
    const cells = places.slice(r * g.cols, Math.min(count, (r + 1) * g.cols))
      .map((place, i) => ({ place, img: imgs[r * g.cols + i], x: PAD + i * (g.w + gap), w: g.w }));
    const bottom = Math.round(y + g.coverH);
    shelf(ctx, c, cells, bottom, g.coverH);
    if (g.label) for (const cell of cells) {
      const measure = font(ctx, 650, g.fs);
      text(ctx, wrapText(displayTitle(cell.place.work), g.w, measure, 1)[0] || '', cell.x, bottom + 16 + g.fs, c.ink);
    }
    if (r === rows - 1 && count < places.length) {
      font(ctx, 800, 48);
      text(ctx, `+${places.length - count}`, PAD + (count % g.cols) * (g.w + gap) + g.w / 2, bottom - 30, c.ink, 'center');
    }
    y += g.h;
  }
}
