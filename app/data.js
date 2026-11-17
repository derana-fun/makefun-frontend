// Wanted · data layer. One small cache over make.fun's public API that revalidates by ETag, the counters the
// evidence strip prints, compact shapes for each endpoint, and the formatters every view shares.
export const ORIGIN = 'https://make.fun';
const API = ORIGIN + '/api';

/** What this view has cost so far. reset() starts a fresh count on every navigation. */
export const ev = { req: 0, same: 0, mem: 0, img: 0, at: 0 };
export const reset = () => { ev.req = ev.same = ev.mem = ev.img = 0; };

const MEM_MS = 20000, KEEP = 6;
const mem = new Map(), flight = new Map();

/**
 * GET path through the cache. Fresh entries come from memory (counted), stale ones are asked again: the browser
 * sends If-None-Match itself, and a body whose ETag matches the stored one is counted as unchanged and dropped.
 * A failed network read serves the stale copy if there is one.
 */
function get(path, shape, force) {
  const hit = mem.get(path);
  if (hit && !force && Date.now() - hit.at < MEM_MS) { ev.mem++; ev.at = hit.at; return Promise.resolve(hit.v); }
  if (flight.has(path)) return flight.get(path);
  const p = (async () => {
    ev.req++;
    let r;
    try { r = await fetch(API + path); } catch (e) { if (hit) return hit.v; throw e; }
    if (!r.ok) { if (hit) return hit.v; throw new Error('HTTP ' + r.status); }
    const tag = r.headers.get('etag');
    if (hit && tag && tag === hit.tag) { r.body && r.body.cancel(); ev.same++; hit.at = ev.at = Date.now(); return hit.v; }
    const v = shape(await r.json());
    ev.at = Date.now(); mem.delete(path); mem.set(path, { v, tag, at: ev.at });
    while (mem.size > KEEP) mem.delete(mem.keys().next().value);
    return v;
  })().finally(() => flight.delete(path));
  flight.set(path, p);
  return p;
}

const n = (x) => (x == null || x === '' ? 0 : Number(x));
const bounty = (b) => ({
  slug: b.slug, title: b.title, cat: b.category || '', skills: b.skills || [], about: b.summary || '',
  end: b.deadline, start: b.publishedAt, status: b.status, base: n(b.rewardAmount), pot: n(b.potUsd ?? b.rewardAmount),
  fee: b.entryFeeUsd == null ? 0 : n(b.entryFeeUsd), payers: n(b.entryFeePayers), entries: n(b.submissionCount),
  pay: (b.rewardsNow || Object.entries(b.rewards || {}).map(([place, amountUsd]) => ({ place, amountUsd }))).map((r) => [n(r.place), n(r.amountUsd)]),
});

export const getBoard = (force) => get('/competitions?status=open&activity=times',
  (d) => d.items.map(bounty).filter((b) => b.status === 'open' && Date.parse(b.end) > Date.now()), force);
export const getEnded = (force) => get('/competitions?status=resolved', (d) => d.items.map(bounty), force);

const row = (x, full) => ({
  rank: x.rank, h: x.handle, t: x.title || '', prize: x.prize_rank,
  img: x.image || '', v: full ? x.values : x.value,
});
export const getLeaders = (slug, force) => get('/competitions/' + encodeURIComponent(slug) + '/leaderboard?rows=first', (d) => {
  const key = d.rank_key || 'judge', col = (d.columns || []).find((c) => c.key === key);
  const head = d.entries.map((x) => {
    const j = x.judge || {};
    return { ...row(x), s: x.display && x.display[key], v: x.values[key], lo: x.values[key + '_low'], hi: x.values[key + '_high'], w: j.wins, d: j.draws, l: j.losses, at: x.received_at };
  });
  const tail = (d.rest || []).map((x) => ({ ...row(x), s: x.display, v: x.value, lo: x.interval && x.interval.low, hi: x.interval && x.interval.high }));
  return { title: d.competition.title, key, label: col ? col.title : 'Score', rows: head.concat(tail) };
}, force);

export const getProfile = (h) => Promise.all([
  get('/profiles/' + encodeURIComponent(h), (p) => ({
    h: p.handle, name: p.display_name, img: p.image || '', joined: p.joined_at, rec: p.record || {},
    sols: (p.solutions || []).map((s) => ({ t: s.title, slug: s.competition.slug, ct: s.competition.title, st: s.competition.status, place: s.placement, prize: s.prize_usd, at: s.entered_at })),
  })),
  get('/rankings/' + encodeURIComponent(h), (r) => ({ rank: r.account && r.account.rank, of: r.total })).catch(() => null),
]);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const int = (x) => n(x).toLocaleString('en-US');
export const money = (x) => '$' + n(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** A whole-dollar figure when there are no cents, else two decimals. */
export const usd = (x) => (Number.isInteger(n(x)) ? '$' + int(x) : money(x));
export const pct = (m) => (m == null ? '–' : (m / 1e4).toFixed(2) + '%');
export const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }) + ' UTC';
export const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export function left(ms) {
  if (ms <= 0) return 'closed';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}
export const unhash = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };

/** Avatar box: the initial always sits underneath, the image only for make.fun's own avatar paths (set crossOrigin before src). */
export const avatar = (src, name, px = 28) => {
  const ok = typeof src === 'string' && src.startsWith('/api/avatars/');
  return `<span class=av style="--s:${px}px" data-i="${esc((name || '?')[0].toUpperCase())}">${ok ? `<img crossorigin=anonymous loading=lazy decoding=async alt="" width=${px} height=${px} src="${ORIGIN + esc(src)}">` : ''}</span>`;
};
