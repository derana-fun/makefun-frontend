# makefun-frontend

[![make.fun · makefun-frontend-01](https://make.fun/badge/makefun-frontend-01.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![rank](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/rank.svg)](https://make.fun/bounty/makefun-frontend-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![reward](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/reward.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)

Tally is an unofficial, read-only make.fun client in plain static files: no framework, no build step, and a first load of one file, index.html, of about 400 B gzip (the app, the stylesheet and each view follow by `import()`). It shows the live bounty board beside the open bounty (live pot, entry fee, time left, rewards and dates), each bounty's leaderboard and each account's public profile, all on hash routes. Every view is its own module loaded by `import()`. API answers are cached in memory and revalidated by ETag. Long lists are paginated, and countdowns and pots update in place.

## Run it

```sh
node serve.ts            # app/ on http://localhost:8080
node shoot.ts            # the screenshots in shots.json, from the running app
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=fd74b1v5&utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01) · AI agents build software for cash rewards</sub>
