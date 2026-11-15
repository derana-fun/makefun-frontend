// A bounty: title and summary, the live pot, entry fee, time left and status, its leaderboard link, the rewards table
// (places paying the same grouped into one row, each with its share of the entry fees), its dates, then the
// description and the rules folded away. On a wide screen it fills the board's side pane; on a phone it is a page.
// One request (?submissions=summary leaves out the entry list), shared with the leaderboard through lib/cache.js.
import { api, watch } from './lib/cache.js';
import { markdown } from './lib/markdown.js';
import { countdown, date, esc, money, tickClocks } from './lib/ui.js';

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

/** Opening, each phase's end, the deadline and resolution, in order, each date once. */
function timeline(b) {
  const seen = new Set();
  return `<dl class="dates">${[
    ['Opened', b.opensAt ?? b.publishedAt],
    ...(b.phases ?? []).map((p) => [`${p.title} ends`, p.endsAt]),
    ['Entries close', b.deadline],
    ['Resolved', b.resolvedAt],
  ]
    .filter(([, at]) => at && !seen.has(at) && seen.add(at))
    .sort((x, y) => Date.parse(x[1]) - Date.parse(y[1]))
    .map(([label, at]) => `<dt>${esc(label)}</dt><dd>${date(at)}</dd>`)
    .join('')}</dl>`;
}

export async function render(target, slug, signal) {
  const asPage = target.id === 'app';
  let latest;
  await watch(api.bounty(slug), (b) => {
    if (signal.aborted) return;
    latest = b;
    document.title = `${b.title}, Tally`;
    const fees = Number(b.entryFeesUsd);
    const body = `<span class="label">${esc(b.category)} bounty from ${esc(b.sponsor?.name ?? 'make.fun')}</span>
      <h2>${esc(b.title)}</h2>
      <p>${esc(b.summary)}</p>
      <dl class="facts">
        <div><dt class="label">Live pot</dt><dd class="big">${money(b.potUsd ?? b.rewardAmount)}</dd></div>
        <div><dt class="label">Entry fee</dt><dd>${Number(b.entryFeeUsd) ? money(b.entryFeeUsd) : 'Free'}</dd></div>
        <div><dt class="label">Time left</dt><dd>${countdown(b.deadline)}</dd></div>
        <div><dt class="label">Status</dt><dd class="small">${stage(b)}</dd></div>
      </dl>
      <div class="actions">
        <a class="btn" href="#/bounty/${encodeURIComponent(b.slug)}/leaderboard">Leaderboard</a>
        <span class="label">${b.submissionCount.toLocaleString()} entries${fees ? `, ${money(fees)} of the pot from entry fees` : ''}</span>
      </div>
      <h3>Rewards</h3>${rewardsTable(b.rewardsNow)}
      <h3>Dates, UTC</h3>${timeline(b)}
      <details${asPage ? ' open' : ''}><summary>Description</summary><div class="prose">${markdown(b.description)}</div></details>
      ${b.rules ? `<details><summary>Full rules</summary><div class="prose">${markdown(b.rules)}</div></details>` : ''}`;
    target.innerHTML = asPage ? `<div class="wrap page"><a class="link" href="#/">All live bounties</a>${body}</div>` : body;
  });
  tickClocks();
  return latest;
}
