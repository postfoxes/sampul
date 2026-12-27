// A picture chosen by the user → two small JPEG data URLs plus its average colour, for a manual title.
import { AppError, ErrorCode } from './errors.js';
import { COVER_DATA_MAX } from './logic/titles.js';

const MEDIUM = 320;   // longest side in px: lists
const LARGE = 1000;   // detail page and cards

function draw(bitmap, side) {
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';   // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encode(canvas) {
  for (const q of [0.85, 0.7, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= COVER_DATA_MAX) return url;
  }
  throw new AppError(ErrorCode.IMAGE_INVALID, 'Gambar terlalu besar. Pilih gambar lain.');
}

/** @param {Blob} file @returns {Promise<{ medium: string, large: string, color: string }>} */
export async function coverFromFile(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (err) {
    throw new AppError(ErrorCode.IMAGE_INVALID, undefined, { cause: String(err?.message || err) });
  }
  try {
    const medium = draw(bitmap, MEDIUM);
    const dot = document.createElement('canvas');
    dot.width = dot.height = 1;
    const ctx = dot.getContext('2d');
    ctx.drawImage(medium, 0, 0, 1, 1);
    const color = `#${[...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')}`;
    return { medium: encode(medium), large: encode(draw(bitmap, LARGE)), color };
  } finally { bitmap.close(); }
}
