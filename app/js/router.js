// Hash router. Pure parsing is separate so it can be tested in Node.
import { TITLE_ID_PATTERN, TITLE_KINDS, parseTitleId } from './logic/titles.js';

const UUID = '[0-9a-fA-F-]{8,64}';
const ROUTES = [
  { name: 'diary', re: /^\/?(?:diary)?\/?$/ },
  { name: 'search', re: /^\/cari\/?$/ },
  { name: 'entryNew', re: new RegExp(`^/catatan/baru/(${TITLE_ID_PATTERN})/?$`), keys: ['titleId'] },
  { name: 'entryEdit', re: new RegExp(`^/catatan/(${UUID})/ubah/?$`), keys: ['entryId'] },
  { name: 'story', re: new RegExp(`^/catatan/(${UUID})/story/?$`), keys: ['entryId'] },
  { name: 'longReview', re: new RegExp(`^/catatan/(${UUID})/ulasan/?$`), keys: ['entryId'] },
  { name: 'slides', re: new RegExp(`^/catatan/(${UUID})/ulasan/slide/?$`), keys: ['entryId'] },
  { name: 'stats', re: /^\/statistik\/?$/ },
  { name: 'settings', re: /^\/pengaturan\/?$/ },
  { name: 'lists', re: /^\/list\/?$/ },
  { name: 'listStory', re: new RegExp(`^/list/(${UUID})/story/?$`), keys: ['listId'] },
  { name: 'list', re: new RegExp(`^/list/(${UUID})/?$`), keys: ['listId'] },
  { name: 'entryDetail', re: new RegExp(`^/catatan/(${UUID})/?$`), keys: ['entryId'] },
  { name: 'manualNew', re: new RegExp(`^/judul/baru/(${TITLE_KINDS.join('|')})/?$`), keys: ['kind'] },
  { name: 'titleEdit', re: new RegExp(`^/judul/(${TITLE_ID_PATTERN})/ubah/?$`), keys: ['titleId'] },
  { name: 'title', re: new RegExp(`^/judul/(${TITLE_ID_PATTERN})/?$`), keys: ['titleId'] },
];

/**
 * Parse a location hash into a route. Unknown addresses open the diary.
 * @param {string} hash e.g. "#/catatan/abc/ubah"
 * @returns {{ name: string, params: Record<string, string>, redirected: boolean }}
 */
export function parseRoute(hash) {
  const path = String(hash || '').replace(/^#/, '').split('?')[0];
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (!m) continue;
    const params = Object.fromEntries((r.keys || []).map((k, i) => [k, m[i + 1]]));
    if (params.titleId && !parseTitleId(params.titleId)) break;
    return { name: r.name, params, redirected: false };
  }
  return { name: 'diary', params: {}, redirected: true };
}

/** Build a hash for a route name + params (inverse of parseRoute). */
export function href(name, params = {}) {
  switch (name) {
    case 'diary': return '#/diary';
    case 'search': return '#/cari';
    case 'entryNew': return `#/catatan/baru/${params.titleId}`;
    case 'entryDetail': return `#/catatan/${params.entryId}`;
    case 'entryEdit': return `#/catatan/${params.entryId}/ubah`;
    case 'story': return `#/catatan/${params.entryId}/story`;
    case 'longReview': return `#/catatan/${params.entryId}/ulasan`;
    case 'slides': return `#/catatan/${params.entryId}/ulasan/slide`;
    case 'stats': return '#/statistik';
    case 'settings': return '#/pengaturan';
    case 'lists': return '#/list';
    case 'list': return `#/list/${params.listId}`;
    case 'listStory': return `#/list/${params.listId}/story`;
    case 'title': return `#/judul/${params.titleId}`;
    case 'titleEdit': return `#/judul/${params.titleId}/ubah`;
    case 'manualNew': return `#/judul/baru/${params.kind}`;
    default: throw new Error(`href(): unknown route "${name}"`);
  }
}

/** Start listening to hash changes. */
export function startRouter(onRoute) {
  const run = () => {
    const route = parseRoute(location.hash);
    if (route.redirected) history.replaceState(null, '', href('diary'));
    onRoute(route);
  };
  addEventListener('hashchange', run);
  run();
}
