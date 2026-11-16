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
  [/^\/u\/([^/]+)$/, 'account', () => import('./account.js')],
  [/^/, 'board', () => import('./board.js')],
];
const main = document.getElementById('app'), wide = matchMedia('(min-width: 1000px)');
let pageNav, paneNav, turns = 0;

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
  await view.render(main, param, pageNav.signal);
  if (!pageNav.signal.aborted) main.dataset.view = name;
}

/** Keeps the board as drawn and repaints only its side pane with one bounty. */
async function openPane(slug) {
  const board = await import('./board.js');
  if (main.dataset.view !== 'board') await openPage('board', () => board, '');
  paneNav?.abort();
  const nav = (paneNav = new AbortController());
  const pane = main.querySelector('#detail');
  slug = board.select(main, slug);
  if (!pane || !slug) return;
  pane.scrollTop = 0;
  try {
    const bounty = await (await import('./bounty.js')).render(pane, slug, nav.signal);
    // The bounty read is often a few seconds fresher than the board's: carry its pot and entries into the row.
    if (bounty && !nav.signal.aborted) board.patch(main, { items: [bounty] });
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
// The theme switch: follows the system until pressed, then remembers the choice in this browser.
const themeButton = document.getElementById('theme');
function setTheme(theme) {
  if (theme) document.documentElement.dataset.theme = theme;
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  themeButton.textContent = dark ? 'Light' : 'Dark';
}
try {
  setTheme(localStorage.getItem('theme'));
} catch {
  setTheme(null);
}
themeButton.addEventListener('click', () => {
  const next = themeButton.textContent.toLowerCase();
  setTheme(next);
  try {
    localStorage.setItem('theme', next);
  } catch {}
});
addEventListener('hashchange', route);
wide.addEventListener('change', () => {
  main.dataset.view = '';
  route();
});
route();
