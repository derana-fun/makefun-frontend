// The board: every bounty still taking entries, one row each with its live pot (a bar against the largest pot), entry
// fee, time left and entries, beside a pane the router fills with the open bounty. One request paints it. The sort
// lives in the URL (?sort=pot) and reorders the rows already drawn; a refresh each minute patches pots and entry
// counts in place; selecting a row only moves the mark; the countdowns tick on their own (lib/ui.js tickClocks).
import { api, revalidate, watch } from './lib/cache.js';
import { countdown, esc, money, tickClocks } from './lib/ui.js';

const potOf = (b) => Number(b.potUsd ?? b.rewardAmount);
const SORTS = {
  ending: ['Ending soon', (a, b) => Date.parse(a.deadline) - Date.parse(b.deadline)],
  pot: ['Biggest pot', (a, b) => potOf(b) - potOf(a)],
  entries: ['Most entries', (a, b) => b.submissionCount - a.submissionCount],
};

function row(b, maxPot) {
  return `<a class="row" href="#/bounty/${encodeURIComponent(b.slug)}" data-slug="${esc(b.slug)}">
    <span class="what"><span class="t">${esc(b.title)}</span><span class="label">${esc(b.category)} bounty from ${esc(b.sponsor?.name ?? 'make.fun')}</span></span>
    <span class="pot"><b data-pot>${money(potOf(b))}</b><span class="bar" title="Share of the largest live pot"><i style="width:${((potOf(b) / maxPot) * 100).toFixed(1)}%"></i></span></span>
    <span><span class="label cell">Fee</span>${Number(b.entryFeeUsd) ? money(b.entryFeeUsd) : 'Free'}</span>
    <span><span class="label cell">Time left</span>${countdown(b.deadline)}</span>
    <span><span class="label cell">Entries</span><span data-entries>${b.submissionCount.toLocaleString()}</span></span>
  </a>`;
}

/** Writes new pots and entry counts into the rows on screen, leaving everything else as drawn. */
export function patch(main, data) {
  for (const b of data.items) {
    const el = main.querySelector(`.row[data-slug="${CSS.escape(b.slug)}"]`);
    if (!el) continue;
    el.querySelector('[data-pot]').textContent = money(potOf(b));
    el.querySelector('[data-entries]').textContent = b.submissionCount.toLocaleString();
  }
}

/** Marks the open bounty's row (the first one when none is named) and returns its slug. */
export function select(main, slug) {
  for (const el of main.querySelectorAll('.row[aria-current]')) el.removeAttribute('aria-current');
  const el = slug ? main.querySelector(`.row[data-slug="${CSS.escape(slug)}"]`) : main.querySelector('.rows .row');
  el?.setAttribute('aria-current', 'true');
  return slug || el?.dataset.slug;
}

export async function render(main, _param, signal) {
  document.title = 'Live bounties, Tally';
  let drawn = false;
  await watch(api.board(), (data) => {
    if (signal.aborted) return;
    if (drawn) return patch(main, data);
    drawn = true;
    const wanted = new URLSearchParams(location.hash.split('?')[1]).get('sort');
    let sort = wanted in SORTS ? wanted : 'ending';
    const live = data.items.filter((b) => Date.parse(b.deadline) > Date.now()).sort(SORTS[sort][1]);
    const maxPot = Math.max(...live.map(potOf), 1);
    main.innerHTML = `<section class="band"><div class="wrap">
        <h1>Live bounties</h1>
        <dl>
          <div><dt>Open now</dt><dd>${live.length}</dd></div>
          <div><dt>In prize pots</dt><dd>${money(live.reduce((n, b) => n + potOf(b), 0))}</dd></div>
          <div><dt>Entries so far</dt><dd>${live.reduce((n, b) => n + b.submissionCount, 0).toLocaleString()}</dd></div>
        </dl>
      </div></section>
      <div class="wrap split">
        <section>
          <div class="tabs" role="group" aria-label="Sort bounties">${Object.entries(SORTS)
            .map(([k, [label]]) => `<button data-sort="${k}" aria-pressed="${k === sort}">${label}</button>`)
            .join('')}<span class="label legend"><i></i>Bar: share of the largest live pot</span></div>
          <div class="row head label"><span>Bounty</span><span>Live pot</span><span>Fee</span><span>Time left</span><span>Entries</span></div>
          <div class="rows">${live.map((b) => row(b, maxPot)).join('') || '<p class="note">No bounty is taking entries right now. New ones open most days.</p>'}</div>
        </section>
        <aside class="pane" id="detail" aria-label="Open bounty"></aside>
      </div>`;

    const rows = main.querySelector('.rows');
    const bySlug = new Map(live.map((b) => [b.slug, b]));
    main.querySelector('.tabs').addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      sort = button.dataset.sort;
      history.replaceState(null, '', `${location.hash.split('?')[0] || '#/'}?sort=${sort}`);
      for (const b of e.currentTarget.querySelectorAll('button')) b.setAttribute('aria-pressed', b === button);
      rows.append(...[...rows.children].sort((x, y) => SORTS[sort][1](bySlug.get(x.dataset.slug), bySlug.get(y.dataset.slug))));
    });
  });
  tickClocks();
  const timer = setInterval(() => revalidate(api.board()).then((d) => signal.aborted || patch(main, d), () => {}), 60_000);
  signal.addEventListener('abort', () => clearInterval(timer));
}
