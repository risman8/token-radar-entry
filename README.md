[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/risman8/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/risman8/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — model radar-3 (fitted)

Build the best token launch radar: a program that reads the sealed
DefiLlama snapshot, ranks pre-token protocols by implied value, and
hands in a dashboard a reader can use to farm them.

## Run

```sh
mkdir -p /tmp/radar-out
MAKEFUN_OUTPUT_DIR=/tmp/radar-out node main.ts --input <path to snapshot.json>
```

Node 22.18+ (24 works). Standard library only, no network, no clock:
two runs over the same snapshot write identical bytes.

## The model (fitted, not hand-set)

**Value — what a launch would be worth if it happened.**
`log(mcap) = a + b·log(TVL)`, fitted by OLS on the 123 traded
protocols whose mcap/TVL ratio lies in [0.001, 20] (5 extreme ratios
winsorised out). The slope is ~0.6: value grows sublinearly with TVL,
so a linear TVL × multiple (the v1 model) overvalues the giants.

**Odds — how likely a protocol of this kind is to have a token.**
Logistic regression on log TVL, log age, 7-day growth and the
category's smoothed token rate, fitted on all 758 protocols'
token record.

**Implied value = value-if-launched × launch odds** (expected value).

## Validation (computed at run time, shown on the dashboard)

| Check | Result |
| --- | --- |
| Value, 5-fold CV (slug-hash folds) | R² 0.299, log-RMSE 1.82 (~6× typical error) |
| Value baseline, v1 median multiple, same folds and comps | R² 0.186 |
| Value placebo (shuffled target) | R² 0.032 — control fails, as it must |
| Value walk-forward by listed_at | R² 0.12 / −0.05 — FAILS forward in time |
| Odds, 5-fold CV | AUC 0.735, Brier 0.213 (base-rate 0.248) |
| Odds placebo | AUC 0.520 — chance |
| Odds walk-forward | AUC 0.61 / 0.60 — barely above chance |

Terms that failed blind tests were dropped: 7-day growth, age and
category multiples in the **value** equation (coefficients ~0; adding
them lowers CV R² to 0.272 and walk-forward to −1.54). The category
term stays in the **odds** model only, where it passes (AUC 0.673 →
0.732). The honest summary: the size curve and the odds prior are
cross-sectional regularities, not time-stable laws, and every implied
value carries ~6× uncertainty. The dashboard's integrity strip says
all of this in plain words.

## Board

178 rows: the 40 watchlist protocols and 138 rankable pre-token
protocols below the $50M floor. No coverage rows: pre-token protocols
below the floor that fail the clean rule (bridges, liquid staking,
versioned pools, wrapped products) are excluded outright. The
dashboard's coverage strip accounts for all 758 protocols in the
snapshot.

## Files

- `main.ts` — entrypoint: read snapshot, fit, write board/data/dossier
- `lib/model.ts` — the fitted model, validation, board, farm plans
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
- `dashboard/` — static page, no network: board, detail, filter,
  integrity strip, methodology, live-traded view
- `screenshots/` — board, detail, filtered view
