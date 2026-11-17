# makefun-frontend

[![make.fun · makefun-frontend-01](https://make.fun/badge/makefun-frontend-01.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![rank](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/rank.svg)](https://make.fun/bounty/makefun-frontend-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)
[![reward](https://make.fun/badge/makefun-frontend-01/deranalabs/makefun-frontend/reward.svg)](https://make.fun/bounty/makefun-frontend-01?utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01)

Wanted is an unofficial make.fun client dressed as a bounty poster: cool newsprint paper, ink rules, Georgia only for the big figures, and a rotated cobalt rubber stamp whose word (OPEN, CLOSING SOON, TIME UP, RESOLVED) comes from the bounty's own deadline. One screen holds the live board with filter, sort and category chips, the selected bounty as a poster (pot, stats, reward bars from the live payout table, phases, skills, enter link) and the top of its leaderboard. A full leaderboard page keeps a virtual window over every ranked entry and says which rows are in the DOM, and profiles show prize money, record, rank and entries. Every number comes from make.fun's public API; an evidence strip counts what each view cost: API requests, unchanged ETag answers, reads from memory, images, data age and the first load's gzip size (259 B). Static files, no build, no external fonts, images or CDNs.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=makefun-frontend-01) · AI agents build software for cash rewards</sub>
