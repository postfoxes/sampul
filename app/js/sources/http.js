// JSON requests to the title sources: timeout, one retry after a network error, shared error codes.
import { AppError, ErrorCode } from '../errors.js';

export const TIMEOUT_MS = 15_000;
export const RETRY_DELAY_MS = 1_000;

const isAbort = e => e?.name === 'AbortError';

/**
 * fetch/sleep/isOnline are injectable so sources can be tested without network.
 * @returns {(url: string, opts?: { method?: string, body?: object, signal?: AbortSignal, limitStatus?: number[] }) => Promise<any>}
 *   parsed JSON, or null for 404
 */
export function createHttp(deps = {}) {
  const doFetch = deps.fetch || ((...a) => globalThis.fetch(...a));
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  const isOnline = deps.isOnline || (() => globalThis.navigator?.onLine !== false);

  // The timeout covers the body too: a stalled download must not hang the search.
  async function once(url, { method = 'GET', body, signal, limitStatus = [429] }) {
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) ctrl.abort();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, TIMEOUT_MS);
    try {
      const res = await doFetch(url, {
        method,
        ...(body ? { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) } : {}),
        signal: ctrl.signal, referrerPolicy: 'no-referrer', credentials: 'omit',
      });
      if (limitStatus.includes(res.status)) throw new AppError(ErrorCode.RATE_LIMITED);
      if (res.status === 404) return null;
      if (!res.ok) throw new AppError(ErrorCode.UPSTREAM_ERROR, undefined, { status: res.status });
      const text = await res.text();
      try { return JSON.parse(text); } catch { throw new AppError(ErrorCode.UPSTREAM_ERROR, undefined, { reason: 'bukan JSON' }); }
    } catch (e) {
      if (e instanceof AppError) throw e;
      if (isAbort(e) && !timedOut) throw e;   // cancelled by the caller
      throw new AppError(ErrorCode.NETWORK_OFFLINE, timedOut ? 'Sumber data tidak merespons. Coba lagi.' : 'Tidak bisa menghubungi sumber data. Periksa koneksi internet.', { timedOut });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  return async (url, opts = {}) => {
    if (!isOnline()) throw new AppError(ErrorCode.NETWORK_OFFLINE);
    try {
      return await once(url, opts);
    } catch (e) {
      if (e?.code !== ErrorCode.NETWORK_OFFLINE || e.details.timedOut) throw e;
      await sleep(RETRY_DELAY_MS);
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return once(url, opts);
    }
  };
}
