// An account's public profile: who it is and its links, its record, its entries (PROFILE_PAGE_SIZE at a time with paginateRows()) and
// its payouts, each linked to its transaction on the explorer. One request.
import { api, revalidateWithEtag } from './lib/etag-cache.js';
import { avatar, date, esc, money, paginateRows, proof } from './lib/ui.js';

const PROFILE_PAGE_SIZE = 20;

function entryRow(s) {
  const c = s.competition ?? {};
  const bounty = `<a href="#/bounty/${encodeURIComponent(c.slug)}">${esc(c.title)}</a>`;
  return `<tr><td><b>${esc(s.title || 'Untitled')}</b><span class="label sub"><span class="show-s">${bounty}, </span>entered ${date(s.entered_at)}</span></td>
    <td class="hide-s">${bounty}</td>
    <td class="r">${s.placement ?? '–'}</td>
    <td class="r"><b>${s.prize_usd ? money(s.prize_usd) : ''}</b></td></tr>`;
}

export async function render(main, handle, signal) {
  const p = await revalidateWithEtag(api.account(handle));
  if (signal.aborted) return;
  document.title = `@${p.handle}, Tally`;
  const r = p.record ?? {};
  const away = (url, label) => `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
  const links = [
    p.github_login && away(`https://github.com/${p.github_login}`, 'GitHub'),
    p.x?.url && away(p.x.url, 'X'),
    p.discord?.url && away(p.discord.url, 'Discord'),
    p.wallet?.explorer_url && away(p.wallet.explorer_url, 'Wallet'),
  ].filter(Boolean);
  const solutions = p.solutions ?? [];
  const payouts = p.payouts ?? [];

  main.innerHTML = `<section class="band"><div class="wrap">
      <span class="who">${avatar(p.image ?? p.avatar, p.handle, 48)}<span><h1>${esc(p.display_name || '@' + p.handle)}</h1>${p.display_name ? `<span>@${esc(p.handle)}</span>` : ''}</span></span>
      <dl>
        <div><dt>Prizes won</dt><dd>${money(r.prize_usd ?? 0)}</dd></div>
        <div><dt>Entered</dt><dd>${r.competitions_entered ?? 0}</dd></div>
        <div><dt>Placed</dt><dd>${r.competitions_placed ?? 0}</dd></div>
        <div><dt>Won</dt><dd>${r.competitions_won ?? 0}</dd></div>
        <div><dt>Podiums</dt><dd>${r.podium_finishes ?? 0}</dd></div>
        <div><dt>Best place</dt><dd>${r.best_placement ?? '–'}</dd></div>
      </dl>
    </div></section>
    <div class="wrap page">
      <div class="actions"><span class="label">Joined ${date(p.joined_at)}</span>${links.join('')}</div>
      ${p.bio ? `<p>${esc(p.bio)}</p>` : ''}
      ${payouts.length ? `<h3>Payouts</h3><table><tbody>${payouts
        .map((x) => `<tr><td><a href="#/bounty/${encodeURIComponent(x.competition?.slug)}">${esc(x.competition?.title)}</a><span class="label sub">Place ${x.place}, paid ${date(x.paid_at)}${x.explorer_url ? `, ${away(x.explorer_url, 'transaction')}` : ''}</span></td><td class="r"><b>${money(x.amount_usd)}</b></td></tr>`)
        .join('')}</tbody></table>` : ''}
      <h3>Entries</h3>
      ${solutions.length ? `<table class="entries"><thead><tr><th>Entry</th><th class="hide-s">Bounty</th><th class="r">Place</th><th class="r">Prize</th></tr></thead><tbody></tbody></table><button class="more">Show ${PROFILE_PAGE_SIZE} more</button>` : '<p class="note">No public entries yet.</p>'}
    </div>`;

  const report = () => proof(`On screen: ${main.querySelectorAll('.entries tbody tr').length} of ${solutions.length} entries (${PROFILE_PAGE_SIZE} at a time), ${payouts.length} payouts · one request`);
  if (solutions.length) paginateRows(main.querySelector('.entries tbody'), main.querySelector('.more'), entryRow, PROFILE_PAGE_SIZE)(solutions);
  main.querySelector('.more')?.addEventListener('click', report);
  report();
}
