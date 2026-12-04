// Undervisited Radar: rank the Roblox games likeliest to pass 100,000 visits
// within 30 days of the snapshot, among games under 25,000 total visits.
//
// I/O: reads every *.in snapshot in MAKEFUN_INPUT_DIR (default /input) and
// writes the matching *.out answer in MAKEFUN_OUTPUT_DIR (default /output).
// With two argv paths it runs on one input file instead (local testing).
// No network, no clock, no randomness: the same input always yields the
// same bytes.
//
// Model, in short:
//  - Week gate: the median daily drift of established games (25,000+ visits)
//    tells whether the platform week can produce breakouts at all. When it
//    drifts below -0.017/day, no game breaks out, so answer with an empty list.
//  - Age filter: no game older than 60 days since release ever broke out in
//    the practice weeks, so those are excluded.
//  - Robust level: the smaller of the median of the last 3 daily counts and
//    twice the median of the last 7 nonzero counts. Medians shrug off the
//    one-day spikes that kill mean-based forecasts.
//  - Growth: the median log-ratio of the second half of the 14 daily counts
//    against the first half, per day, capped at 0.12/day. New launches
//    (7 days or fewer since release) get no default growth rate: when too few
//    paired days exist their rate is 0, not an imputed platform average.
//  - Projection: the level compounded at that rate over the next 30 days,
//    added to current visits. The projection is then nudged by staying
//    power (favorites share, session length) and a game is picked only when
//    the adjusted projection clears 130,000, a 30% margin over the 100,000
//    breakout bar, because every extra wrong pick costs score.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const GATE_DRIFT = -0.017; // per day; below this, the week yields no breakouts
const MAX_AGE_DAYS = 60; // older games never broke out in practice
const ELIGIBLE_VISITS = 25000;
const MAX_RATE = 0.12; // per day cap on fitted growth
const HORIZON_DAYS = 30;
const MAX_PICKS = 10;
// A pick needs an adjusted projection of 130,000, not just 100,000: the
// projection is noisy and every extra wrong pick costs score, so a 30%
// margin keeps the list short and confident. The dev total is flat across
// 110k-140k, so 130k sits in the middle of that plateau, not on a spike.
const PICK_THRESHOLD = 130000;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let t = 0;
  for (const v of values) t += v;
  return t / values.length;
}

// Median daily log drift of established games: log(mean of last 7 daily
// counts / mean of first 7) spread over 7 days. Positive means the platform
// week is drifting up; the no-breakout weeks sit near -0.02/day.
function weekDrift(games: any[]): number {
  const drifts: number[] = [];
  for (const g of games) {
    if (!(g.visits >= ELIGIBLE_VISITS)) continue;
    const d: number[] = g.daily_visits || [];
    if (d.length < 14) continue;
    const first = mean(d.slice(0, 7));
    const last = mean(d.slice(7));
    if (first <= 0 || last <= 0) continue;
    drifts.push(Math.log(last / first) / 7);
  }
  return drifts.length ? median(drifts) : 0;
}

// Robust current level: median of the last 3 counts, but never more than
// twice the median of the last 7 nonzero counts, so one spike day cannot
// inflate the level.
function robustLevel(d: number[]): number {
  const last3 = median(d.slice(-3));
  const nz = d.slice(-7).filter((v) => v > 0);
  const med7 = nz.length ? median(nz) : 0;
  return Math.min(last3, 2 * med7);
}

// Median per-day log growth: pair each day of the second half with the same
// weekday of the first half, take the median log-ratio, spread over 7 days.
// Pairs with a zero on either side carry no information and are skipped;
// with fewer than 3 usable pairs the rate is 0 (no default growth).
function growthRate(d: number[]): number {
  if (d.length >= 14) {
    const ratios: number[] = [];
    for (let i = 0; i < 7; i++) {
      if (d[i] > 0 && d[i + 7] > 0) ratios.push(Math.log(d[i + 7] / d[i]));
    }
    if (ratios.length < 3) return 0;
    return Math.min(median(ratios) / 7, MAX_RATE);
  }
  // Short histories (the brief's example has 7 counts): compare the means
  // of the two halves over the gap between their centres.
  const h = Math.floor(d.length / 2);
  if (h < 2) return 0;
  const first = mean(d.slice(0, h));
  const last = mean(d.slice(d.length - h));
  if (first <= 0 || last <= 0) return 0;
  return Math.min(Math.log(last / first) / (d.length - h), MAX_RATE);
}

// Visits the game would add over the next 30 days if its level compounded
// at its fitted rate the whole way.
function projectedGain(level: number, rate: number): number {
  if (level <= 0) return 0;
  if (rate === 0) return HORIZON_DAYS * level;
  const g = 1 + rate;
  return level * ((Math.pow(g, HORIZON_DAYS) - 1) / rate);
}

function rank(snapshot: any): string[] {
  const games: any[] = snapshot.games || [];
  if (weekDrift(games) < GATE_DRIFT) return [];

  const scored: { id: string; adjusted: number }[] = [];
  for (const g of games) {
    if (!(g.visits < ELIGIBLE_VISITS)) continue;
    if (!(g.days_since_release <= MAX_AGE_DAYS)) continue;
    const d: number[] = g.daily_visits || [];
    if (d.length === 0) continue;
    const level = robustLevel(d);
    const rate = g.days_since_release <= 7 && d.filter((v) => v > 0).length < 7
      ? 0
      : growthRate(d);
    const projected = g.visits + projectedGain(level, rate);
    // Staying-power priors, weak but real: breakouts convert more visits
    // into favorites (about 0.07 share vs 0.05) and hold players longer
    // (about 17 min vs 14). Session is capped at 25 min so one extreme
    // value cannot dominate. The factors move a projection by at most
    // about +/-40%, so the trajectory stays the main signal.
    const favShare = g.visits > 0 ? g.favorites / g.visits : 0;
    const session = Math.min(g.avg_session_min || 0, 25);
    const adjusted =
      projected *
      (1 + 2 * (favShare - 0.05)) *
      (1 + 0.5 * (session - 14) / 14);
    if (adjusted >= PICK_THRESHOLD) scored.push({ id: String(g.id), adjusted });
  }
  scored.sort((a, b) => b.adjusted - a.adjusted);
  return scored.slice(0, MAX_PICKS).map((s) => s.id);
}

function runOne(inPath: string, outPath: string): void {
  const snapshot = JSON.parse(readFileSync(inPath, 'utf8'));
  const picks = rank(snapshot);
  writeFileSync(outPath, JSON.stringify({ ranked: picks }) + '\n');
}

function main(): void {
  const argvIn = process.argv[2];
  const argvOut = process.argv[3];
  if (argvIn && argvOut) {
    runOne(argvIn, argvOut);
    return;
  }
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  mkdirSync(outDir, { recursive: true });
  const files = existsSync(inDir) ? readdirSync(inDir).filter((f) => f.endsWith('.in')).sort() : [];
  for (const f of files) {
    runOne(join(inDir, f), join(outDir, f.replace(/\.in$/, '.out')));
  }
}

main();
