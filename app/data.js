// Data layer: one shared, ETag-revalidated, bounded cache over make.fun's public API, plus formatting helpers.
export const API = 'https://make.fun/api';
export const stats = { req: 0, same: 0, mem: 0, bytes: 0, last: '' };
const MAX_ENTRIES = 8, FRESH_MS = 15000;
const cache = new Map(), flight = new Map();

/** GET path once at a time (shared in-flight), from memory while fresh, else a revalidating read; a matching ETag keeps the parsed shape and skips the body. */
export function revalidate(path, shape = (x) => x, force = false) {
  const hit = cache.get(path);
  if (hit && !force && Date.now() - hit.at < FRESH_MS) { stats.mem++; cache.delete(path); cache.set(path, hit); return Promise.resolve(hit.v); }
  if (flight.has(path)) return flight.get(path);
  const p = (async () => {
    stats.req++;
    // The API sends cache-control: no-cache + ETag, so the browser's own HTTP cache revalidates with If-None-Match (a hand-set header gets a 304 without CORS headers and fails).
    let r;
    try { r = await fetch(API + path); } catch (e) { if (hit) { stats.last = 'stale'; return hit.v; } throw e; }
    const tag = r.headers.get('etag');
    if (r.ok && hit && tag && tag === hit.etag) { r.body && r.body.cancel(); stats.same++; stats.last = 'unchanged'; hit.at = Date.now(); return hit.v; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const text = await r.text();
    stats.bytes += text.length; stats.last = 'changed';
    const v = shape(JSON.parse(text));
    cache.delete(path); cache.set(path, { v, etag: tag, at: Date.now() });
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
    return v;
  })().finally(() => flight.delete(path));
  flight.set(path, p);
  return p;
}
export const cacheSize = () => cache.size;

const num = (x) => (x == null ? 0 : Number(x));
const live = (b) => b.status === 'open' && Date.parse(b.deadline) > Date.now();
export const getBoard = (force) => revalidate('/competitions?status=open&activity=times', (d) => d.items.filter(live), force);
export const getBounty = (slug, force) => revalidate('/competitions/' + encodeURIComponent(slug), (b) => b, force);
export const getProfile = (h, force) => revalidate('/profiles/' + encodeURIComponent(h), (p) => p, force);
/** Leaderboard kept compact: one small object per entry, the 1 MB+ body is dropped after parsing. */
export const getLeaderboard = (slug, force) => revalidate('/competitions/' + encodeURIComponent(slug) + '/leaderboard', (d) => {
  const k = d.rank_key || 'judge';
  const rows = d.entries.map((e) => ({ rank: e.rank, handle: e.handle, title: e.title || '', v: e.values[k], lo: e.values[k + '_low'], hi: e.values[k + '_high'], prov: !!(e.judge && e.judge.provisional), prize: e.prize_rank, id: e.submission_id, valid: e.values.valid !== 0 }));
  const col = d.columns.find((c) => c.key === k);
  return { key: k, label: col ? col.title : 'Score', rows, live: d.phase && d.phase.scores === 'live' };
}, force);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const money = (x) => '$' + num(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const int = (x) => num(x).toLocaleString('en-US');
export const pct = (m) => (m == null ? '–' : (m / 1e4).toFixed(2) + '%');
export function left(ms) {
  if (ms <= 0) return 'closed';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s % 60}s`;
}
export const utc = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }) + ' UTC';
/** Only http(s) links survive; anything else (javascript:, data:) returns ''. */
export function safeUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; }
}
/** decodeURIComponent that never throws: a malformed escape returns null. */
export function unhash(s) { try { return decodeURIComponent(s); } catch { return null; } }
