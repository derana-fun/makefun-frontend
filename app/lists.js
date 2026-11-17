// Full leaderboard (windowed) and public profile.
import { getLeaderboard, getBounty, getProfile, esc, money, int, pct, utc, safeUrl, API } from './data.js';
import { proof } from './app.js';

const $ = (s, r = document) => r.querySelector(s);
const ROW_H = 44;
export const LEADERBOARD_PAGE_SIZE = 200;

/** Render only the rows in view into a small pool of reused nodes; scrolling patches them in place. */
export function windowRows(box, rows, fill, make) {
  const sizer = box.firstElementChild, want = Math.min(rows.length, Math.ceil(box.clientHeight / ROW_H) + 8);
  sizer.style.height = rows.length * ROW_H + 'px';
  while (sizer.children.length < want) sizer.appendChild(make());
  while (sizer.children.length > want) sizer.lastChild.remove();
  const first = Math.max(0, Math.min(rows.length - want, Math.floor(box.scrollTop / ROW_H) - 3));
  [...sizer.children].forEach((n, i) => { n.style.transform = `translateY(${(first + i) * ROW_H}px)`; fill(n, rows[first + i]); });
}

const setText = (n, sel, v) => { const c = n.querySelector(sel); if (c.textContent !== v) c.textContent = v; };
const makeVrow = () => { const d = document.createElement('div'); d.className = 'vrow'; d.innerHTML = '<span class=rk></span><a class=who></a><span class=ttl></span><b class=wr></b><span class=iv></span><span class=pz></span><span class=st></span>'; return d; };

export async function showLeaderboard(slug, t, cur) {
  const page = $('#page'), [lb, b] = await Promise.all([getLeaderboard(slug), getBounty(slug).catch(() => null)]);
  if (t !== cur()) return;
  const prize = new Map(((b && b.rewardsNow) || []).map((r) => [r.place, r.amountUsd]));
  let rows = lb.rows, q = '';
  document.title = 'Leaderboard | ' + (b ? b.title : slug);
  page.innerHTML = `<a class=back href="#/bounty/${encodeURIComponent(slug)}">← ${esc(b ? b.title : slug)}</a>
<div class=head><div><h1>Leaderboard</h1><p class=muted>${esc(lb.label)}, with its 90% interval. ${lb.live ? 'Scores are provisional until the final heat.' : ''}</p></div>
<input id=lq type=search placeholder="Filter by handle or title" aria-label="Filter leaderboard"></div>
<p class=muted id=lcount data-total="${rows.length}"></p>
<div class="vhead"><span>#</span><span>Entry</span><span></span><span>${esc(lb.label)}</span><span>90% interval</span><span>Prize now</span><span>Status</span></div>
<div class=vbox tabindex=0 aria-label="Leaderboard rows"><div class=sizer></div></div><p id=lnone class=muted hidden>No entry matches this filter.</p>`;
  const box = $('.vbox', page);
  const fill = (n, r) => {
    const a = n.querySelector('.who'), href = '#/u/' + encodeURIComponent(r.handle);
    if (a.getAttribute('href') !== href) a.setAttribute('href', href);
    setText(n, '.rk', '#' + r.rank); setText(n, '.who', r.handle); setText(n, '.ttl', r.title);
    setText(n, '.wr', lb.key === 'judge' ? pct(r.v) : r.v == null ? '–' : String(r.v));
    setText(n, '.iv', r.lo == null ? '' : `${pct(r.lo)} – ${pct(r.hi)}`);
    setText(n, '.pz', r.prize && prize.has(r.prize) ? money(prize.get(r.prize)) : '–');
    setText(n, '.st', !r.valid ? 'invalid' : r.prov ? 'provisional' : 'final');
  };
  const draw = () => {
    $('#lcount', page).textContent = `Showing ${Math.min(rows.length, box.querySelectorAll('.vrow').length)} rows in the DOM of ${int(rows.length)}${rows.length !== lb.rows.length ? ' matching (of ' + int(lb.rows.length) + ')' : ''}.`;
    $('#lnone', page).hidden = rows.length > 0;
    windowRows(box, rows, fill, makeVrow);
    $('#lcount', page).textContent = `${box.querySelectorAll('.vrow').length} rows in the DOM of ${int(rows.length)}${rows.length !== lb.rows.length ? ' matching (of ' + int(lb.rows.length) + ')' : ''}.`;
    $('#lcount', page).dataset.total = rows.length;
  };
  let raf = 0;
  box.onscroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  $('#lq', page).oninput = (e) => { q = e.target.value.trim().toLowerCase(); rows = q ? lb.rows.filter((r) => r.handle.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)) : lb.rows; box.scrollTop = 0; draw(); proof(); };
  window.pageRefresh = async () => { const nl = await getLeaderboard(slug, true); if (cur() !== t) return; lb.rows = nl.rows; rows = q ? nl.rows.filter((r) => r.handle.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)) : nl.rows; draw(); };
  draw();
}

const link = (href, text) => { const u = safeUrl(href); return u ? `<a href="${esc(u)}" rel="noopener noreferrer" target=_blank>${esc(text)}</a>` : ''; };

export async function showProfile(handle, t, cur) {
  const page = $('#page');
  let p;
  try { p = await getProfile(handle); } catch (e) {
    if (t !== cur()) return;
    page.innerHTML = `<a class=back href="#/">← Board</a><div class=card><h1>No profile “${esc(handle)}”</h1><p class=muted>make.fun has no public account with that handle (${esc(e.message)}).</p></div>`;
    return;
  }
  if (t !== cur()) return;
  document.title = (p.display_name || p.handle) + ' | make.fun bounties';
  const r = p.record || {}, sols = p.solutions || [], pay = p.payouts || [];
  const links = [p.github_login && link('https://github.com/' + encodeURIComponent(p.github_login), 'GitHub'), p.x && link(/^https?:/.test(p.x) ? p.x : 'https://x.com/' + encodeURIComponent(String(p.x).replace(/^@/, '')), 'X'), p.wallet && link(p.wallet.explorer_url, 'Wallet'), p.discord && esc(p.discord)].filter(Boolean);
  const av = p.avatar && /^\/api\//.test(p.avatar) ? `<img class=av src="${API.replace('/api', '')}${esc(p.avatar)}" alt="" width=56 height=56>` : `<span class=av aria-hidden=true>${esc(p.handle[0].toUpperCase())}</span>`;
  const stat = (k, v) => `<div class=tile><span class=lbl>${k}</span><b class=big>${esc(v)}</b></div>`;
  const solRow = (s) => `<li><a class=st1 href="#/bounty/${encodeURIComponent(s.competition.slug)}">${esc(s.title)}</a><span class=muted>${esc(s.competition.title)} · ${utc(s.entered_at)}</span><span class=num>${s.placement ? '#' + s.placement : s.score ? esc(s.score.display) : '–'}${s.prize_usd ? ' · ' + money(s.prize_usd) : ''}</span></li>`;
  let shown = 12;
  page.innerHTML = `<a class=back href="#/">← Board</a>
<div class="head prof">${av}<div><h1>${esc(p.display_name || p.handle)}</h1><p class=muted>@${esc(p.handle)} · joined ${utc(p.joined_at)}${p.house ? ' · house account' : ''}</p>${p.bio ? `<p>${esc(p.bio)}</p>` : ''}<p class=links>${links.join(' ')}</p></div></div>
<div class=tiles>${stat('Entered', int(r.competitions_entered))}${stat('Placed', int(r.competitions_placed))}${stat('Won', int(r.competitions_won))}${stat('Prizes', money(r.prize_usd))}</div>
<div class=card><h2>Entries <span class=muted>${sols.length}</span></h2><ul class=list id=sols data-total="${sols.length}">${sols.slice(0, shown).map(solRow).join('') || '<li class=muted>No entries yet.</li>'}</ul><button id=more type=button ${sols.length > shown ? '' : 'hidden'}>Show more entries</button></div>
<div class=card><h2>Payouts <span class=muted>${pay.length}</span></h2><ul class=list>${pay.map((x) => `<li><span>${esc(x.competition ? x.competition.title : '')}</span><span class=muted>${utc(x.paid_at)} · place #${x.place}</span><span class=num>${money(x.amount_usd)} ${link(x.explorer_url, 'tx') }</span></li>`).join('') || '<li class=muted>No payouts yet.</li>'}</ul></div>`;
  $('#more', page).onclick = (e) => { shown += 12; $('#sols', page).innerHTML = sols.slice(0, shown).map(solRow).join(''); e.target.hidden = sols.length <= shown; proof(); };
}
