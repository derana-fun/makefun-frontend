// A bounty's leaderboard. One read of ?rows=first gives the top 10 whole and every other row in brief (thousands of
// rows in a few hundred KB); the prize column comes from the bounty, usually already cached by its pane. Rows draw
// 50 at a time with paginate(), and the filter redraws only the table body.
import { api, revalidate } from './lib/cache.js';
import { avatar, esc, money, paginate } from './lib/ui.js';

/** The rank key's value as people read it: a win rate in millionths as a percentage, else the API's own display. */
function score(column, row) {
  if (row.value == null) return '–';
  if (!column?.source?.endsWith('_micro')) return esc(row.display ?? row.value);
  const { low, high } = row.interval ?? {};
  const spread = low != null ? ` <span class="label">±${((high - low) / 2e4).toFixed(1)}</span>` : '';
  return `${(row.value / 1e4).toFixed(1)}%${spread}`;
}

export async function render(main, slug, signal) {
  const [board, bounty] = await Promise.all([revalidate(api.leaderboard(slug)), revalidate(api.bounty(slug)).catch(() => null)]);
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
    <td><a class="who" href="#/u/${encodeURIComponent(e.handle)}">${avatar(e.image, e.handle, 28)}<span><b>${esc(e.title || 'Untitled')}</b><span class="label">@${esc(e.handle)}${e.house ? ', house entry' : ''}</span></span></a></td>
    <td class="r">${score(column, e)}</td>
    <td class="r"><b>${e.prize_eligible && prizes.has(e.prize_rank) ? money(prizes.get(e.prize_rank)) : ''}</b></td>
  </tr>`;

  main.innerHTML = `<section class="band"><div class="wrap">
      <h1>Leaderboard</h1>
      <dl>
        <div><dt>Ranked</dt><dd>${rows.length.toLocaleString()}</dd></div>
        <div><dt>Live pot</dt><dd>${bounty ? money(bounty.potUsd ?? bounty.rewardAmount) : '–'}</dd></div>
        <div><dt>Entry fee</dt><dd>${Number(bounty?.entryFeeUsd) ? money(bounty.entryFeeUsd) : 'Free'}</dd></div>
        <div><dt>Phase</dt><dd>${esc(phase.title ?? '–')}</dd></div>
      </dl>
    </div></section>
    <div class="wrap page">
      <a class="link" href="#/bounty/${encodeURIComponent(slug)}">${esc(title)}</a>
      <div class="actions"><input type="search" placeholder="Filter by entry or handle" aria-label="Filter entries"><span class="label">${phase.placements_held ? 'Places are unofficial until the results publish.' : 'Final places.'}</span></div>
      ${rows.length ? '' : `<p class="note">${phase.scores_visible === false ? 'Scores are held until the results publish.' : 'No ranked entries yet.'}</p>`}
      <table><thead><tr><th>Place</th><th>Entry</th><th class="r">${esc(column?.title ?? 'Score')}</th><th class="r">Prize now</th></tr></thead><tbody></tbody></table>
      <button class="more">Show 50 more</button>
    </div>`;

  const show = paginate(main.querySelector('tbody'), main.querySelector('.more'), row, 50);
  show(rows);
  main.querySelector('input').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    show(q ? rows.filter((r) => `${r.title} @${r.handle}`.toLowerCase().includes(q)) : rows);
  });
}
