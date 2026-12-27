// TikTok carousel slides, 1080×1920 each. The plan comes from logic/longreview.planSlides; this module only
// draws. Content stays clear of TikTok's top tabs, right-hand buttons and bottom caption.
import { CARD_H, CARD_W, OBI, cardFacts, cardFileName, favoriteTracks, finishedLine, wrapText } from './logic/card.js';
import {
  BODY_FONT, BODY_LINE, SLIDE_H, SLIDE_W, TEXT_W, TT_PAD, TT_SAFE_BOTTOM, TT_SAFE_RIGHT, TT_SAFE_TOP, planSlides, slideFileName,
} from './logic/longreview.js';
import { background, columnX, coverSize, font, fontsReady, heart, loadCover, newCanvas, text, toFile, wrappedCover } from './canvas.js';
import { formatRating } from './logic/rules.js';
import { creatorLine, displayTitle } from './logic/titles.js';
import { getAuthor } from './prefs.js';

const RIGHT = SLIDE_W - TT_SAFE_RIGHT;
const HEAD_Y = TT_SAFE_TOP + 62;
const TOP = HEAD_Y + 72;
const BOTTOM = SLIDE_H - TT_SAFE_BOTTOM;

let measureCtx = null;
/** Fonts loaded, then the width of body text (for planSlides and the line counters in the editor). */
export async function ready() {
  await fontsReady();
  measureCtx ||= document.createElement('canvas').getContext('2d');
  return s => { measureCtx.font = ''; font(measureCtx, 400, BODY_FONT); return measureCtx.measureText(s).width; };
}
export const plan = async review => planSlides(review, await ready());

function header(ctx, color, mute, slide, entry, x) {
  if (slide.kind === 'open') { font(ctx, 800, 40); text(ctx, 'Sampul', x, HEAD_Y, color); } else {
    const measure = font(ctx, 650, 30);
    text(ctx, wrapText(displayTitle(entry.work), RIGHT - x - 140, measure, 1)[0], x, HEAD_Y, mute);
  }
  font(ctx, 650, 30);
  text(ctx, `${slide.index}/${slide.total}`, RIGHT, HEAD_Y, color, 'right');
}

function drawOpen(ctx, c, entry, review, img, author) {
  const { work } = entry;
  const x = columnX(work.kind);
  const width = RIGHT - x;
  let size = 80;
  let title = wrapText(displayTitle(work), width, font(ctx, 800, size), 3);
  if (title.length > 2) { size = 60; title = wrapText(displayTitle(work), width, font(ctx, 800, size), 3); }
  const hook = review.hook ? wrapText(review.hook, width, font(ctx, 650, 46), 4) : [];
  const by = wrapText(creatorLine(work, 2), width, font(ctx, 650, 36), 1);
  const facts = wrapText(cardFacts(work, entry.repeat), width, font(ctx, 400, 32), 1);
  const base = 48 + title.length * size * 1.08 + by.length * 50 + facts.length * 44 + (author ? 46 : 0) + (hook.length ? 34 + hook.length * 60 : 0);
  const maxH = Math.max(280, Math.min(660, BOTTOM - TOP - base));
  const probe = coverSize(work, img, width, maxH);
  let y = TOP + Math.max(0, (BOTTOM - TOP - base - probe.h) * 0.35);
  y += wrappedCover(ctx, entry, img, { y, maxH, right: RIGHT, bottom: BOTTOM }).h + 48;
  font(ctx, 800, size);
  for (const l of title) { text(ctx, l, x, y + size * 0.8, c.ink); y += size * 1.08; }
  if (by.length) { font(ctx, 650, 36); y += 50; text(ctx, by[0], x, y - 8, c.ink); }
  font(ctx, 400, 32);
  if (facts.length) { y += 44; text(ctx, facts[0], x, y - 8, c.mute); }
  if (author) { y += 46; text(ctx, wrapText(`Ulasan ${author}`, width, font(ctx, 400, 32), 1)[0], x, y - 8, c.mute); }
  if (hook.length) {
    y += 34; font(ctx, 650, 46);
    for (const l of hook) { y += 60; text(ctx, l, x, y - 14, c.ink); }
  }
}

function drawSection(ctx, c, slide, kind) {
  const o = OBI[kind];
  let y = TOP;
  if (slide.spoiler && (slide.heading || slide.own)) {
    const w = font(ctx, 750, 30)('Spoiler');
    ctx.fillStyle = o.bg; ctx.fillRect(TT_PAD, y, w + 32, 48);
    text(ctx, 'Spoiler', TT_PAD + 16, y + 35, o.ink);
    y += 62;
  }
  if (slide.heading) {
    const measure = font(ctx, 800, 68);
    const lines = wrapText(slide.title || 'Ulasan', TEXT_W - (slide.rating != null ? 190 : 0), measure, 2);
    const first = y;
    for (const l of lines) { text(ctx, l, TT_PAD, y + 56, c.ink); y += 74; }
    if (slide.rating != null) {
      ctx.fillStyle = o.bg; ctx.fillRect(RIGHT - 160, first - 6, 160, 84);
      font(ctx, 800, 58); text(ctx, formatRating(slide.rating), RIGHT - 80, first + 57, o.ink, 'center');
    }
    y += 16;
  } else if (!slide.own) {
    font(ctx, 650, 32); text(ctx, `${slide.title || 'Ulasan'}, lanjutan`, TT_PAD, y + 28, c.mute);
    y += 44;
  }
  font(ctx, 400, BODY_FONT);
  for (const l of slide.lines) { y += BODY_LINE; if (l) text(ctx, l, TT_PAD, y - 12, c.ink); }
}

/** The quote fills the slide with the obi's colour. */
function drawQuote(ctx, slide, entry) {
  const o = OBI[entry.work.kind];
  ctx.fillStyle = o.bg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  let size = 84;
  let lines = wrapText(slide.text, TEXT_W, font(ctx, 800, size));
  while (lines.length * size * 1.16 > BOTTOM - TOP - 60 && size > 48) { size -= 6; lines = wrapText(slide.text, TEXT_W, font(ctx, 800, size)); }
  let y = TOP + (BOTTOM - TOP - lines.length * size * 1.16) * 0.42;
  for (const l of lines) { text(ctx, l, TT_PAD, y + size * 0.84, o.ink); y += size * 1.16; }
}

/** A band across the slide, with the same place and weight as the obi on the first slide. */
function band(ctx, kind, y, h) {
  ctx.fillStyle = OBI[kind].bg; ctx.fillRect(0, y, CARD_W, h);
  return OBI[kind].ink;
}

function drawSpoiler(ctx, c, kind) {
  const y = TOP + 300;
  const ink = band(ctx, kind, y, 230);
  font(ctx, 800, 150); text(ctx, 'Spoiler', TT_PAD, y + 166, ink);
  font(ctx, 650, 46); text(ctx, 'Slide berikutnya membahas isi cerita.', TT_PAD, y + 316, c.ink);
  font(ctx, 400, 40); text(ctx, kind === 'album' ? 'Belum mendengar? Berhenti di sini.' : 'Belum membaca? Berhenti di sini.', TT_PAD, y + 376, c.mute);
}

function drawClose(ctx, c, slide, entry, author) {
  const { work } = entry;
  let y = TOP;
  const title = wrapText(displayTitle(work), TEXT_W, font(ctx, 800, 68), 2);
  for (const l of title) { text(ctx, l, TT_PAD, y + 56, c.ink); y += 74; }
  y += 30;
  const h = entry.rating != null ? 270 : 110;
  const ink = band(ctx, work.kind, y, h);
  if (entry.rating != null) {
    font(ctx, 800, 220);
    let x = TT_PAD - 6 + text(ctx, formatRating(entry.rating), TT_PAD - 6, y + 212, ink) + 14;
    font(ctx, 650, 44); x += text(ctx, '/10', x, y + 212, ink) + 34;
    if (entry.liked) heart(ctx, x, y + 142, 76, ink);
  } else { font(ctx, 750, 50); text(ctx, 'Tanpa rating', TT_PAD, y + 73, ink); }
  y += h + 30;
  // Rated sections; an album without them shows its favourite tracks instead.
  const favs = slide.aspects.length ? [] : favoriteTracks(entry, 8);
  const rows = (favs.length ? favs.map(t => ({ title: t.name, rating: t.rating })) : slide.aspects).slice(0, 8);
  if (favs.length) { font(ctx, 650, 34); text(ctx, 'Lagu favorit', TT_PAD, y + 30, c.mute); y += 50; }
  const rowH = rows.length ? Math.min(84, Math.floor((BOTTOM - 120 - y) / rows.length)) : 0;
  rows.forEach((r, i) => {
    if (i) { ctx.fillStyle = c.rule; ctx.fillRect(TT_PAD, y, TEXT_W, 2); }
    const base = y + rowH / 2 + 14;
    const measure = font(ctx, 400, 40);
    text(ctx, wrapText(r.title, TEXT_W - 130, measure, 1)[0] || '', TT_PAD, base, c.ink);
    if (r.rating != null) { font(ctx, 800, 42); text(ctx, formatRating(r.rating), RIGHT, base, c.ink, 'right'); }
    y += rowH;
  });
  font(ctx, 400, 30);
  text(ctx, finishedLine(entry), TT_PAD, BOTTOM - 20, c.mute);
  if (author) { const m = font(ctx, 650, 32); text(ctx, wrapText(`Ulasan ${author}`, TEXT_W, m, 1)[0], TT_PAD, BOTTOM - 64, c.ink); }
}

/** Draw one slide on a new canvas. */
export async function renderSlide(slide, entry, review, { theme = review.theme, author = getAuthor() } = {}) {
  const { work } = entry;
  const [img] = await Promise.all([loadCover(work), fontsReady()]);
  const cv = newCanvas();
  const ctx = cv.getContext('2d');
  const c = background(ctx, theme, work, img, 0.86);   // text-heavy: a denser veil than the Story card
  let x = TT_PAD;
  let [color, mute] = [c.ink, c.mute];
  if (slide.kind === 'open') { drawOpen(ctx, c, entry, review, img, author); x = columnX(work.kind); }
  else if (slide.kind === 'section') drawSection(ctx, c, slide, work.kind);
  else if (slide.kind === 'quote') { drawQuote(ctx, slide, entry); color = mute = OBI[work.kind].ink; }
  else if (slide.kind === 'spoiler') drawSpoiler(ctx, c, work.kind);
  else drawClose(ctx, c, slide, entry, author);
  header(ctx, color, mute, slide, entry, x);
  return cv;
}

/** Render every slide to a PNG file, named in carousel order. `onSlide(file, i, total)` fires as each is ready. */
export async function renderAll(slides, entry, review, { theme, onSlide, isCancelled } = {}) {
  const base = cardFileName(displayTitle(entry.work), entry.finishedOn);
  const files = [];
  for (const s of slides) {
    if (isCancelled?.()) return null;
    files.push(await toFile(await renderSlide(s, entry, review, { theme }), slideFileName(base, s.index)));
    onSlide?.(files.at(-1), files.length - 1, slides.length);
  }
  return files;
}
