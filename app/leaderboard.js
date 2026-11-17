// A bounty's leaderboard. One read of ?rows=first gives the top 10 whole and every other row in brief (thousands of
// rows in a few hundred KB); the prize column comes from the bounty, usually already cached by its pane. Rows draw
// LEADERBOARD_PAGE_SIZE at a time with windowRows(), and the filter redraws only the table body.
import { api, revalidateWithEtag, updatedAt } from './lib/etag-cache.js';
import { avatar, date, esc, money, windowRows, proof } from './lib/ui.js';

export const LEADERBOARD_PAGE_SIZE = 50;

/** The rank key's value as people read it: a win rate in millionths as a percentage with a bar, else the API's own display. */
function score(column, row) {
  if (row.value == null) return '–';
  if (!column?.source?.endsWith('_micro')) return esc(row.display ?? row.value);
  const { low, high } = row.interval ?? {};
  const spread = low != null ? ` <span class="label">±${((high - low) / 2e4).toFixed(1)}</span>` : '';
  return `${(row.value / 1e4).toFixed(1)}%${spread}<span class="bar"><i style="width:${(row.value / 1e4).toFixed(1)}%"></i></span>`;
}

export async function showLeaderboard(main, slug, signal) {
  const [board, bounty] = await Promise.all([revalidateWithEtag(api.leaderboard(slug)), revalidateWithEtag(api.bounty(slug)).catch(() => null)]);
  if (signal.aborted) return;
  const title = board.competition?.title ?? bounty?.title ?? slug;
  document.title = `Leaderboard, ${title}, Tally`;
  const key = board.rank_key;
  const column = board.columns?.find((c) => c.key === key);
  const prizes = new Map((bounty?.rewardsNow ?? []).map((r) => [r.place, r.amountUsd]));
  const rows = [
    ...(board.entries ?? []).map((e) => ({ ...e, value: e.values?.[key], display: e.display?.[key] })),
    ...(board.rest ?? []),
  ];
  const phase = board.phase ?? {};

  const row = (e) => `<tr>
    <td class="num"><b>${e.rank ?? '–'}</b></td>
    <td><a class="who" href="#/u/${encodeURIComponent(e.handle)}">${avatar(e.image, e.handle, 28)}<span><b>${esc(e.title || 'Untitled')}</b><span class="label">@${esc(e.handle)}${e.house ? ', house entry' : ''}${e.received_at ? `, entered ${date(e.received_at)}` : ''}</span></span></a></td>
    <td class="r score">${score(column, e)}</td>
    <td class="r"><b>${e.prize_eligible && prizes.has(e.prize_rank) ? money(prizes.get(e.prize_rank)) : ''}</b></td>
  </tr>`;

  main.innerHTML = `<section class="band"><div class="wrap">
      <h1>Leaderboard, ${esc(title)}</h1>
      <dl>
        <div><dt>Ranked</dt><dd>${rows.length.toLocaleString()}</dd></div>
        <div><dt>Live pot</dt><dd>${bounty ? money(bounty.potUsd ?? bounty.rewardAmount) : '–'}</dd></div>
        <div><dt>Paid places</dt><dd>${prizes.size || '–'}</dd></div>
        <div><dt>Updated</dt><dd>${updatedAt(api.leaderboard(slug))}</dd></div>
      </dl>
    </div></section>
    <div class="wrap page">
      <nav class="crumbs label" aria-label="Breadcrumb"><a class="link" href="#/">Live bounties</a> / <a class="link" href="#/bounty/${encodeURIComponent(slug)}">${esc(title)}</a> / Leaderboard</nav>
      <div class="actions"><input type="search" placeholder="Filter by entry or handle" aria-label="Filter entries"><span class="label status"></span><span class="label">${LEADERBOARD_PAGE_SIZE} rows a page, Show more adds the next</span><span class="label">${esc(phase.title ?? '')} phase${phase.placements_held ? ', places unofficial until the results publish' : ''}</span></div>
      ${rows.length ? '' : `<p class="note">${phase.scores_visible === false ? 'Scores are held until the results publish.' : 'No ranked entries yet.'}</p>`}
      <table><thead><tr><th>Place</th><th>Entry</th><th class="r">${esc(column?.title ?? 'Score')}${column?.source?.endsWith('_micro') ? ', ± its 90% range' : ''}</th><th class="r">Prize now</th></tr></thead><tbody></tbody></table>
      <button class="more">Show ${LEADERBOARD_PAGE_SIZE} more</button>
    </div>`;

  const show = windowRows(main.querySelector('tbody'), main.querySelector('.more'), row, LEADERBOARD_PAGE_SIZE, main.querySelector('.status'));
  let matching = rows;
  const report = () => proof(`On screen: ${main.querySelectorAll('tbody tr').length.toLocaleString()} of ${matching.length.toLocaleString()} rows in the DOM (${LEADERBOARD_PAGE_SIZE} at a time) · filtering redraws only the table body`);
  main.querySelector('.more').addEventListener('click', report);
  show(rows);
  report();
  main.querySelector('input').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    show((matching = q ? rows.filter((r) => `${r.title} @${r.handle}`.toLowerCase().includes(q)) : rows));
    report();
  });
}
