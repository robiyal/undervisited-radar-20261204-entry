// Undervisited Radar — V1 forecaster.
//
// Reads one Roblox snapshot per file ({"snapshot_date", "games": [...]}) and
// writes the games under 25,000 visits most likely to pass 100,000 visits
// within the next 30 days, likeliest first, at most 10.
//
// Method (fitted on the kit's 12 practice snapshots, leave-one-out checked):
//  - Week gate: the median per-game daily drift of established games
//    (visits >= 25,000) separates weeks where nothing broke out (drift
//    about -0.022/day) from breakout weeks (about -0.011/day and up). Below
//    -0.017/day we answer with an empty list: a pick in a no-breakout week
//    scores 0, an empty list scores 1.
//  - Per game, project the next 25 days from a robust recent level and a
//    robust growth rate: level = min(median of last 3 days, 2x median of
//    last 7 nonzero days) — the min kills one-day spikes and their decay
//    tail; rate = log ratio of the medians of the second and first halves
//    of the 14 daily counts, capped at 0.12/day. Projected total = visits
//    + level * ((1+r)^25 - 1)/r, scaled by staying-power priors from
//    favorites share and session length.
//  - Games older than 60 days since release never broke out in any practice
//    snapshot (0 of 868), so they are excluded.
//  - Picks are the games whose projected total reaches 100,000, best first.
//    The count is adaptive: few in quiet weeks, up to 10 in viral weeks.
//
// Deterministic: no randomness, no clock, no network. Pure Node, no deps.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

// --- small robust statistics (plain functions, no allocation games) ---
function median(values) {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function nonzero(values) {
  return values.filter((v) => v > 0);
}

// Robust log growth rate per day: log(median of second half / median of
// first half) over the distance between the halves' midpoints. Returns null
// when either half has fewer than two nonzero days.
function growthRate(daily) {
  const n = daily.length;
  const k = Math.floor(n / 2);
  if (k < 1) return null;
  const first = nonzero(daily.slice(0, k));
  const second = nonzero(daily.slice(n - k));
  if (first.length < 2 || second.length < 2) return null;
  const medFirst = median(first);
  const medSecond = median(second);
  if (medFirst <= 0 || medSecond <= 0) return null;
  return Math.log(medSecond / medFirst) / (n - k);
}

// Sum of `days` future daily visits growing at rate r from a base level.
function project(base, r, days) {
  if (r <= 0) return base * days;
  return base * ((Math.pow(1 + r, days) - 1) / r);
}

const GATE_DRIFT = -0.017; // per-day median drift of established games
const MAX_RATE = 0.12; // cap on the fitted daily growth rate
const HORIZON_DAYS = 25; // growth is projected 25 days, not 30: it fades
const MAX_AGE_DAYS = 60; // no game older than this broke out in practice
const BREAKOUT_TARGET = 100000;
const MAX_PICKS = 10;

// Rank one snapshot; returns the picked ids, likeliest first.
function rankSnapshot(snapshot) {
  const games = Array.isArray(snapshot.games) ? snapshot.games : [];

  // Week gate from established games (visits >= 25,000).
  const drifts = [];
  for (const g of games) {
    if (typeof g.visits !== 'number' || g.visits < 25000) continue;
    if (!Array.isArray(g.daily_visits)) continue;
    const r = growthRate(g.daily_visits);
    if (r !== null) drifts.push(r);
  }
  if (drifts.length > 0 && median(drifts) < GATE_DRIFT) return [];

  const scored = [];
  for (const g of games) {
    if (typeof g.visits !== 'number' || g.visits >= 25000) continue;
    const dsr = typeof g.days_since_release === 'number' ? g.days_since_release : 0;
    if (dsr > MAX_AGE_DAYS) continue;
    if (!Array.isArray(g.daily_visits) || g.daily_visits.length === 0) continue;
    const daily = g.daily_visits;
    const last3med = median(daily.slice(-3));
    const medLast7 = median(nonzero(daily.slice(-7)));
    // Spike-proof level: a one-day spike inflates the last-3 median, but
    // the last-7 median stays near the game's true level.
    const base = Math.min(last3med, 2 * medLast7);
    const rRaw = growthRate(daily);
    const r = rRaw === null ? 0 : Math.min(MAX_RATE, rRaw);
    const favShare = g.visits > 0 && typeof g.favorites === 'number'
      ? g.favorites / g.visits : 0;
    const sess = typeof g.avg_session_min === 'number' ? g.avg_session_min : 0;
    let pred = g.visits + project(base, r, HORIZON_DAYS);
    pred *= (0.8 + 4 * favShare) * (0.8 + 0.016 * sess);
    scored.push({ id: String(g.id), pred });
  }
  // Highest projected total first; id ascending breaks ties deterministically.
  scored.sort((a, b) => (b.pred - a.pred) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const picks = [];
  for (const s of scored) {
    if (s.pred < BREAKOUT_TARGET) break;
    picks.push(s.id);
    if (picks.length >= MAX_PICKS) break;
  }
  return picks;
}

// --- file IO: /input/<id>.in -> /output/<id>.out (never stdin/stdout) ---
function processFile(inPath, outPath) {
  const snapshot = JSON.parse(readFileSync(inPath, 'utf8'));
  const ranked = rankSnapshot(snapshot);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ranked }) + '\n', 'utf8');
}

function main() {
  const argv = process.argv.slice(2);
  // Single-file mode for local grading: node main.ts <input> <output>
  if (argv.length >= 2) {
    processFile(argv[0], argv[1]);
    return;
  }
  const inputDir = process.env.INPUT_DIR || '/input';
  const outputDir = process.env.OUTPUT_DIR || '/output';
  mkdirSync(outputDir, { recursive: true });
  const files = readdirSync(inputDir)
    .filter((f) => f.endsWith('.in'))
    .sort();
  for (const f of files) {
    const id = basename(f, '.in');
    processFile(join(inputDir, f), join(outputDir, id + '.out'));
  }
}

main();
