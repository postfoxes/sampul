// Manga, manhwa and manhua from AniList (GraphQL, no key). Light novels are left out: they are books.
import { AppError, ErrorCode } from '../errors.js';
import { normalizeTitle } from '../logic/titles.js';

const ENDPOINT = 'https://graphql.anilist.co';
const FIELDS = `id title { romaji english native } format countryOfOrigin startDate { year } volumes genres
  coverImage { large extraLarge color } staff(perPage: 10, sort: [RELEVANCE, ID]) { edges { role node { name { full } } } }`;
export const SEARCH_QUERY = `query ($q: String) { Page(perPage: 20) { media(search: $q, type: MANGA, format_not: NOVEL, sort: SEARCH_MATCH, isAdult: false) { ${FIELDS} } } }`;
export const BY_ID_QUERY = `query ($id: Int) { Media(id: $id, type: MANGA) { ${FIELDS} } }`;

const ORIGIN = { KR: 'Manhwa', CN: 'Manhua', TW: 'Manhua' };
const MAKER = /^(story|art|original|illustration)/i;   // not translators, letterers, assistants

export function mapMedia(m, now = Date.now()) {
  const t = m?.title || {};
  const origin = ORIGIN[m?.countryOfOrigin];
  // Romanised Korean and Chinese names are rarely used by readers: prefer the English one.
  const main = (origin && t.english) || t.romaji || t.english || t.native;
  const makers = new Map();
  for (const { role, node } of m?.staff?.edges || []) {
    if (MAKER.test(role || '') && node?.name?.full && !makers.has(node.name.full)) makers.set(node.name.full, { name: node.name.full, role });
  }
  const c = m?.coverImage || {};
  return normalizeTitle({
    id: `anilist-manga:${m?.id}`,
    title: { main, english: t.english, native: t.native },
    creators: [...makers.values()],
    year: m?.startDate?.year,
    format: origin || (m?.format === 'ONE_SHOT' ? 'One-shot' : null),
    volumes: m?.volumes,
    genres: m?.genres,
    cover: { medium: c.large, large: c.extraLarge || c.large, color: c.color },
  }, now);
}

export function createAniList(http) {
  const run = async (query, variables, signal) => {
    const res = await http(ENDPOINT, { method: 'POST', body: { query, variables }, signal });
    if (res === null) return null;
    if (res.errors?.length || !res.data) throw new AppError(ErrorCode.UPSTREAM_ERROR);
    return res.data;
  };
  return {
    async search(q, { signal } = {}) {
      const media = (await run(SEARCH_QUERY, { q }, signal))?.Page?.media || [];
      return media.flatMap(m => { try { return [mapMedia(m)]; } catch { return []; } });   // skip a malformed result
    },
    async getById(id, { signal } = {}) {
      const m = (await run(BY_ID_QUERY, { id: Number(id) }, signal))?.Media;
      return m ? mapMedia(m) : null;
    },
  };
}
