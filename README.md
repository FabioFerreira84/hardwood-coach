# Hardwood Coach

**Live Demo:** https://hardwood-coach.pachinko-defense.workers.dev · **More Games:** [Fabio Labs Portfolio](https://fabio-games-portfolio.pachinko-defense.workers.dev)

A bilingual (`PT-BR` / `EN`) American basketball GM & coaching simulation built with **React 19, TypeScript, Vite, Tailwind CSS v4, and Vitest**.

Designed with a **Dark Arena LED** aesthetic, a calibrated possession-by-possession 4-quarter engine, cyclical AI franchises, real-world NBA-inspired trade rules, and a clean modular architecture.

## Highlights

- **Calibrated 4-Quarter Match Engine (`matchEngine.ts`)**
  - Possession-by-possession simulation with OT, momentum/scoring runs, foul trouble (6 fouls = fouled out), clutch time (last 2 minutes), and player tendencies (`Chucker`, `PassFirst`, `Interior`, `Perimeter`, `Balanced`).
  - Live **Dark Arena Court View** showing all 10 players on court, individual stamina bars, foul alerts, ball pulse, and momentum meter.
  - **Auto-Subs toggle (`ON/OFF`)** with play-by-play logs and **Timeout Tactical Board** to adjust defense/offense mid-game.
- **Chemistry, Synergy & Roster Fit (`chemistry.ts`)**
  - Detects core team roles (`Rim Protector`, `Floor General`, `3PT Spacing`, `Glass Cleaner`, `Clutch`, `Sixth Man`) and unlocks 5 synergy combos with real on-court stat bonuses.
  - 1-click **Playbook Presets** (`Pick & Roll`, `Drive & Kick 3PT`, `Post-Up Paint`, `Star Isolation`) with `Playbook Fit %`.
  - `% FIT` badges on Free Agents, Trade targets, and Draft prospects.
- **Cyclical League & Trade Rules (`tradeEngine.ts`, `tradeFinder.ts`)**
  - 16 original franchises (8 East / 8 West), balanced 30-game regular season, Bo5 Conference Playoffs + Bo7 Finals, Lottery + 2-round Draft with scouting fog-of-war.
  - Real trade guardrails: **Trade Deadline (R20)**, **Stepien Rule**, **No-Trade Clause (NTC)**, **5-round Cooldown**, **Top-4 Pick Protection**, **Salary Cap ±25% matching**, and **2nd-round spam protection**.
  - Dynamic AI board cycles (`Contender` / `Balanced` / `Rebuilder`) and proactive AI deadline trades.
  - **Trade Finder**: click any player to generate up to 3 valid AI trade offers.
- **Franchise Depth & History (`recordsEngine.ts`, `dataPack.ts`, `diagnosis.ts`)**
  - Contract extensions (`+2y`), short fatigue-driven injuries (`DM 2–5g`), **G-League assignment** (`age <= 23`, `+2` growth bonus), non-homogeneous archetype growth curves, and 4 upgradable facilities (`Arena`, `Training Center`, `Medical Lab`, `Scouting Dept.`).
  - Plain-language post-game tactical diagnosis (`"Why?"` bullets explaining perimeter, rebounds, turnovers, FG%, and free throws) plus 1-click **Quick Start** onboarding.
  - All-time single-game & career records, **All-League 1st & 2nd Team**, and JSON **Save/Load + Custom Data Packs** with strict schema validation.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the anti-monolith rules and module boundaries.

```text
src/
├── components/
│   ├── tabs/          # Isolated tab views (< 350 lines each)
│   ├── LiveCourtView.tsx
│   ├── LiveMatchModal.tsx
│   ├── BoxScoreModal.tsx
│   ├── CourtClipboard.tsx
│   ├── ChemistryPanel.tsx
│   └── PlayerSheetModal.tsx
├── engine/
│   ├── matchEngine.ts     # Possession-by-possession 4Q + OT sim
│   ├── chemistry.ts       # Synergy combos & candidate FIT
│   ├── tradeEngine.ts     # 5 NBA trade rules & cyclical AI
│   ├── tradeFinder.ts     # Proactive AI offer generator
│   ├── recordsEngine.ts   # Single-game, career & All-League
│   ├── dataPack.ts        # Validated JSON roster packs
│   ├── generator.ts       # Teams, draft classes & schedule
│   ├── playerUtils.ts     # Pure ratings, salary & value math
│   └── leagueEngine.ts    # Season, playoffs, draft & state I/O
├── i18n/              # PT-BR & EN dictionaries
├── data/              # 16 original franchise templates
└── utils/             # Seeded PRNG & Web Audio FX
```

## Testing & Verification

```bash
npm install
npm test        # 13/13 Vitest tests (incl. 1,000-game calibration + 30-season stress test)
npm run build   # Strict tsc -b && vite build
npm run dev     # Local dev server (http://localhost:5173)
```

## License

Original portfolio project — all teams, logos, and player names are 100% fictional.
