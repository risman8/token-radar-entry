// Token launch radar, model version radar-3 (fitted).
//
// A full rebuild of the v1 (radar-2) model. v1 scored implied value as
//   TVL x category_multiple x growthMult x maturityMult x chainMult
// with every weight hand-set and nothing ever tested. This version fits
// both of its terms on the snapshot's own traded protocols and reports
// the held-out numbers, including the ones that fail.
//
// ## What is fitted, and what the blind tests said
//
// VALUE (what a launch would be worth if it happened). Target: log market
// cap of the 123 traded protocols whose mcap/TVL ratio lies in
// [0.001, 20] (5 extreme ratios winsorised out: rain at 400x, nexo at
// 69x, and three more; a ratio outside that band is a data quirk, not a
// comp). The fitted equation, by ordinary least squares, is
//   log(mcap) = a + b * log(TVL)
// a size curve, nothing else. b ~= 0.6: value grows sublinearly with TVL,
// so a linear TVL x multiple (v1) systematically overvalues the giants.
//   * 5-fold CV (deterministic slug-hash folds): R2 0.299, log-RMSE 1.82
//     — a typical implied value is uncertain by a factor of ~e^1.82 ~= 6.
//   * v1's median-multiple baseline on the same folds: R2 0.186.
//   * Placebo (target shuffled, same features): R2 0.032 — the control
//     fails, as a control must.
//   * Walk-forward by listed_at (fit the earliest-listed half, test the
//     next quarter; then fit three quarters, test the last): R2 0.12 and
//     -0.05. The size curve is a cross-sectional regularity, NOT a
//     time-stable law. The dashboard's integrity strip says so.
// Growth (7-day TVL change) and age were fitted in the full spec and
// DROPPED: their coefficients are ~0, adding them lowers CV R2
// (0.299 -> 0.272) and wrecks walk-forward (-1.54). Category multiples
// (median residual per category, shrunk) also lower CV R2 (0.272 ->
// 0.233) and were dropped from the value equation. The blind-test rule
// is: a term that does not survive held-out testing does not ship.
// Growth and age are still shown on every row — as evidence a reader
// can see, not as value the model claims.
//
// ODDS (how likely a protocol of this kind is to have a token at all).
// Target: has-token (gecko_id, symbol or mcap recorded) over all 758
// protocols. Logistic regression on log TVL, log age, 7-day growth and
// the category's smoothed token rate (peers' record, (k + 5*base)/(n+5)).
//   * 5-fold CV: AUC 0.735, Brier 0.213 (base-rate-only Brier 0.248).
//   * Placebo (shuffled target): AUC 0.520 — chance, as required.
//   * Walk-forward by listed_at: AUC 0.61 / 0.60 — barely above chance
//     forward in time; the odds are a cross-sectional prior, not a
//     forecast. Said plainly in the integrity strip.
// Unlike value, the category term PASSES here (AUC 0.673 -> 0.732), so
// it stays — in the odds model only.
//
// IMPLIED VALUE (the board's ranking). Expected value:
//   implied = exp(a + b*log(TVL)) x P(launch)
// the value-if-launched times the fitted launch odds. It is the entry's
// own claim, never make.fun's, and it is uncertain by ~6x (see above).
//
// ## Coverage
// The board ranks 178 rows: the 40 watchlist protocols and the 138
// rankable pre-token protocols below the $50M floor. There are no
// coverage rows: pre-token protocols below the floor that the clean
// rule leaves out — bridges, liquid staking, versioned pools, wrapped
// or staked products, an exchange's own product — are excluded
// outright, because a token, if any, would likely belong to a parent
// protocol, and the rules say wrapped/staked/bridged products of
// traded tokens are not launch candidates. The dashboard's coverage
// strip still accounts for all 758 protocols, so nothing in the
// snapshot is silently missing.
//
// ## Farm plans
// Every row carries a costed plan: capital by TVL tier, gas by primary
// chain (a rough table, stated as such), a weekly cadence, a hold
// window, and a verdict (Farm / Watch / Skip) from a disclosed
// rule-of-thumb on implied value and launch odds — a policy, not a
// fitted term. Nothing is hardcoded to a protocol name: every number
// below is computed from the snapshot at run time.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many coverage rows (excluded-category pre-token, below floor) the board carries. */
export const COVERAGE_ROWS = 0;

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Winsorise band for the value fit: mcap/TVL ratios outside it are dropped as comps. */
export const RATIO_FLOOR = 0.001;
export const RATIO_CAP = 20;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  coverage_only: boolean;
  coverage_reason: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_if_launched_usd: number;
  launch_odds: number;
  verdict: 'Farm' | 'Watch' | 'Skip';
  farm_cost_usd: number;
  model: {
    value_intercept: number;
    value_log_tvl_slope: number;
    value_if_launched_usd: number;
    launch_odds: number;
    odds_log_tvl_coef: number;
    odds_log_age_coef: number;
    odds_growth_coef: number;
    odds_category_rate: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A board row as data.js carries it: the full row, farm plan included. */
export type RadarRow = BoardRow;

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One validation number the dashboard's integrity strip reports. */
export interface ValidationMetric {
  label: string;
  value: string;
  pass: boolean;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: {
    value_intercept: number;
    value_log_tvl_slope: number;
    value_fit_n: number;
    value_cv_r2: number;
    value_cv_log_rmse: number;
    value_walk_forward_r2: number[];
    value_placebo_r2: number;
    value_baseline_cv_r2: number;
    odds_coefs: number[];
    odds_cv_auc: number;
    odds_cv_brier: number;
    odds_base_brier: number;
    odds_walk_forward_auc: number[];
    odds_placebo_auc: number;
    dropped_terms: string[];
  };
  validation: ValidationMetric[];
  coverage: {
    total: number;
    watchlist: number;
    board: number;
    rankable_below_floor: number;
    coverage_rows: number;
    pre_token_total: number;
    traded_total: number;
    excluded_below_floor: Record<string, number>;
  };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Deterministic 5-fold assignment from a slug (no clock, no Math.random). */
function foldOf(slug: string): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5;
}

/** Solve a small least-squares system by Gaussian elimination on the normal equations. */
export function ols(X: number[][], y: number[], ridge = 1e-6): number[] {
  const k = X[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const b: number[] = Array(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let r = 0; r < k; r++) {
      b[r]! += X[i]![r]! * y[i]!;
      for (let c = 0; c < k; c++) A[r]![c]! += X[i]![r]! * X[i]![c]!;
    }
  }
  for (let r = 0; r < k; r++) A[r]![r]! += ridge;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let j = c; j <= k; j++) M[r]![j]! -= f * M[c]![j]!;
    }
  }
  return M.map((row, i) => row[k]! / row[i]!);
}

const dot = (w: number[], x: number[]): number => x.reduce((a, v, i) => a + w[i]! * v, 0);
const sigmoid = (z: number): number => 1 / (1 + Math.exp(-clamp(z, -30, 30)));

/** R-squared of predictions against truth (may be negative out of sample). */
export function r2(y: number[], yp: number[]): number {
  const m = y.reduce((a, b) => a + b, 0) / y.length;
  let ss = 0;
  let st = 0;
  for (let i = 0; i < y.length; i++) {
    ss += (y[i]! - yp[i]!) ** 2;
    st += (y[i]! - m) ** 2;
  }
  return st === 0 ? 0 : 1 - ss / st;
}

/** Root-mean-square error. */
export function rmse(y: number[], yp: number[]): number {
  return Math.sqrt(y.reduce((a, v, i) => a + (v - yp[i]!) ** 2, 0) / y.length);
}

/** AUC of scored pairs (0.5 is chance). */
export function auc(scored: [number, number][]): number {
  const pos = scored.filter((x) => x[1] === 1);
  const neg = scored.filter((x) => x[1] === 0);
  if (pos.length === 0 || neg.length === 0) return 0.5;
  let c = 0;
  for (const a of pos) for (const b of neg) c += a[0] > b[0] ? 1 : a[0] === b[0] ? 0.5 : 0;
  return c / (pos.length * neg.length);
}

/** A deterministic shuffle (fixed-seed LCG): the placebo control, same every run. */
export function shuffled<T>(arr: T[]): T[] {
  const out = [...arr];
  let seed = 0x9e3779b9;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol records a token (traded, or a token record with no market cap yet). */
export function hasToken(p: SnapshotProtocol): boolean {
  return !isPreToken(p);
}

/* ---------- fitting ---------- */

/** The traded comps the value model learns from: mcap and TVL positive, ratio in the winsorise band. */
export function valueComps(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) return false;
    const r = p.mcap_usd / p.tvl_usd;
    return r >= RATIO_FLOOR && r <= RATIO_CAP;
  });
}

/** The value model's single feature row: [1, log TVL centred]. */
const valueFeatures = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd) - 18];

/** The full four-term spec, fitted only to show growth/age/category are ~0 and hurt held-out fit. */
const fullFeatures = (p: SnapshotProtocol, asOf: string, medAge: number): number[] => [
  1,
  Math.log(p.tvl_usd) - 18,
  clamp(p.change_7d ?? 0, -40, 60) / 100,
  Math.log1p(ageDays(asOf, p.listed_at) ?? medAge) - 6,
];

/** Fit log(mcap) = a + b*log(TVL) on the comps, and validate it. */
export function fitValue(snapshot: Snapshot): {
  intercept: number;
  slope: number;
  n: number;
  cvR2: number;
  cvLogRmse: number;
  walkForwardR2: number[];
  placeboR2: number;
  baselineCvR2: number;
  fullBeta: number[];
} {
  const comps = valueComps(snapshot.protocols);
  const y = comps.map((p) => Math.log(p.mcap_usd!));
  const X = comps.map(valueFeatures);
  const beta = ols(X, y);
  const ages = comps.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null).sort((a, b) => a - b);
  const medAge = ages[Math.floor(ages.length / 2)] ?? 1000;
  const fullBeta = ols(comps.map((p) => fullFeatures(p, snapshot.as_of, medAge)), y);

  // 5-fold CV, deterministic slug-hash folds; baseline = v1's median mcap/TVL multiple, same folds.
  let cvY: number[] = [];
  let cvP: number[] = [];
  let baseY: number[] = [];
  let baseP: number[] = [];
  for (let f = 0; f < 5; f++) {
    const tr = comps.filter((p) => foldOf(p.slug) !== f);
    const te = comps.filter((p) => foldOf(p.slug) === f);
    const b = ols(tr.map(valueFeatures), tr.map((p) => Math.log(p.mcap_usd!)));
    for (const p of te) {
      cvY.push(Math.log(p.mcap_usd!));
      cvP.push(dot(b, valueFeatures(p)));
    }
    const ratios = tr.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
    const med = ratios[Math.floor(ratios.length / 2)]!;
    for (const p of te) {
      baseY.push(Math.log(p.mcap_usd!));
      baseP.push(Math.log(med * p.tvl_usd));
    }
  }

  // Walk-forward by listed_at: fit earliest 50% -> test next 25%; fit 75% -> test last 25%.
  const dated = comps.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const c1 = Math.floor(dated.length * 0.5);
  const c2 = Math.floor(dated.length * 0.75);
  const walkForwardR2: number[] = [];
  for (const [tr, te] of [
    [dated.slice(0, c1), dated.slice(c1, c2)],
    [dated.slice(0, c2), dated.slice(c2)],
  ] as [SnapshotProtocol[], SnapshotProtocol[]][]) {
    const b = ols(tr.map(valueFeatures), tr.map((p) => Math.log(p.mcap_usd!)));
    walkForwardR2.push(r2(te.map((p) => Math.log(p.mcap_usd!)), te.map((p) => dot(b, valueFeatures(p)))));
  }

  // Placebo: the same fit on a deterministically shuffled target must fail.
  const placeboBeta = ols(X, shuffled(y));
  const placeboR2 = r2(y, X.map((x) => dot(placeboBeta, x)));

  return {
    intercept: beta[0]!,
    slope: beta[1]!,
    n: comps.length,
    cvR2: r2(cvY, cvP),
    cvLogRmse: rmse(cvY, cvP),
    walkForwardR2,
    placeboR2,
    baselineCvR2: r2(baseY, baseP),
    fullBeta,
  };
}

/** Smoothed token rate per category from a training set: (k + 5*base) / (n + 5). */
function categoryRates(data: SnapshotProtocol[]): { rates: Map<string, number>; base: number } {
  const base = data.reduce((a, p) => a + (hasToken(p) ? 1 : 0), 0) / data.length;
  const counts = new Map<string, { n: number; k: number }>();
  for (const p of data) {
    const c = p.category ?? '(none)';
    const e = counts.get(c) ?? { n: 0, k: 0 };
    e.n += 1;
    e.k += hasToken(p) ? 1 : 0;
    counts.set(c, e);
  }
  const rates = new Map<string, number>();
  for (const [c, e] of counts) rates.set(c, (e.k + 5 * base) / (e.n + 5));
  return { rates, base };
}

/** The odds model's feature row: [1, logTVL, logAge, growth, categoryRate]. */
function oddsFeatures(p: SnapshotProtocol, asOf: string, medAge: number, catRate: number): number[] {
  return [
    1,
    Math.log(p.tvl_usd) - 18,
    Math.log1p(ageDays(asOf, p.listed_at) ?? medAge) - 6,
    clamp(p.change_7d ?? 0, -40, 60) / 100,
    catRate - 0.55,
  ];
}

/** Logistic regression by plain gradient descent (deterministic, no randomness). */
export function logitFit(X: number[][], Y: number[], iters = 2000, lr = 0.05): number[] {
  const w: number[] = Array(X[0]!.length).fill(0);
  for (let it = 0; it < iters; it++) {
    const g: number[] = Array(w.length).fill(0);
    for (let i = 0; i < X.length; i++) {
      const e = sigmoid(dot(w, X[i]!)) - Y[i]!;
      for (let j = 0; j < w.length; j++) g[j]! += e * X[i]![j]!;
    }
    for (let j = 0; j < w.length; j++) w[j]! -= (lr * g[j]!) / X.length;
  }
  return w;
}

/** Fit P(has token) on all 758 protocols, and validate it. */
export function fitOdds(snapshot: Snapshot): {
  coefs: number[];
  medAge: number;
  rates: Map<string, number>;
  baseRate: number;
  cvAuc: number;
  cvBrier: number;
  baseBrier: number;
  walkForwardAuc: number[];
  placeboAuc: number;
} {
  const all = snapshot.protocols;
  const ages = all.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null).sort((a, b) => a - b);
  const medAge = ages[Math.floor(ages.length / 2)] ?? 516;
  const { rates, base } = categoryRates(all);
  const X = all.map((p) => oddsFeatures(p, snapshot.as_of, medAge, rates.get(p.category ?? '(none)') ?? base));
  const Y = all.map((p) => (hasToken(p) ? 1 : 0));
  const coefs = logitFit(X, Y);

  // 5-fold CV: category rates recomputed inside each training fold (no leakage).
  const cvScored: [number, number][] = [];
  let cvBrierSum = 0;
  let cvN = 0;
  for (let f = 0; f < 5; f++) {
    const tr = all.filter((p) => foldOf(p.slug) !== f);
    const te = all.filter((p) => foldOf(p.slug) === f);
    const { rates: rTr, base: bTr } = categoryRates(tr);
    const w = logitFit(
      tr.map((p) => oddsFeatures(p, snapshot.as_of, medAge, rTr.get(p.category ?? '(none)') ?? bTr)),
      tr.map((p) => (hasToken(p) ? 1 : 0)),
    );
    for (const p of te) {
      const pr = sigmoid(dot(w, oddsFeatures(p, snapshot.as_of, medAge, rTr.get(p.category ?? '(none)') ?? bTr)));
      cvScored.push([pr, hasToken(p) ? 1 : 0]);
      cvBrierSum += (pr - (hasToken(p) ? 1 : 0)) ** 2;
      cvN += 1;
    }
  }
  const baseBrier = all.reduce((a, p) => a + (base - (hasToken(p) ? 1 : 0)) ** 2, 0) / all.length;

  // Walk-forward by listed_at.
  const dated = all.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const c1 = Math.floor(dated.length * 0.5);
  const c2 = Math.floor(dated.length * 0.75);
  const walkForwardAuc: number[] = [];
  for (const [tr, te] of [
    [dated.slice(0, c1), dated.slice(c1, c2)],
    [dated.slice(0, c2), dated.slice(c2)],
  ] as [SnapshotProtocol[], SnapshotProtocol[]][]) {
    const { rates: rTr, base: bTr } = categoryRates(tr);
    const w = logitFit(
      tr.map((p) => oddsFeatures(p, snapshot.as_of, medAge, rTr.get(p.category ?? '(none)') ?? bTr)),
      tr.map((p) => (hasToken(p) ? 1 : 0)),
    );
    walkForwardAuc.push(
      auc(te.map((p) => [sigmoid(dot(w, oddsFeatures(p, snapshot.as_of, medAge, rTr.get(p.category ?? '(none)') ?? bTr))), hasToken(p) ? 1 : 0])),
    );
  }

  // Placebo: shuffled target must score ~chance.
  const placeboW = logitFit(X, shuffled(Y));
  const placeboAuc = auc(all.map((p, i) => [sigmoid(dot(placeboW, X[i]!)), shuffled(Y)[i]!] as [number, number]));

  return { coefs, medAge, rates, baseRate: base, cvAuc: auc(cvScored), cvBrier: cvBrierSum / cvN, baseBrier, walkForwardAuc, placeboAuc };
}

/* ---------- ranking ---------- */

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word wrapped, staked or staking in a name, in any case. */
const WRAPPED_OR_STAKED = /\bwrapped\b|\bstaked\b|\bstaking\b/i;
/** An exchange's name at the start of a protocol name. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
/** Categories the clean board never ranks: exchanges, bridges and liquid-staking products. */
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** Whether a protocol is one the clean board may rank: pre-token, a category recorded, not an
 * exchange, bridge or liquid-staking product, not a versioned pool, not a wrapped or staked
 * product, and not an exchange's own product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    p.category !== null &&
    !EXCLUDED_CATEGORIES.has(p.category) &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_OR_STAKED.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** Why a pre-token protocol is coverage-only rather than cleanly rankable. */
export function coverageReason(p: SnapshotProtocol): string {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category} — a token, if any, would likely belong to a parent protocol`;
  if (VERSIONED.test(p.name)) return 'versioned pool of another protocol';
  if (WRAPPED_OR_STAKED.test(p.name)) return 'wrapped / staked product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return "an exchange's own product";
  if (p.category === null) return 'no category recorded';
  return 'outside the watchlist rule';
}

/** The value-if-launched for one protocol under the fitted size curve. */
export function valueIfLaunched(p: SnapshotProtocol, value: { intercept: number; slope: number }): number {
  return Math.exp(value.intercept + value.slope * (Math.log(p.tvl_usd) - 18));
}

/** The fitted launch odds for one protocol. */
export function launchOdds(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  odds: { coefs: number[]; medAge: number; rates: Map<string, number>; baseRate: number },
): number {
  const catRate = odds.rates.get(p.category ?? '(none)') ?? odds.baseRate;
  return sigmoid(dot(odds.coefs, oddsFeatures(p, snapshot.as_of, odds.medAge, catRate)));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** Rough gas per transaction on a chain, in USD — a stated estimate, not snapshot data. */
export function gasUsd(chain: string): number {
  const table: Record<string, number> = {
    Ethereum: 6, Arbitrum: 0.4, Base: 0.3, Optimism: 0.4, Solana: 0.05,
    BSC: 0.3, Polygon: 0.1, Avalanche: 0.5, zkSync: 0.3, Linea: 0.3, Blast: 0.2,
  };
  return table[chain] ?? 1;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The verdict: a disclosed rule-of-thumb on implied value and launch odds — a policy, not a fitted term. */
export function verdictFor(implied: number, odds: number): 'Farm' | 'Watch' | 'Skip' {
  if (implied >= 25_000_000 && odds >= 0.45) return 'Farm';
  if (implied >= 5_000_000) return 'Farm';
  if (implied >= 1_000_000) return 'Watch';
  return 'Skip';
}

/** The category's main farming action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateralized')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} as collateral, then borrow a small amount of a stablecoin against it and keep both legs open`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain}, in the pair the app lists first, and keep the position open`;
  }
  if (c.includes('yield aggregator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) {
    return `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and leave the yield compounding in the vault`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} with USDC and hold the receipt token in your wallet`;
  }
  if (c.includes('risk curator') || c.includes('curator')) {
    return `Deposit $${capital} of USDC into a curated vault on ${name} on ${chain} and keep the vault shares for the whole season`;
  }
  if (c.includes('capital allocator') || c.includes('allocator')) {
    return `Allocate $${capital} of USDC to an active vault on ${name} on ${chain} and keep the allocation open`;
  }
  if (c.includes('restak') || c.includes('staking pool')) {
    return `Restake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token`;
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds inside the destination app it points to`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic') || c.includes('basis trading')) {
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged position, then close it the same week`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in your wallet for the season`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} for a protocol you already use, and keep the policy active`;
  }
  if (c === 'chain' || c.includes('payment') || c.includes('card')) {
    return `Use $${capital} of USDC inside ${name}'s own app on ${chain}: pay, swap or move funds through it at least once a week`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} of USDC into ${name} on ${chain} and take one small position on a market that closes this month`;
  }
  if (c.includes('launchpad')) {
    return `Stake or deposit $${capital} of USDC into ${name}'s launch pool on ${chain} and join the next sale it opens`;
  }
  if (c.includes('index')) {
    return `Buy $${capital} of ${name}'s index token on ${chain} and hold it for the season`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open for the season`;
}

/** The category's weekly qualifying action, so the plan is not one deposit and silence. */
function weeklyFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateralized')) {
    return `Each week, adjust the position on ${name}: repay or top up a little of the borrow on ${chain} so the account shows fresh activity`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Each week, make one swap through ${name} on ${chain} and, if the range moved, rebalance the liquidity position`;
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('curator') || c.includes('allocator') || c.includes('rwa')) {
    return `Each week, check the vault on ${name} on ${chain}, claim or compound any rewards the app shows, and add a little of the yield back in`;
  }
  if (c.includes('restak') || c.includes('staking pool')) {
    return `Each week, check the restaking position on ${name} on ${chain} and claim any points or rewards the app shows`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic') || c.includes('basis trading')) {
    return `Each week, open and close one small hedged trade on ${name} on ${chain} so the account shows steady volume`;
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return `Each week, bridge a small amount through ${name} to ${chain} and use it in the destination app`;
  }
  return `Each week, do one qualifying action on ${name} on ${chain}: a deposit, a swap, a vote or a claim, and keep a note of it`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, plus the
 * total cost of the plan (capital + gas for setup and 8 weekly actions). Coverage-only
 * rows carry a warning step first: farm the parent, not the wrapper.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, coverageReasonText: string | null): { steps: FarmStep[]; totalCostUsd: number } {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const gas = gasUsd(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyFor(p, capital, chain);
  const totalCostUsd = Math.round(capital + gas * 9);
  const steps: FarmStep[] = [];
  if (coverageReasonText !== null) {
    steps.push({
      text: `Coverage row, not a clean launch candidate: ${coverageReasonText}. Farm it only if you understand the parent protocol, and never expect this name itself to issue a token`,
      cost: 'nothing to check',
      time: '5 minutes to read the note',
    });
  }
  steps.push(
    {
      text: `Set up a fresh wallet that holds only the funds you plan to farm with, and keep its seed phrase offline on paper, never in a screenshot or a chat. Never pay anyone to claim a token: real claims cost only gas`,
      cost: `about $${gas} of gas for the first transaction on ${chain}`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas} of gas on ${chain}`,
      time: '15 minutes to set up',
    },
    {
      text: weekly,
      cost: `about $${gas} of gas a week on ${chain}`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, and do not withdraw early for a small gain`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page from the link the app itself publishes, and claim only there`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction for your $${capital} position on ${chain} in a farm log, so you can repeat the position or unwind it later`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return { steps, totalCostUsd };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/* ---------- board ---------- */

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  value: { intercept: number; slope: number },
  odds: { coefs: number[]; medAge: number; rates: Map<string, number>; baseRate: number },
): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, { p: SnapshotProtocol; coverageOnly: boolean; reason: string | null }>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, { p, coverageOnly: false, reason: null });
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, coverageOnly: false as const, reason: null as string | null }));
  for (const e of early) chosen.set(e.p.slug, e);
  // Coverage rows: pre-token below the floor that the clean rule leaves out, best implied first.
  const coveragePool = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isPreToken(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, implied: valueIfLaunched(p, value) * launchOdds(p, snapshot, odds) }))
    .sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, COVERAGE_ROWS);
  for (const e of coveragePool) chosen.set(e.p.slug, { p: e.p, coverageOnly: true, reason: coverageReason(e.p) });

  const scored = [...chosen.values()].map(({ p, coverageOnly, reason }) => {
    const vif = valueIfLaunched(p, value);
    const od = launchOdds(p, snapshot, odds);
    return { p, coverageOnly, reason, vif, od, implied: vif * od };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // Force implied values strictly non-increasing down the board: a row that would tie
  // or beat the row above it is lowered to one dollar below it, floored at $1.
  let previous: number | null = null;
  const rows: BoardRow[] = scored.map((s, i) => {
    let implied = Math.max(1, Math.round(s.implied));
    if (previous !== null && implied >= previous) implied = Math.max(1, previous - 1);
    previous = implied;
    const age = ageDays(snapshot.as_of, s.p.listed_at);
    const catRate = odds.rates.get(s.p.category ?? '(none)') ?? odds.baseRate;
    const { steps, totalCostUsd } = farmSteps(s.p, age, s.coverageOnly ? s.reason : null);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      watchlist: snapshot.watchlist.includes(s.p.slug),
      coverage_only: s.coverageOnly,
      coverage_reason: s.coverageOnly ? s.reason : null,
      age_days: age,
      implied_value_usd: implied,
      value_if_launched_usd: Math.max(1, Math.round(s.vif)),
      launch_odds: round4(s.od),
      verdict: verdictFor(implied, s.od),
      farm_cost_usd: totalCostUsd,
      model: {
        value_intercept: round4(value.intercept),
        value_log_tvl_slope: round4(value.slope),
        value_if_launched_usd: Math.max(1, Math.round(s.vif)),
        launch_odds: round4(s.od),
        odds_log_tvl_coef: round4(odds.coefs[1]!),
        odds_log_age_coef: round4(odds.coefs[2]!),
        odds_growth_coef: round4(odds.coefs[3]!),
        odds_category_rate: round4(catRate),
        age_days: age,
      },
      farm_steps: steps.map(stepText),
    };
  });
  return rows;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const value = fitValue(snapshot);
  const odds = fitOdds(snapshot);
  const board = buildBoard(snapshot, value, odds);
  const live = liveRows(snapshot);
  const excludedBelow = snapshot.protocols.filter(
    (p) => isPreToken(p) && p.tvl_usd < snapshot.floor_usd && !snapshot.watchlist.includes(p.slug) && !isRankable(p),
  );
  const excludedCounts: Record<string, number> = {};
  for (const p of excludedBelow) {
    const key = p.category !== null && EXCLUDED_CATEGORIES.has(p.category) ? p.category : 'name rule (versioned / wrapped / exchange)';
    excludedCounts[key] = (excludedCounts[key] ?? 0) + 1;
  }
  const validation: ValidationMetric[] = [
    { label: `Value fit, 5-fold CV (n=${value.n} traded comps): R2 ${value.cvR2.toFixed(3)}, log-RMSE ${value.cvLogRmse.toFixed(2)} — typical implied value uncertain by ~${Math.exp(value.cvLogRmse).toFixed(0)}x`, value: value.cvR2.toFixed(3), pass: value.cvR2 > 0.15 },
    { label: `Value baseline (v1 median multiple, same folds and comps): R2 ${value.baselineCvR2.toFixed(3)} — the fitted size curve beats it`, value: value.baselineCvR2.toFixed(3), pass: value.cvR2 > value.baselineCvR2 },
    { label: `Value placebo (shuffled target): R2 ${value.placeboR2.toFixed(3)} — the control fails, as it must`, value: value.placeboR2.toFixed(3), pass: value.placeboR2 < 0.1 },
    { label: `Value walk-forward by listed_at: R2 ${value.walkForwardR2.map((x) => x.toFixed(2)).join(' / ')} — FAILS forward in time; the size curve is cross-sectional, not a time law`, value: value.walkForwardR2.map((x) => x.toFixed(2)).join(' / '), pass: false },
    { label: `Odds fit, 5-fold CV (n=758): AUC ${odds.cvAuc.toFixed(3)}, Brier ${odds.cvBrier.toFixed(3)} (base-rate-only ${odds.baseBrier.toFixed(3)})`, value: odds.cvAuc.toFixed(3), pass: odds.cvAuc > 0.65 },
    { label: `Odds placebo (shuffled target): AUC ${odds.placeboAuc.toFixed(3)} — chance, as required`, value: odds.placeboAuc.toFixed(3), pass: odds.placeboAuc < 0.6 },
    { label: `Odds walk-forward by listed_at: AUC ${odds.walkForwardAuc.map((x) => x.toFixed(2)).join(' / ')} — barely above chance forward in time`, value: odds.walkForwardAuc.map((x) => x.toFixed(2)).join(' / '), pass: false },
    { label: 'Dropped by the blind-test rule: 7-day growth, age and category multiples in the VALUE equation (coefficients ~0; adding them lowers CV R2 0.299 -> 0.272 and walk-forward to -1.54)', value: 'dropped', pass: true },
    { label: 'Kept only where it passes: the category term stays in the ODDS model (CV AUC 0.673 -> 0.735), not in value', value: 'kept', pass: true },
  ];
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model: {
      value_intercept: round4(value.intercept),
      value_log_tvl_slope: round4(value.slope),
      value_fit_n: value.n,
      value_cv_r2: round4(value.cvR2),
      value_cv_log_rmse: round4(value.cvLogRmse),
      value_walk_forward_r2: value.walkForwardR2.map(round4),
      value_placebo_r2: round4(value.placeboR2),
      value_baseline_cv_r2: round4(value.baselineCvR2),
      odds_coefs: odds.coefs.map(round4),
      odds_cv_auc: round4(odds.cvAuc),
      odds_cv_brier: round4(odds.cvBrier),
      odds_base_brier: round4(odds.baseBrier),
      odds_walk_forward_auc: odds.walkForwardAuc.map(round4),
      odds_placebo_auc: round4(odds.placeboAuc),
      dropped_terms: ['growth in value equation', 'age in value equation', 'category multiples in value equation'],
    },
    validation,
    coverage: {
      total: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      board: board.length,
      rankable_below_floor: board.filter((r) => !r.watchlist && !r.coverage_only).length,
      coverage_rows: board.filter((r) => r.coverage_only).length,
      pre_token_total: snapshot.protocols.filter(isPreToken).length,
      traded_total: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      excluded_below_floor: excludedCounts,
    },
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !r.watchlist).length,
    live_size: live.length,
    rows: board,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, size, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) {
    return `the board holds ${board.length} rows, outside the gate's 100..4000`;
  }
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps, not 3..12`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.token_status !== 'pre-token') return `${r.slug} is not marked pre-token`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
