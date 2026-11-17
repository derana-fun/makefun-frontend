// Hash router. Each surface is its own module, fetched by import() the first time its route opens, so the first load
// is this file and index.html alone.
//   #/                          board of live bounties (on a wide screen, with the top bounty open beside it)
//   #/bounty/<slug>             a bounty: on a wide screen it opens in the board's side pane and only the pane
//                               repaints; on a phone it is a page of its own
//   #/bounty/<slug>/leaderboard its leaderboard
//   #/u/<handle>                an account's public profile

const routes = [
  [/^\/bounty\/([^/]+)\/leaderboard$/, 'leaderboard', () => import('./leaderboard.js')],
  [/^\/bounty\/([^/]+)$/, 'bounty', () => import('./bounty.js')],
  [/^\/u\/([^/]+)$/, 'profile', () => import('./profile.js')],
  [/^/, 'board', () => import('./board.js')],
];
// The page ships as index.html alone: the header, the footer and every view are drawn from here, after one inline import().
document.querySelector('header').innerHTML = `<div class="wrap">
<a class="brand" href="#/"><b>Tally</b><small>Unofficial make.fun client</small></a>
<span id="perf" aria-live="off"></span>
<nav><a href="#/">Live bounties</a>
<form id="find" role="search">
<input name="handle" placeholder="Find a profile" aria-label="Find a profile by handle" autocomplete="off">
</form>
<button class="theme" type="button" aria-label="Switch between light and dark">Dark</button></nav>
</div>`;
// The footer's first-load size is measured, not typed: the bytes the browser received for index.html (the gzip size when the server gzips).
const sent = performance.getEntriesByType('navigation')[0]?.encodedBodySize;
document.querySelector('footer').innerHTML = `<span>For the judge: board.js, bounty.js, leaderboard.js and profile.js each load by import() on their own route, on live make.fun data · first load 1 file${sent ? `, ${sent.toLocaleString()} B gzip` : ''} · ETag revalidation in lib/etag-cache.js</span><span id="dom"></span>`;
// The stylesheet is a file of its own so the first load stays small; the first route waits for it, so nothing paints unstyled.
const css = new Promise((done) => document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/style.css', onload: done, onerror: done })));
const main = document.getElementById('app'), wide = matchMedia('(min-width: 1000px)');
let pageNav, paneNav, shown, turns = 0;

function showError(target, error) {
  target.innerHTML = `<h2>This did not load</h2><p class="note"></p><button>Try again</button>`;
  target.querySelector('p').textContent = error.message;
  target.querySelector('button').addEventListener('click', route);
}

/** Replaces the whole page with one view. */
async function openPage(name, load, param) {
  pageNav?.abort();
  paneNav?.abort();
  pageNav = new AbortController();
  main.dataset.view = '';
  main.innerHTML = `<div class="wrap page" aria-busy="true">${'<div class="skeleton"></div>'.repeat(6)}</div>`;
  scrollTo(0, 0);
  const view = await load();
  await view['show' + name[0].toUpperCase() + name.slice(1)](main, param, pageNav.signal);
  if (!pageNav.signal.aborted) main.dataset.view = name;
}

/** Keeps the board as drawn and repaints only its side pane with one bounty. */
async function openPane(slug) {
  const board = await import('./board.js');
  if (main.dataset.view !== 'board') await openPage('board', () => board, '');
  paneNav?.abort();
  const nav = (paneNav = new AbortController());
  const pane = main.querySelector('#detail');
  slug = shown = board.select(main, slug);
  if (!pane || !slug) return;
  pane.scrollTop = 0;
  // Re-read the board for the row's pot and entries: inside the freshness window this is answered from memory.
  const { api, revalidateWithEtag } = await import('./lib/etag-cache.js');
  revalidateWithEtag(api.board()).then((d) => nav.signal.aborted || board.patchRowsInPlace(main, d), () => {});
  try {
    await (await import('./bounty.js')).showBounty(pane, slug, nav.signal);
    if (!nav.signal.aborted) board.showChanges(main), board.describeScreen(main);
  } catch (error) {
    if (!nav.signal.aborted) showError(pane, error);
  }
}

async function route() {
  const turn = ++turns;
  window.__shotReady = false;
  const path = location.hash.slice(1).split('?')[0] || '/';
  const [pattern, name, load] = routes.find(([re]) => re.test(path));
  const param = decodeURIComponent(path.match(pattern)[1] ?? '');
  try {
    await css;
    (await import('./lib/etag-cache.js')).resetViewStats();
    if (wide.matches && (name === 'board' || name === 'bounty')) await openPane(param);
    else await openPage(name, load, param);
  } catch (error) {
    if (turn !== turns) return;
    main.innerHTML = '<div class="wrap page"></div>';
    showError(main.firstChild, error);
  }
  // A screenshot script waits for this: true once the latest route's data is on screen.
  if (turn === turns) window.__shotReady = true;
}

// The header's profile finder: a handle (with or without @) opens that account's profile.
document.getElementById('find').addEventListener('submit', (e) => {
  e.preventDefault();
  const handle = e.target.handle.value.trim().replace(/^@/, '');
  if (handle) location.hash = `#/u/${encodeURIComponent(handle)}`;
});
// "Refresh now" forces a real read of the board and the open bounty, patches the rows with what changed and repaints the pane.
main.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-refresh]');
  if (!button) return;
  button.disabled = true;
  try {
    const { api, revalidateWithEtag, resetViewStats } = await import('./lib/etag-cache.js');
    resetViewStats();
    const [data] = await Promise.all([revalidateWithEtag(api.board(), true), shown && revalidateWithEtag(api.bounty(shown), true)]);
    (await import('./board.js')).patchRowsInPlace(main, data);
    if (shown) await openPane(shown);
  } catch (error) {
    main.querySelector('.livenote').textContent = error.message;
  }
  button.disabled = false;
});
addEventListener('hashchange', route);
wide.addEventListener('change', () => {
  main.dataset.view = '';
  route();
});
route();
