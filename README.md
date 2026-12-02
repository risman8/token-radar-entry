[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/risman8/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/risman8/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Launch Radar

Entry for the make.fun bounty [Build the best token launch radar](https://make.fun/bounty/token-radar-01) — $1,325, deadline 14 December 2026.

A protocol's launch is the token it may issue one day. This radar reads a sealed
DefiLlama snapshot (758 protocols at or above $5M TVL, as of 2026-11-14), ranks the
protocols whose record carries no token by an implied value, and gives every ranked
protocol a concrete farm plan with costs and times. It never predicts whether or
when a token is issued: the implied value is this entry's own claim, computed from
the snapshot's own figures.

## What it hands in

- `main.ts` — the program (Node 22, standard library only, no installs, no network
  at runtime). Reads the snapshot, builds the board, writes `board.json` and
  `data.js`, copies `dashboard/` and `screenshots/` into the output, and writes
  `dossier.json` with the vendored make.fun library.
- `lib/model.ts` — the value model, the board builder, the farm plans, the snapshot
  parser and `dataScript`. The model is in `buildBoard`, `impliedValue`,
  `categoryMultiples` and `farmSteps`.
- `vendor/makefun-board.ts` — make.fun's dashboard-dossier library, copied
  byte-for-byte from the kit.
- `dashboard/` — the static page: a sortable, filterable board, a detail view for
  each protocol, and a separate "already trades" view for live tokens.
- `screenshots/` — three screenshots of the dashboard: the board, a detail view
  and a filtered view.

## The model (radar-2)

A protocol is **pre-token** when its record carries no token at all: `mcap_usd`,
`gecko_id` and `symbol` are all null. It is **rankable** when it is pre-token and
it is not an exchange, a bridge, a liquid-staking product or a versioned /
wrapped / staked pool of another protocol: category not in {CEX, Bridge,
Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC}, name with no
version marker (`\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$`), no whole word
wrapped / staked / staking, and not starting with Binance, Coinbase, Bybit,
Kraken, Bitget, OKX, Bitfinex or Gemini.

The implied value follows only from the snapshot's own figures:

```
category_multiple  median of mcap_usd / tvl_usd over the token-bearing protocols
                   (mcap not null, tvl > 0) in the SAME category, when that
                   category has at least 3 such protocols; otherwise the global
                   median over all token-bearing protocols. Clipped to [0.05, 1.5].
growthMult         1 + clamp(change_7d ?? 0, -40, 60) / 100 * 0.5
maturityMult       0.7 + min(max(age_days ?? 365, 0), 1095) / 1095 * 0.3
                   age_days is the days from listed_at to as_of; unknown age
                   counts as 365.
chainMult          1 + 0.03 * min(max(chains.length - 1, 0), 5)   (capped at 1.15)
implied_value_usd  max(1, round(tvl_usd * category_multiple
                            * growthMult * maturityMult * chainMult))
```

The category multiple is the market's own answer to "what is a protocol of this
kind worth, per dollar locked". It is computed from the snapshot at run time,
never hardcoded: every category's multiple and its sample size are recorded in
`data.js` under `model.category_multiples`, and every row carries the multiple
and sample size it was scored with. On this snapshot the global median is
0.1689 (n = 144 token-bearing protocols). Categories with at least 3
token-bearing protocols use their own median:

| Category | Multiple | n | Category | Multiple | n |
| --- | ---: | --- | --- | ---: | --- |
| Cross Chain Bridge | 1.220 | 4 | CDP | 0.169 | 3 |
| Privacy | 0.969 | 3 | Lending | 0.132 | 15 |
| Canonical Bridge | 0.746 | 8 | Yield | 0.121 | 13 |
| Basis Trading | 0.482 | 8 | Bridge | 0.088 | 8 |
| Dexs | 0.342 | 11 | CEX | 0.062 | 11 |
| RWA | 0.275 | 9 | Liquid Staking | 0.050* | 11 |
| Indexes | 0.148 | 3 | Onchain Capital Allocator | 0.050* | 3 |
| | | | Yield Aggregator | 0.050* | 5 |

\* Clipped to the 0.05 floor (raw medians: Liquid Staking 0.034, Onchain Capital
Allocator and Yield Aggregator below 0.05). Every other category falls back to
the global median 0.1689 with the global sample size n = 144.

### Worked example — rank 1, Steakhouse Financial (Risk Curators)

- TVL $2,753,981,495 · change_7d −2.1935% · listed 543 days before as_of ·
  11 chains (Base first) · Risk Curators has fewer than 3 token-bearing
  protocols, so it uses the global multiple 0.1689 (n = 144).
- growthMult = 1 + (−2.1935 / 100) × 0.5 = 0.9890
- maturityMult = 0.7 + (543 / 1095) × 0.3 = 0.8488
- chainMult = 1 + 0.03 × min(11 − 1, 5) = 1.15
- implied = round(2,753,981,495 × 0.1689 × 0.9890 × 0.8488 × 1.15)
  = round(449,042,678.31) = **$449,042,678**

## The board

178 rows: all 40 watchlist slugs (the floor, never the ceiling) plus every other
strictly rankable pre-token protocol below the $50M floor — 138 of them in this
snapshot — ranked by implied value. Rows sort by implied value descending, then
TVL descending, then slug ascending, and implied values are forced strictly
non-increasing down the board (a row that would tie or beat the row above it is
lowered to one dollar below it, floored at $1), so the board is a ranking, not a
pile of equal scores. Ranks are exactly 1–178.

One honest note: this snapshot holds only 138 strictly rankable protocols below
the floor — the rest of the pre-token protocols down there are exchanges,
bridges, liquid-staking products, versioned pools or wrapped/staked products —
so the board stops at 178 rows instead of 200. No bridge, versioned pool or
staking product is admitted just to reach a round number: the board must separate
protocols whose token already trades (and wrapped/staked/bridged products of one
that trades) from those still to come, and the fill would have broken that
separation. This is stated in `lib/model.ts` (`buildBoard`) as well as here.

The top 24 token-bearing non-CEX protocols by market cap are set aside in
`live` for the dashboard's separate "already trades" view: the board shows the
market's own value for them, never a model's.

## Farm plans

Every row carries 6 steps, each stating a cost and a time. The plan is derived
from the protocol's own record — category, primary chain, TVL tier and age —
never from a hand-written list of names. There are 16 category branches
(Lending/CDP, Dexs, Yield, RWA, Risk Curators, Onchain Capital Allocator,
Restaking, Bridge, Derivatives/Perpetuals, Stablecoin, Insurance,
Chain/Payments, Prediction Market, Launchpad, Indexes, and a default), so the
main action and the weekly action differ by what the protocol actually does.
Capital tiers come from TVL: ≥ $5B → $250, ≥ $1B → $150, ≥ $100M → $100, else
$50. Every plan carries a safety step (fresh wallet, seed phrase offline on
paper, never pay anyone to claim a token) and a hold-days step (60 days when the
protocol is under 180 days old, 45 under a year, else 30).

## How to run it

```sh
mkdir -p /tmp/radar-out
MAKEFUN_OUTPUT_DIR=/tmp/radar-out node main.ts \
  --input /path/to/snapshot.json
```

- `--input <snapshot.json|directory>` (default `/input`; a directory is read as
  `<dir>/snapshot.json`).
- `--output <dir>` (default `$MAKEFUN_OUTPUT_DIR`, else `/output`).

The run writes `<out>/board.json` (`{rows: [...]}`), `<out>/data.js`
(`window.RADAR=...;`), `<out>/dashboard/`, `<out>/screenshots/` (3 images
required) and `<out>/dossier.json`, then prints the counts. It exits non-zero
with a clear message when the snapshot is missing or malformed, when the board
fails its own validation (`boardIssue` in `lib/model.ts`), or when fewer than 3
screenshots are present.

The program is deterministic: no clock, no randomness, ties broken by slug, so
two runs over the same snapshot write identical bytes.

## License

MIT, 2026, Risman Nur Hakim — see `LICENSE`.
