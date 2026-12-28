// Small preferences in localStorage (prefix "sampul."). Reading and writing never throw (private mode).
const read = key => { try { return localStorage.getItem(`sampul.${key}`); } catch { return null; } };
const write = (key, v) => { try { v ? localStorage.setItem(`sampul.${key}`, v) : localStorage.removeItem(`sampul.${key}`); } catch { /* not kept */ } };

export const AUTHOR_MAX = 40;
/** Name shown on cards and slides; '' when not set. */
export const getAuthor = () => (read('author') || '').slice(0, AUTHOR_MAX);
export const setAuthor = name => write('author', String(name || '').replace(/\s+/g, ' ').trim().slice(0, AUTHOR_MAX));

export const getCardTheme = () => read('cardTheme');
export const setCardTheme = t => write('cardTheme', t);

// Public blog. All on this device only and not in backups. The token is sent only to api.github.com by blog.js.
// Cinescope and the blog app share this origin: their keys (cs.*, bk.*) are never touched here.
const readJson = key => { try { const v = JSON.parse(read(key) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
export const getGithubToken = () => read('githubToken') || '';
export const setGithubToken = token => write('githubToken', String(token ?? '').trim());
/** { repo: "owner/name", title, author, hasPages } */
export const getBlog = () => readJson('blog');
export const setBlog = v => write('blog', v && JSON.stringify(v));
/** entry id → { slug, title, publishedAt, hidden?, key }; rebuilt from the blog itself */
export const getBlogPosts = () => readJson('blogPosts') || {};
export const setBlogPosts = v => write('blogPosts', v && JSON.stringify(v));
/** list id → the same plus showRatings */
export const getBlogLists = () => readJson('blogLists') || {};
export const setBlogLists = v => write('blogLists', v && JSON.stringify(v));
