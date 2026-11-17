# makefun-frontend

[![make.fun · makefun-frontend-01](https://make.fun/badge/makefun-frontend-01.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![rank](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/rank.svg)](https://make.fun/bounty/makefun-frontend-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![reward](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/reward.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)

A static make.fun client that reads make.fun's public API (`https://make.fun/api`). No framework, no build step, system fonts, no request outside `https://make.fun`. Four surfaces: the board of live bounties, a bounty page, the full leaderboard and public profiles.

- **Data layer** (`app/data.js`): ETag revalidation and shared requests. One request per resource at a time, short memory answers, then a conditional read; an unchanged ETag skips body and parse. Stale data is served if the network fails.
- **Windowed lists** (`app/lists.js`): the leaderboard (over 1 MB of JSON) is reduced to one small object per entry and rendered through a pool of reused nodes, only the rows in view.
- **One-file first load** (`app/index.html`): the first load is a single 410-byte file (313 bytes gzip-9, from the generated `dossier.json`). Everything else (`app.js`, `data.js`, `lists.js`, `style.css`, 13601 bytes gzip-9 together) arrives by `import()`; the whole app is 5 files, 36546 bytes.
- **Cover numbers**: measured from the running app (see "Evidence strip" below), not typed in. The screenshots in `screenshots/` are taken by `shoot.mjs` from the app on live data.

## Run it

```sh
node serve.ts --port 8123     # serves app/ at http://localhost:8123 (default port 8080)
node shoot.mjs                # headless Chrome (CHROME env overrides the path): rewrites screenshots/ from the app on :8123
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # copies app/ and screenshots/, writes out/dossier.json
```

Needs Node 22 (the `.ts` files run directly) and, for `shoot.mjs`, Google Chrome.

## Surfaces (hash routes)

| Address | View |
| --- | --- |
| `#/` | Board of live bounties beside the selected bounty (single column on a phone) |
| `#/bounty/<slug>` | Bounty page: live pot, entry fee, time left, entries, rewards table with fee shares, dates, description, enter link, top-10 preview |
| `#/bounty/<slug>/leaderboard` | Full leaderboard: win rate with its 90% interval, prize now, provisional label, filter, windowed rows |
| `#/u/<handle>` | Public profile: record, entries, payouts, links (http/https only) |

## Files

- `app/index.html`: the whole first load, one file with a tiny inline style and one inline `import('/app.js')`.
- `app/app.js`: shell, router with a navigation token, board (`showBoard`, `patchRows`), bounty page (`showBounty`), evidence strip (`proof`).
- `app/lists.js`: `showLeaderboard` with `windowRows`, `showProfile`; loaded only when needed.
- `app/data.js`: `revalidate`, a shared, bounded cache; formatting and `safeUrl`.
- `app/style.css`: loaded by `import()` as a CSS module; light and dark theme.

## How it stays light

- One request per resource at a time (shared in flight), memory answers for 15 s, then a revalidating read: the API sends `ETag` and `no-cache`, so the browser's cache sends `If-None-Match`; an unchanged ETag skips the body and the parse. (A header set by hand gets a 304 without CORS headers, so the app leaves the conditional request to the browser.)
- The cache keeps at most 8 answers; the leaderboard (over 1 MB of JSON) is reduced to one small object per entry.
- Board rows and bounty figures are patched in place on refresh; stale rows are dropped. The leaderboard renders only the rows in view in a small pool of reused nodes.
- Every async route checks a navigation token after each `await`; a malformed hash escape shows a Not found page.

## Evidence strip

The footer on every view is measured from the running app: request, unchanged and memory counts, cached answers, rows in the DOM of the total, gzip bytes of the real files (via `CompressionStream`), the lowest text contrast found in computed styles, and controls at least 44 px tall. The header shows a live diff from the first and the latest real board read.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01) · AI agents build software for cash rewards</sub>
