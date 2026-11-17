// make.fun's public API, GET only (https://make.fun/api/openapi.json), behind one in-memory cache keyed by path:
// a read within FRESH_MS reuses the answer with no request, concurrent reads share one request, and an older read
// revalidates through the browser's HTTP cache (cache: 'no-cache' sends If-None-Match; make.fun answers 304 within
// the minute). An unchanged ETag hands back the same object, so a view tells "nothing changed" with ===.

export const ORIGIN = 'https://make.fun';
const FRESH_MS = 30_000;
const memo = new Map();
const viewStats = { requests: 0, unchanged: 0, fromMemory: 0 };

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Writes the header's line from the real counts, nothing else. */
function showStats() {
  const el = document.getElementById('perf');
  if (el) el.textContent = `this view: ${plural(viewStats.requests, 'request', 'requests')} · ${viewStats.unchanged} unchanged (ETag) · ${viewStats.fromMemory} from memory`;
}

function countRead(kind) {
  viewStats[kind]++;
  showStats();
}

/** Starts the counts over when a route begins loading. */
export function resetViewStats() {
  viewStats.requests = viewStats.unchanged = viewStats.fromMemory = 0;
  showStats();
}

export function revalidateWithEtag(path, force = false) {
  const hit = memo.get(path);
  if (hit?.pending) return countRead('fromMemory'), hit.pending;
  if (!force && hit && Date.now() - hit.at < FRESH_MS) return countRead('fromMemory'), Promise.resolve(hit.data);
  countRead('requests');
  const pending = fetch(ORIGIN + '/api' + path, { cache: 'no-cache', signal: AbortSignal.timeout(20_000) })
    .then(async (res) => {
      if (!res.ok) throw new Error(res.status === 404 ? 'make.fun has no such page.' : `make.fun answered ${res.status}. Try again in a moment.`);
      const etag = res.headers.get('etag');
      const same = hit && etag && etag === hit.etag;
      if (same) countRead('unchanged');
      const data = same ? hit.data : await res.json();
      memo.set(path, { at: Date.now(), etag, data });
      return data;
    })
    .catch((error) => {
      hit ? memo.set(path, hit) : memo.delete(path);
      throw error;
    });
  memo.set(path, { ...hit, pending });
  return pending;
}

/** When the answer for `path` was last read from make.fun, as 'HH:MM UTC'. */
export function updatedAt(path) {
  const at = memo.get(path)?.at;
  return at ? new Date(at).toISOString().slice(11, 16) + ' UTC' : '';
}

/** The last answer read for `path`, with no request, or undefined. */
export const cached = (path) => memo.get(path)?.data;

/** Stale-while-revalidate: paints the cached answer at once, then the fresh one only if it changed. */
export async function watch(path, paint) {
  const stale = memo.get(path)?.data;
  if (stale) paint(stale);
  const fresh = await revalidateWithEtag(path);
  if (fresh !== stale) paint(fresh);
}

/** The four reads, one per surface; the bounty read is shared by the bounty pane and the leaderboard's prize column. */
export const api = {
  board: () => '/competitions?status=open&activity=times',
  bounty: (slug) => `/competitions/${encodeURIComponent(slug)}?submissions=summary`,
  leaderboard: (slug) => `/competitions/${encodeURIComponent(slug)}/leaderboard?rows=first`,
  account: (handle) => `/profiles/${encodeURIComponent(handle)}`,
};
