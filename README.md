# tidebound-cards-s181

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/ngadukun/tidebound-cards-s181/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/ngadukun/tidebound-cards-s181/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Tidebound** — a simultaneous-play card duel. Both captains commit a card in
secret while the tide sets the energy budget (2→3→4→5→4→3…). Three suits form
a counter triangle — **Surge breaks Reef, Reef outlasts Mist, Mist swallows
Surge** — and the winning suit's effects are amplified ×1.5 while the loser's
are damped. Stake resolve on a gambit, ride undertow combos by repeating a
suit, or complete all three suits for a Trinity Tide. Venom, shields, shatter,
mirror reflects and drain round out 18 original cards and 6 draftable relics.

## What's inside

- **Quick Duel** vs AI at three difficulties: Easy plays loose and never
  gambits; Normal expects your undertow repeat; Hard reads your recency-weighted
  suit history, anticipates counters, prices every gambit, and plays survival
  lines when hurt.
- **Campaign**: eight captains from Pell the Net-Mender to The Drowning Ledger,
  each with suit bias, HP/shield modifiers and a harder brain; progress persists
  in the browser.
- **Relic draft** before every duel (pick 1 of 3), a tide forecast, a foe-tendency
  readout, full card **Codex**, **Rules**, and a **Balance** page.
- Keyboard play (1–7 select, G gambit, Enter commit, M mute, Esc menu),
  optional WebAudio sound, deep links (`#play?diff=hard&seed=42`, `#campaign`,
  `#codex?suit=mist`, `#stats`), reduced-motion support, responsive layout.
- `results.json`: a seeded AI-vs-AI balance report (8,600 matches) produced by
  the **identical engine** embedded in the page — mirror matches land near
  50/50 and each difficulty step wins clearly more than the one below it.

## Run it

```sh
node main.ts            # writes ./output/index.html + ./output/results.json
# or: MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
# or: node main.ts /tmp/out
```

Node 22+, zero dependencies, no network. Open the generated `index.html` in any
browser — it is fully self-contained (no external requests). Output is
deterministic: rerunning produces byte-identical files.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
