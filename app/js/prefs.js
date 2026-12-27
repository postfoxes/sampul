// Small preferences in localStorage (prefix "sampul."). Reading and writing never throw (private mode).
const read = key => { try { return localStorage.getItem(`sampul.${key}`); } catch { return null; } };
const write = (key, v) => { try { v ? localStorage.setItem(`sampul.${key}`, v) : localStorage.removeItem(`sampul.${key}`); } catch { /* not kept */ } };

export const AUTHOR_MAX = 40;
/** Name shown on cards and slides; '' when not set. */
export const getAuthor = () => (read('author') || '').slice(0, AUTHOR_MAX);
export const setAuthor = name => write('author', String(name || '').replace(/\s+/g, ' ').trim().slice(0, AUTHOR_MAX));

export const getCardTheme = () => read('cardTheme');
export const setCardTheme = t => write('cardTheme', t);
