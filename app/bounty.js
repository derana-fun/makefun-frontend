// A bounty: title and summary, the live pot, entry fee, time left and status, its leaderboard link, the rewards table
// (places paying the same grouped into one row, each with its share of the entry fees), its dates, then the
// description and the rules folded away. On a wide screen it fills the board's side pane; on a phone it is a page.
// One request (?submissions=summary leaves out the entry list), shared with the leaderboard through lib/etag-cache.js.
import { api, cached, revalidateWithEtag, watch } from './lib/etag-cache.js';
import { markdown } from './lib/markdown.js';
import { avatar, countdown, date, esc, money, tickClocks } from './lib/ui.js';

/** Open by deadline, not by status: a bounty past its deadline may read open until its results publish. */
export function stage(b) {
  if (b.status === 'resolved') return 'Resolved';
  if (Date.parse(b.deadline) <= Date.now()) return 'Closed, judging';
  return b.acceptingSubmissions === false ? 'Not open yet' : 'Taking entries';
}

/** The rewards table, places paying the same amount grouped into one row ("4 to 10"). */
function rewardsTable(rows = []) {
  if (!rows.length) return '<p class="note">No rewards table published.</p>';
  const runs = [];
  for (const r of rows) {
    const last = runs.at(-1);
    if (last && last[2].amountUsd === r.amountUsd) last[1] = r.place;
    else runs.push([r.place, r.place, r]);
  }
  return `<table><thead><tr><th>Place</th><th class="r">Prize</th><th class="r">Fee share</th><th class="r">Each now</th></tr></thead><tbody>${runs
    .map(([a, z, r]) => `<tr><td>${a === z ? a : `${a} to ${z}`}</td><td class="r">${money(r.baseUsd)}</td><td class="r">${money(r.feeShareUsd)}</td><td class="r"><b>${money(r.amountUsd)}</b></td></tr>`)
    .join('')}</tbody></table>`;
}

/** Opened, entries close, results: a bar filled to now between opening and deadline, each date beneath its step. */
function timeline(b) {
  const opened = b.opensAt ?? b.publishedAt;
  const results = b.resolvedAt ?? b.phases?.at(-1)?.endsAt;
  const span = Date.parse(b.deadline) - Date.parse(opened);
  const done = Math.min(1, Math.max(0, (Date.now() - Date.parse(opened)) / span));
  const steps = [['Opened', opened], ['Entries close', b.deadline], [b.resolvedAt ? 'Resolved' : 'Results due', results]].filter(([, at]) => at);
  return `<div class="tl"><span class="label">Entry window ${Math.round(done * 100)}% gone</span><span class="bar"><i style="width:${(done * 100).toFixed(1)}%"></i></span><dl>${steps
    .map(([label, at]) => `<div><dt class="label">${label}</dt><dd>${date(at)}</dd></div>`)
    .join('')}</dl></div>`;
}

/** The ten best entries, from the leaderboard read the leaderboard page reuses: rank, entry, judge win rate. */
function topTen(board) {
  const key = board?.rank_key;
  const rows = (board?.entries ?? []).slice(0, 10);
  if (!rows.length) return '';
  const total = rows.length && (board.entries.length + (board.rest?.length ?? 0));
  return `<h3 data-total="${total}">Leaderboard, top 10 of ${total.toLocaleString()} ranked</h3><table><tbody>${rows
    .map((e) => `<tr><td class="num"><b>${e.rank}</b></td><td><a class="who" href="#/u/${encodeURIComponent(e.handle)}">${avatar(e.image, e.handle, 22)}<b>@${esc(e.handle)}</b></a></td><td class="r num"><b>${e.values?.[key] == null ? '–' : (e.values[key] / 1e4).toFixed(1) + '%'}</b></td></tr>`)
    .join('')}</tbody></table>`;
}

export async function showBounty(target, slug, signal) {
  const asPage = target.id === 'app';
  let latest, board;
  // Read beside the bounty, not before it: the pane paints first and the top 10 fills in when this lands.
  const top = revalidateWithEtag(api.leaderboard(slug)).then((b) => {
    board = b;
    const slot = target.querySelector('.top');
    if (slot && !signal.aborted) slot.innerHTML = topTen(b);
  }, () => {});
  await watch(api.bounty(slug), (read) => {
    if (signal.aborted) return;
    // The board and the bounty are cached separately and the board is often the newer read: pot and entries only grow
    // while entries are open, so the larger pair is the later one. The rewards table is the bounty's own.
    const row = cached(api.board())?.items.find((i) => i.slug === slug);
    const b = row && Number(row.potUsd) > Number(read.potUsd) ? { ...read, potUsd: row.potUsd, entryFeesUsd: row.entryFeesUsd, submissionCount: row.submissionCount } : read;
    latest = b;
    document.title = `${b.title}, Tally`;
    const fees = Number(b.entryFeesUsd);
    const body = `<span class="label"><span class="tag">${esc(b.category)}</span>by ${esc(b.sponsor?.name ?? 'make.fun')}</span>
      <h2>${esc(b.title)}</h2>
      <p class="clamp">${esc(b.summary)}</p>
      <div class="cols"><div>
      <dl class="facts">
        <div><dt class="label">Live pot</dt><dd class="big">${money(b.potUsd ?? b.rewardAmount)}</dd></div>
        <div><dt class="label">Entry fee</dt><dd>${Number(b.entryFeeUsd) ? money(b.entryFeeUsd) : 'Free'}</dd></div>
        <div><dt class="label">Time left</dt><dd>${countdown(b.deadline)}</dd></div>
        <div><dt class="label">Status</dt><dd class="small">${stage(b)}</dd></div>
      </dl>
      <p class="label" data-live="${esc(b.slug)}"></p>
      <div class="actions">
        <a class="btn" href="https://make.fun/bounty/${encodeURIComponent(b.slug)}" target="_blank" rel="noopener">Enter on make.fun</a>
        <a class="btn field" href="#/bounty/${encodeURIComponent(b.slug)}/leaderboard">Leaderboard, ${b.submissionCount.toLocaleString()} entries</a>
      </div>
      ${fees ? `<p class="label">${money(b.rewardAmount)} reward plus ${money(fees)} paid in entry fees so far.</p>` : ''}
      <h3>Rewards</h3>${rewardsTable(b.rewardsNow)}
      </div>
      <div><div class="top">${topTen(board)}</div>${timeline(b)}</div></div>
      <details${asPage ? ' open' : ''}><summary>Description</summary><div class="prose">${markdown(b.description)}</div></details>
      ${b.rules ? `<details><summary>Full rules</summary><div class="prose">${markdown(b.rules)}</div></details>` : ''}`;
    target.innerHTML = asPage
      ? `<div class="wrap page"><nav class="crumbs label" aria-label="Breadcrumb"><a class="link" href="#/">Live bounties</a> / ${esc(b.title)}</nav>${body}</div>`
      : body;
  });
  tickClocks();
  await top;
  return latest;
}
