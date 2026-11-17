// Wanted · shell, router, evidence strip, board rail and the bounty poster. Leaderboard and profile live in lists.js.
import { ev, reset, getBoard, getEnded, getLeaders, esc, int, usd, money, left, when, unhash, avatar, ORIGIN } from './data.js';
import { windowed, leaderRow, prizes, showLeaders, showProfile, finder } from './lists.js';

import('./style.css', { with: { type: 'css' } }).then((m) => { document.adoptedStyleSheets = [m.default]; });
document.head.insertAdjacentHTML('beforeend', '<meta name=color-scheme content=light>');

const $ = (s) => document.querySelector(s);
const S = { tab: 'live', sort: 'soon', cat: 'All', q: '', live: [], ended: null, sel: '', first: 0 };
const SORTS = {
  soon: ['Closing soon', (a, b) => Date.parse(a.end) - Date.parse(b.end)],
  pot: ['Biggest pot', (a, b) => b.pot - a.pot],
  entries: ['Most entries', (a, b) => b.entries - a.entries],
};
const chip = (on, attr, label) => `<button type=button class="chip${on ? ' on' : ''}" ${attr} aria-pressed=${on}>${esc(label)}</button>`;

$('#app').innerHTML = `<header class=top><a class=mark href="#/">Wanted<i>unofficial client for make.fun</i></a>
<nav class=nav aria-label=Views><a href="#/" data-n=board>Board</a><a href="#/b" data-n=leaders id=nl>Leaders</a><a href="#/u" data-n=profile>Profile</a></nav>
<div class=evwrap><span id=ev class=ev aria-live=off></span><button id=refresh type=button>Refresh</button></div></header>
<main id=main></main>`;

// Evidence strip: every figure is read from the counters in data.js, never typed in.
const gz = async (u) => (await new Response((await fetch(u)).body.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()).byteLength;
let first = 0;
gz(location.pathname).then((b) => { first = b; tick(); });
const plural = (k, w) => `<b>${k}</b> ${w}${k === 1 ? '' : 's'}`;
function tick() {
  $('#ev').innerHTML = `<span>this view: ${plural(ev.req, 'API request')}</span><span><b>${ev.same}</b> unchanged (304)</span><span><b>${ev.mem}</b> from memory</span><span><b>${ev.img}</b> image${ev.img === 1 ? '' : 's'}</span>`
    + `<span>updated <b>${ev.at ? Math.round((Date.now() - ev.at) / 1000) : 0} s</b> ago</span><span>first load <b>${first} B</b></span>`;
  for (const el of document.querySelectorAll('[data-end]')) {
    const t = left(Date.parse(el.dataset.end) - Date.now()), pre = el.dataset.pre || '';
    if (el.textContent !== pre + t + (el.dataset.post || '')) el.textContent = pre + t + (el.dataset.post || '');
  }
}
setInterval(tick, 1000);
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') { ev.img++; e.target.classList.add('ok'); tick(); } }, true);
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

// Router: #/ and #/b/<slug> board + poster, #/b/<slug>/leaders, #/u/<handle>.
let nav = 0;
async function route() {
  const t = ++nav, [kind, a, b] = location.hash.slice(2).split('/').map(unhash);
  reset(); window.__ready = false;
  document.body.dataset.v = kind === 'u' ? 'profile' : b === 'leaders' ? 'leaders' : 'board';
  for (const l of document.querySelectorAll('.nav a')) l.classList.toggle('on', l.dataset.n === (kind === 'u' ? 'profile' : b === 'leaders' || (kind === 'b' && !a) ? 'leaders' : 'board'));
  try {
    if (kind === 'u') {
      if (!a) { $('#main').innerHTML = `<section class=pro><h1>Profile</h1><p class=none>Open anyone's page by handle.</p>${finder()}</section>`; window.__ready = true; }
      else await showProfile($('#main'), a);
    } else if (kind === 'b' && b === 'leaders') {
      S.sel = a; await showLeaders($('#main'), a);
    } else if (kind === 'b' && !a) {
      location.replace('#/b/' + encodeURIComponent(S.sel || S.live[0]?.slug || '') + '/leaders'); return;
    } else await board(t, kind === 'b' ? a : '');
  } catch (e) {
    if (t === nav) { $('#main').innerHTML = `<p class=none role=alert>Could not load this page (${esc(e.message)}). <a href="${location.hash || '#/'}" onclick="location.reload()">Retry</a></p>`; window.__ready = true; }
  }
  $('#nl').href = '#/b/' + encodeURIComponent(S.sel || S.live[0]?.slug || '') + '/leaders';
}
addEventListener('hashchange', route);

async function board(t, slug) {
  if (!$('#rail')) {
    $('#main').innerHTML = `<div class=split><aside id=rail aria-label=Bounties><h2><b id=sum></b><span id=pots></span></h2>
<div class=ctl><div class=tabs role=tablist><button role=tab data-t=live id=tl></button><button role=tab data-t=ended id=te>Ended</button></div>
<input id=q type=search placeholder="Filter bounties by name" aria-label="Filter bounties by name" autocomplete=off>
<div class=chips id=sorts></div><div class=chips id=cats></div></div><div id=rows></div></aside><article id=poster></article></div>`;
    $('#rail').addEventListener('click', (e) => {
      const el = e.target.closest('[data-t],[data-s],[data-c]'); if (!el) return;
      if (el.dataset.t) pick(el.dataset.t); else if (el.dataset.s) { S.sort = el.dataset.s; paintRail(); } else { S.cat = el.dataset.c; paintRail(); }
    });
    $('#q').oninput = (e) => { S.q = e.target.value.trim().toLowerCase(); paintRail(); };
  }
  S.live = await getBoard(); if (t !== nav) return;
  S.slug = slug;
  if (slug && !S.live.some((x) => x.slug === slug) && S.ended) S.tab = 'ended';
  await pickSel(t);
}
async function pick(tab) {
  S.tab = tab;
  if (tab === 'ended' && !S.ended) { $('#rows').innerHTML = '<p class=none>Loading ended bounties…</p>'; try { S.ended = await getEnded(); } catch { S.ended = []; $('#rows').innerHTML = '<p class=none>Could not load ended bounties.</p>'; return; } }
  paintRail();
}
const list = () => (S.tab === 'live' ? S.live : S.ended || []);
function visible() {
  return list().filter((b) => (S.cat === 'All' || b.cat === S.cat) && (!S.q || b.title.toLowerCase().includes(S.q))).sort(SORTS[S.sort][1]);
}
function paintRail() {
  const all = list(), shown = visible(), cats = ['All', ...new Set(all.map((b) => b.cat).filter(Boolean))];
  $('#sum').textContent = `${all.length} ${S.tab === 'live' ? 'live' : 'ended'}`;
  $('#pots').textContent = `${usd(all.reduce((s, b) => s + b.pot, 0))} in pots`;
  $('#tl').textContent = `Live ${S.live.length}`; $('#te').textContent = S.ended ? `Ended ${S.ended.length}` : 'Ended';
  for (const b of document.querySelectorAll('[data-t]')) { const on = b.dataset.t === S.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  $('#sorts').innerHTML = Object.entries(SORTS).map(([k, [l]]) => chip(k === S.sort, `data-s=${k}`, l)).join('');
  $('#cats').innerHTML = cats.map((c) => chip(c === S.cat, `data-c="${esc(c)}"`, c)).join('');
  $('#rows').innerHTML = shown.map((b) => `<a class="row${b.slug === S.sel ? ' sel' : ''}" href="#/b/${encodeURIComponent(b.slug)}"><span class=t>${esc(b.title)}</span>
<span class="p num">${usd(b.pot)}</span><span class=m><span ${S.tab === 'live' ? `data-end="${b.end}" data-post=" left"` : ''}>${S.tab === 'live' ? left(Date.parse(b.end) - Date.now()) + ' left' : 'ended'}</span> · ${int(b.entries)} entries</span></a>`).join('') || '<p class=none>No bounty matches.</p>';
  const on = $('#rows .sel'); if (on) on.scrollIntoView({ block: 'nearest' });
}

async function pickSel(t) {
  const all = S.live.concat(S.ended || []);
  const cur = all.find((b) => b.slug === S.slug) || (S.slug ? null : visibleFirst());
  S.sel = cur ? cur.slug : S.slug;
  document.body.classList.toggle('picked', !!S.slug);
  paintRail();
  if (!cur) { $('#poster').innerHTML = S.slug ? `<p class=none>No bounty called “${esc(S.slug)}” on this board. <a href="#/b/${encodeURIComponent(S.slug)}/leaders">Open its leaderboard</a>.</p>` : ''; window.__ready = true; return; }
  const lb = await getLeaders(cur.slug).catch(() => null); if (t !== nav) return;
  poster(cur, lb);
  window.__ready = true;
}
const visibleFirst = () => { const v = S.live.slice().sort(SORTS.soon[1]); return v[0]; };

/** Rubber stamp, from the bounty's own deadline: open, closing within six hours, or time up. */
function stampOf(b) {
  const ms = Date.parse(b.end) - Date.now();
  if (b.status !== 'open') return ['RESOLVED', `closed ${when(b.end)}`];
  return ms <= 0 ? ['TIME UP', `closed ${when(b.end)}`] : ms < 6 * 36e5 ? ['CLOSING SOON', `closes ${when(b.end)}`] : ['OPEN', `closes ${when(b.end)}`];
}
function poster(b, lb) {
  const [word, sub] = stampOf(b), cents = money(b.pot).slice(-3), dollars = money(b.pot).slice(0, -3);
  const mx = Math.max(...b.pay.map((p) => p[1]), 1), groups = [];
  for (const [place, amt] of b.pay) { const g = groups[groups.length - 1]; if (g && g.amt === amt) g.to = place; else groups.push({ from: place, to: place, amt }); }
  const live = b.status === 'open' && Date.parse(b.end) > Date.now(), now = Date.now();
  const phases = [['Opened', when(b.start), 1], live && ['Now', when(now), 2], [live ? 'Closes' : 'Closed', when(b.end), live ? 0 : 1]].filter(Boolean);
  const rows = lb ? lb.rows : [], pz = prizes(b);
  $('#poster').innerHTML = `<a class=back href="#/">‹ All bounties</a><div class=head><div><div class=kick>${esc(b.cat)} · ${live ? 'open, taking entries' : 'ended'}</div><h1>${esc(b.title)}</h1>${b.about ? `<p class=about>${esc(b.about)}</p>` : ''}</div>
<div class=stamp>${word}<small>${sub}</small></div>
<div class=reward><div class="big num">${dollars}<span>${cents}</span></div><small>${b.payers ? `live pot, ${int(b.payers)} entry fees paid` : 'pot'}</small></div></div>
<div class=stats><div><small>Entry fee</small><b class=num>${b.fee ? money(b.fee) : 'Free'}</b></div><div><small>Time left</small><b class=num ${live ? `data-end="${b.end}"` : ''}>${live ? left(Date.parse(b.end) - now) : 'closed'}</b></div><div><small>Entries</small><b class=num>${int(b.entries)}</b></div><div><small>Base reward</small><b class=num>${usd(b.base)}</b></div></div>
<div class=pcols><div class=pc>
<div class=card><h3><span>Rewards, ${b.pay.length} paid places</span><span>pays now</span></h3><table>${groups.map((g) => `<tr><td>${g.from === g.to ? '#' + g.from : `#${g.from} to ${g.to}`}</td><td class=barcell><div class=bar style="width:${Math.max(3, Math.round(g.amt / mx * 100))}%"></div></td><td class="r num">${money(g.amt)}${g.from === g.to ? '' : ' each'}</td></tr>`).join('')}</table></div>
<div class=card><h3><span>Leaderboard</span><span id=note></span></h3><div class="vbox mini" id=mini></div><a class=more href="#/b/${encodeURIComponent(b.slug)}/leaders">Full leaderboard${rows.length ? `, ${int(rows.length)} ranked` : ''}</a></div></div>
<div class=pc><div class=card><h3><span>Dates and phases</span></h3>${phases.map(([k, v, s]) => `<div class="ph${s === 2 ? ' now' : ''}"><i class=s${s}></i><div><b>${k}</b><span>${v}</span></div></div>`).join('')}</div>
${b.skills.length ? `<div class=card><h3><span>Skills asked</span></h3><p class=skills>${b.skills.map(esc).join(' · ')}</p></div>` : ''}
<a class="card enter" href="${ORIGIN}/bounty/${encodeURIComponent(b.slug)}" rel=noopener><b class=num>${live ? 'Enter on make.fun' : 'See it on make.fun'}</b>${b.fee ? `<span>${money(b.fee)} in USDC, once per account</span>` : '<span>Opens make.fun in a new page</span>'}</a></div></div>`;
  const mini = $('#mini');
  if (lb) windowed(mini, rows, matchMedia('(max-width:760px)').matches ? 44 : 36, (r) => leaderRow(r, lb.key, pz, 1, false), (t) => ($('#note').textContent = t));
  else mini.innerHTML = '<p class=none>No leaderboard yet.</p>';
  tick();
}

async function refresh() {
  const btn = $('#refresh'); btn.disabled = true;
  try {
    if ($('#poster') && document.body.dataset.v === 'board') {
      S.live = await getBoard(true);
      const cur = S.live.concat(S.ended || []).find((b) => b.slug === S.sel);
      paintRail(); if (cur) poster(cur, await getLeaders(cur.slug, true).catch(() => null));
    } else route();
  } catch { /* the strip keeps its last numbers */ }
  btn.disabled = false; tick();
}
$('#refresh').onclick = refresh;
setInterval(() => { if (!document.hidden && document.body.dataset.v === 'board') refresh(); }, 45000);
route();
