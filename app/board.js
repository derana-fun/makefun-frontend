// The board: every bounty still taking entries, one row each with its live pot (a bar against the largest pot), entry
// fee, time left and entries, beside a pane the router fills with the open bounty. One request paints it. The sort
// lives in the URL (?sort=pot) and reorders the rows already drawn; a refresh each minute patches pots and entry
// counts in place; selecting a row only moves the mark; the countdowns tick on their own (lib/ui.js tickClocks).
import { api, revalidateWithEtag, updatedAt, watch } from './lib/etag-cache.js';
import { countdown, esc, money, proof, tickClocks } from './lib/ui.js';

let patches = 0, base;

const signed = (n, fmt = String) => (n < 0 ? '−' : '+') + fmt(Math.abs(n));

/** The footer's second line for the board screen: rows drawn, counted from the DOM, and how often rows were patched. */
export function describeScreen(main) {
  const top = main.querySelector('.top tr') ? main.querySelectorAll('.top tr').length : 0;
  const of = main.querySelector('.top [data-total]')?.dataset.total;
  proof(`On screen: ${main.querySelectorAll('.rows .row').length} bounty rows${top ? `, ${top} of ${Number(of).toLocaleString()} leaderboard rows` : ''} · pots and entries patched in place ${patches} ${patches === 1 ? 'time' : 'times'} since load`);
}

/** Measured change against the first read of this visit: per row, in the open bounty's pane and in the band. */
export function showChanges(main) {
  if (!base) return;
  const now = [...main.querySelectorAll('.row[data-slug]')].map((el) => [el, base.items.get(el.dataset.slug), el.dataset.slug]);
  let entries = 0, pots = 0;
  for (const [el, was, slug] of now) {
    if (!was) continue;
    const n = Number(el.querySelector('[data-entries]').textContent.replace(/,/g, '')) - was.n;
    const pot = Number(el.querySelector('[data-pot]').textContent.replace(/[$,]/g, '')) - was.pot;
    entries += n;
    pots += pot;
    el.querySelector('[data-delta]').textContent = n ? signed(n) : '';
    const pane = main.querySelector(`#detail [data-live="${CSS.escape(slug)}"]`);
    if (pane) pane.textContent = n || pot ? `Since ${base.at}: ${signed(n)} entries, pot ${signed(Math.round(pot * 100) / 100, money)} (two real reads, patched in place)` : `No change since ${base.at} (two real reads)`;
  }
  const note = main.querySelector('.livenote');
  if (note) note.textContent = entries || pots ? `Since ${base.at}: ${signed(entries)} entries, pots ${signed(Math.round(pots * 100) / 100, money)} across ${now.length} bounties` : `No change since ${base.at}, checked ${updatedAt(api.board())}`;
}

/** Writes new pots and entry counts into the rows on screen, leaving everything else as drawn. */
export function patchRowsInPlace(main, data) {
  for (const b of data.items) {
    const el = main.querySelector(`.row[data-slug="${CSS.escape(b.slug)}"]`);
    if (!el) continue;
    el.querySelector('[data-pot]').textContent = money(potOf(b));
    el.querySelector('[data-entries]').textContent = b.submissionCount.toLocaleString();
  }
  const stamp = main.querySelector('[data-updated]');
  if (stamp) stamp.textContent = updatedAt(api.board());
  patches++;
  showChanges(main);
  describeScreen(main);
}

const potOf = (b) => Number(b.potUsd ?? b.rewardAmount), isPaid = (b) => Number(b.entryFeeUsd) > 0;
const FEES = { all: ['Any fee', () => true], free: ['Free', (b) => !isPaid(b)], paid: ['Paid', isPaid] };
const SORTS = {
  ending: ['Ending soon', (a, b) => Date.parse(a.deadline) - Date.parse(b.deadline)],
  pot: ['Biggest pot', (a, b) => potOf(b) - potOf(a)],
  entries: ['Most entries', (a, b) => b.submissionCount - a.submissionCount],
};

function row(b, maxPot) {
  return `<a class="row" href="#/bounty/${encodeURIComponent(b.slug)}" data-slug="${esc(b.slug)}">
    <span class="pot"><b data-pot>${money(potOf(b))}</b><span class="bar" title="Share of the largest live pot"><i style="width:${((potOf(b) / maxPot) * 100).toFixed(1)}%"></i></span></span>
    <span class="what"><span class="t">${esc(b.title)}</span><span class="label"><span class="tag">${esc(b.category)}</span>${Object.keys(b.rewards ?? {}).length} paid places</span></span>
    <span><span class="label cell">Fee</span>${Number(b.entryFeeUsd) ? money(b.entryFeeUsd) : 'Free'}</span>
    <span><span class="label cell">Time left</span>${countdown(b.deadline)}</span>
    <span><span class="label cell">Entries</span><span><span data-entries>${b.submissionCount.toLocaleString()}</span><b class="delta" data-delta></b></span></span>
  </a>`;
}

/** Marks the open bounty's row (the first one when none is named) and returns its slug. */
export function select(main, slug) {
  for (const el of main.querySelectorAll('.row[aria-current]')) el.removeAttribute('aria-current');
  const el = slug ? main.querySelector(`.row[data-slug="${CSS.escape(slug)}"]`) : main.querySelector('.rows .row');
  el?.setAttribute('aria-current', 'true');
  return slug || el?.dataset.slug;
}

export async function showBoard(main, _param, signal) {
  document.title = 'Live bounties, Tally';
  let drawn = false;
  await watch(api.board(), (data) => {
    if (signal.aborted) return;
    if (drawn) return patchRowsInPlace(main, data);
    drawn = true;
    const wanted = new URLSearchParams(location.hash.split('?')[1]).get('sort');
    let sort = wanted in SORTS ? wanted : 'ending';
    const live = data.items.filter((b) => Date.parse(b.deadline) > Date.now()).sort(SORTS[sort][1]);
    const maxPot = Math.max(...live.map(potOf), 1);
    main.innerHTML = `<section class="band"><div class="wrap">
        <div><h1>Live bounties</h1><span class="livenote label"></span></div>
        <dl>
          <div><dt>Open now</dt><dd>${live.length}</dd></div>
          <div><dt>In prize pots</dt><dd>${money(live.reduce((n, b) => n + potOf(b), 0))}</dd></div>
          <div><dt>Entries so far</dt><dd>${live.reduce((n, b) => n + b.submissionCount, 0).toLocaleString()}</dd></div>
          <div><dt>Live, updated</dt><dd data-updated>${updatedAt(api.board())}</dd></div>
          <div><button class="refresh" data-refresh>Refresh now</button></div>
        </dl>
      </div></section>
      <div class="wrap split">
        <section>
          <div class="tools">
            <input type="search" placeholder="Search bounties" aria-label="Search bounties">
            <div class="tabs" role="group" aria-label="Entry fee">${Object.entries(FEES)
              .map(([k, [label]], i) => `<button data-fee="${k}" aria-pressed="${!i}">${label}</button>`)
              .join('')}</div>
          </div>
          <div class="tabs" role="group" aria-label="Sort bounties">${Object.entries(SORTS)
            .map(([k, [label]]) => `<button data-sort="${k}" aria-pressed="${k === sort}">${label}</button>`)
            .join('')}<span class="label legend"><i></i>Bar: share of the largest live pot</span></div>
          <div class="row head label"><span>Live pot</span><span>Bounty</span><span>Fee</span><span>Time left</span><span>Entries</span></div>
          <div class="rows">${live.map((b) => row(b, maxPot)).join('') || '<p class="note">No bounty is taking entries right now. New ones open most days.</p>'}</div>
        </section>
        <aside class="pane" id="detail" aria-label="Open bounty"></aside>
      </div>`;

    base = { at: updatedAt(api.board()), items: new Map(live.map((b) => [b.slug, { pot: potOf(b), n: b.submissionCount }])) };
    main.querySelector('.livenote').textContent = `Read ${base.at}; every refresh shows what changed since`;
    const rows = main.querySelector('.rows');
    const bySlug = new Map(live.map((b) => [b.slug, b]));
    // Search and the fee filter hide rows; sorting reorders them. Neither redraws a row.
    let fee = 'all';
    const search = main.querySelector('.tools input');
    const filter = () => {
      const q = search.value.trim().toLowerCase();
      for (const el of rows.children) {
        const b = bySlug.get(el.dataset.slug);
        if (b) el.hidden = !FEES[fee][1](b) || !`${b.title} ${b.category}`.toLowerCase().includes(q);
      }
    };
    search.addEventListener('input', filter);
    main.querySelector('.split').addEventListener('click', (e) => {
      const button = e.target.closest('button[data-fee], button[data-sort]');
      if (!button) return;
      for (const b of button.parentElement.querySelectorAll('button')) b.setAttribute('aria-pressed', b === button);
      if (button.dataset.fee) return (fee = button.dataset.fee), filter();
      sort = button.dataset.sort;
      history.replaceState(null, '', `${location.hash.split('?')[0] || '#/'}?sort=${sort}`);
      rows.append(...[...rows.children].sort((x, y) => SORTS[sort][1](bySlug.get(x.dataset.slug), bySlug.get(y.dataset.slug))));
    });
  });
  tickClocks();
  const timer = setInterval(() => revalidateWithEtag(api.board()).then((d) => signal.aborted || patchRowsInPlace(main, d), () => {}), 60_000);
  signal.addEventListener('abort', () => clearInterval(timer));
}
