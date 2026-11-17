# make.fun frontend

A static make.fun client that reads make.fun's public API. No framework, no build step, system fonts, no request outside `https://make.fun`.

## Run

```sh
node serve.ts --port 8123     # serves app/ at http://localhost:8123
node shoot.mjs                # headless Chrome: rewrites screenshots/ from the running app on live data
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # copies app/ and screenshots/, writes out/dossier.json
```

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
