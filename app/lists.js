// Wanted · long lists: the virtual window, the leaderboard page and the profile page.
import { getBoard, getLeaders, getProfile, avatar, esc, int, money, pct, when, day, left, usd } from './data.js';

/** Paint only the rows in view (plus a margin) into box; note() is told the window, e.g. "rows 1 to 7 of 457, 13 in the DOM". */
export function windowed(box, rows, rowH, draw, note) {
  box.innerHTML = '<div class=vsp><div class=vwin></div></div>';
  const sp = box.firstChild, win = sp.firstChild;
  sp.style.height = rows.length * rowH + 'px';
  let lo = -1, hi = -1;
  const paint = (force) => {
    const view = box.clientHeight || 360, top = box.scrollTop;
    const a = Math.max(0, Math.floor(top / rowH) - 3), b = Math.min(rows.length, Math.ceil((top + view) / rowH) + 3);
    if (force || a !== lo || b !== hi) { lo = a; hi = b; win.style.transform = `translateY(${a * rowH}px)`; win.innerHTML = rows.slice(a, b).map(draw).join(''); }
    const first = Math.min(rows.length, Math.floor(top / rowH) + 1), last = Math.min(rows.length, Math.ceil((top + view) / rowH));
    note(rows.length ? `rows ${first} to ${last} of ${int(rows.length)}, ${hi - lo} in the DOM` : 'no rows');
  };
  box.onscroll = () => paint(false);
  box.scrollTop = 0; paint(true);
  return () => paint(true);
}

export const score = (r, key) => (key === 'judge' ? pct(r.v) : r.s ?? '–');
const range = (r, key) => (key === 'judge' && r.lo != null ? `${(r.lo / 1e4).toFixed(1)}% to ${(r.hi / 1e4).toFixed(1)}%` : '');
export const prizes = (b) => new Map(b ? b.pay : []);

const profile = (h) => '#/u/' + encodeURIComponent(h);
/** One leaderboard row; sel marks the highlighted entrant. */
export const leaderRow = (r, key, pz, sel, full) => `<div class="lrow${r.rank === sel ? ' sel' : ''}" data-rank="${r.rank}" tabindex=0>
<span class=rk>${r.rank}</span>${avatar(r.img, r.h)}
<span class=who><a href="${profile(r.h)}">${esc(r.h)}</a>${full ? `<small>${esc(r.t)}</small>` : ''}</span>
<span class=sc><b class=num>${score(r, key)}</b>${full ? `<small>${range(r, key)}</small>` : ''}</span>
${full ? `<span class=wdl>${r.w == null ? '–' : `${r.w}-${r.d}-${r.l}`}</span><span class="pz num">${pz.has(r.rank) ? money(pz.get(r.rank)) : '–'}</span>` : ''}</div>`;

/** Leaderboard page for any bounty slug: header, stats, a filterable virtual table and the selected entrant's card. */
export async function showLeaders(root, slug) {
  const [lb, board] = await Promise.all([getLeaders(slug), getBoard().catch(() => [])]);
  const b = board.find((x) => x.slug === slug), pz = prizes(b), rows = lb.rows, lead = rows[0];
  const games = lead && lead.w != null ? lead.w + lead.d + lead.l : 0;
  let sel = lead ? lead.rank : 0, shown = rows;
  const cells = [b && ['Live pot', `<b class=num>${usd(b.pot)}</b>`], b && ['Time left', `<b class=num data-end="${b.end}">${left(Date.parse(b.end) - Date.now())}</b>`],
    games && ['Judge games', `<b class=num>${games} each</b>`], lead && ['Leader', `<b class=num>@${esc(lead.h)}</b>`]].filter(Boolean);
  root.innerHTML = `<section class=lbpage><div class=head><div><div class=kick><a href="#/b/${encodeURIComponent(slug)}">${esc(lb.title)}</a></div><h1>Leaderboard</h1></div>
<div class=reward><div class="big num">${int(rows.length)}</div><small>ranked entries${b ? `, ${b.pay.length} paid places` : ''}</small></div></div>
<div class=stats style="--c:${cells.length}">${cells.map(([k, v]) => `<div><small>${k}</small>${v}</div>`).join('')}</div>
<div class=lbgrid><div class=card><h3><label for=lf>Filter by handle</label><span id=note></span></h3>
<input id=lf type=search placeholder="Handle" autocomplete=off><div class=lhead><span>#</span><span></span><span>Entrant and entry</span><span>${esc(lb.label)}</span><span>W-D-L</span><span>Prize</span></div>
<div class="vbox lbox" id=lbox></div></div><aside class="card side" id=side></aside></div></section>`;
  const key = lb.key, note = (t) => (root.querySelector('#note').textContent = t);
  const side = () => {
    const r = rows.find((x) => x.rank === sel);
    root.querySelector('#side').innerHTML = r ? `<h3><span>Selected</span><span>#${r.rank} of ${int(rows.length)}</span></h3><div class=sidehead>${avatar(r.img, r.h, 64)}<div><b class=num>@${esc(r.h)}</b><small>${esc(r.t)}</small></div></div>
<div class=kv><span>${esc(lb.label)}</span><b class=num>${score(r, key)}</b></div>${range(r, key) ? `<div class=kv><span>90% range</span><b>${range(r, key)}</b></div>` : ''}
${r.w == null ? '' : `<div class=kv><span>Record</span><b>${r.w}-${r.d}-${r.l}</b></div>`}${pz.has(r.rank) ? `<div class=kv><span>Prize now</span><b class=num>${money(pz.get(r.rank))}</b></div>` : ''}
${r.at ? `<div class=kv><span>Entered</span><b>${when(r.at)}</b></div>` : ''}<a class=btn href="${profile(r.h)}">Open @${esc(r.h)} profile</a>` : '<p class=none>No entries yet.</p>';
  };
  const box = root.querySelector('#lbox');
  const paint = () => windowed(box, shown, 54, (r) => leaderRow(r, key, pz, sel, true), note);
  let repaint = paint(); side();
  root.querySelector('#lf').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); shown = q ? rows.filter((r) => r.h.toLowerCase().includes(q)) : rows; repaint = paint(); };
  box.onclick = (e) => { const el = e.target.closest('.lrow'); if (!el || e.target.closest('a')) return; sel = +el.dataset.rank; repaint(); side(); };
  window.__ready = true;
}

/** Profile page: prize money, record, rank and the entries list. */
export async function showProfile(root, handle) {
  let p, rk;
  try { [p, rk] = await getProfile(handle); } catch { root.innerHTML = `<p class=none>No profile called “${esc(handle)}”.</p>${finder()}`; window.__ready = true; return; }
  const r = p.rec, stat = (k, v) => `<div><small>${k}</small><b class=num>${int(v)}</b></div>`;
  root.innerHTML = `<section class=pro><div class=who>${avatar(p.img, p.h, 72)}<div><div class=kick>Profile${p.joined ? ` · joined ${day(p.joined)}` : ''}</div><h1>@${esc(p.h)}</h1>${p.name ? `<div class=kick>${esc(p.name)}</div>` : ''}</div></div>
<div class=won><span class=kick>Prize money won</span><span class="num bigfig">${usd(r.prize_usd || 0)}</span></div>
<div class=g4>${stat('Entered', r.competitions_entered)}${stat('Placed', r.competitions_placed)}${stat('Won', r.competitions_won)}${stat('Podiums', r.podium_finishes)}</div>
${rk && rk.rank ? `<p class=rank>Ranked <b class=num>#${int(rk.rank)}</b> of ${int(rk.of)} by wins</p>` : ''}
<div class=card><h3><span>Entries</span><span>${Math.min(40, p.sols.length)} of ${int(p.sols.length)}</span></h3>
${p.sols.slice(0, 40).map((s) => `<a class=sol href="#/b/${encodeURIComponent(s.slug)}/leaders"><span><b>${esc(s.t)}</b><small>${esc(s.ct)}</small></span><span class="res num">${s.place ? '#' + s.place : esc(s.st)}${s.prize ? `<small>${money(s.prize)}</small>` : ''}</span></a>`).join('') || '<p class=none>No entries yet.</p>'}</div>
${finder()}</section>`;
  window.__ready = true;
}
export const finder = () => `<form class=find onsubmit="location.hash='#/u/'+encodeURIComponent(this.h.value.trim());return false"><label>Look up a handle <input name=h autocomplete=off required></label><button>Open</button></form>`;
