# V1 Report — Undervisited Radar

Bounty: `u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4`
($500, 15 paid places, fee null, Force_Last, deadline 7 Des 2026 03:00 WIB,
R1 cutoff 5 Des 2026 07:25 WIB). Entry: source bundle via `makefun init`
(anchor `af92bffd40007c55b7e070916f694fbd207299e5`, drand round 34521778).

## Files

- `main.ts` — the whole entry (single file, Node 22, no dependencies).
- `LICENSE` — MIT (written by `makefun init`).
- `.makefun/freshness.json` — drand anchor (written by `makefun init`).
- `.makefun/owner.json` — wallet claim
  `BiGS7XVAGdq9x2NfTiKvqL4tzrj8oDHiZP5t78tbMSpn`.
- `README.md`, `V1-REPORT.md` — this report.

## Concept

Breakout needs (100,000 − visits)/30 ≈ 2,500–3,300 visits/day, but even
the breakouts in the practice data sit at only ~100–1,100/day at snapshot
time. So the current level cannot be the signal — the growth trajectory
is. The model projects each game 25 days ahead from a robust level and a
robust growth rate, and answers empty when the whole platform's drift says
the week produced no breakout at all.

## EDA (12 practice snapshots, 2,325 eligible games, 68 breakouts)

- Naive baselines (checker score, 0–1 per snapshot, 12 total): top-10
  last-day visits 0.77; top-10 total visits 0.55; top-10 required-rate
  ratio 0.50; empty list 3.00 (from the three no-breakout weeks alone).
  All of them pass 0/12 practice snapshots at the 0.4 bar.
- Growth rate separates breakouts from the rest: median log growth
  0.150/day for breakouts vs −0.003/day for non-breakouts. Pure
  exponential projection of the fitted rate fails (spikes explode it to
  tens of millions); median-based features fix it.
- Favorites share (0.07 vs 0.05) and session length (17.4 vs 13.8 min)
  are weak but real staying-power priors.
- Games older than 60 days since release: 0 breakouts out of 868.
- New launches (days_since_release ≤ 7) break out at ~5% regardless of
  level — mostly lottery tickets; giving them a default growth rate
  hurt, so they get none.
- Week gate: median per-game drift of established games. No-breakout
  weeks: −0.024, −0.022, −0.023/day. Breakout weeks: −0.011 to +0.033/day.
  The gate threshold (−0.017) is insensitive anywhere in −0.012…−0.020.
- Leave-one-out validation of the final parameter family: 7.47/12
  (in-sample 8.00/12) — mild overfit, acceptable for V1.

## Dev score (checker `examples/reference/checker/pack/main.ts`)

| case | score | bar | pass | picks | time |
|------|-------|-----|------|--------|------|
| ex1  | 1.0000 | 1.0 | yes | 1 (g114) | 170 ms |
| p01  | 0.6131 | 0.4 | yes | 2 | 150 ms |
| p02  | 0.6131 | 0.4 | yes | 2 | 150 ms |
| p03  | 0.7654 | 0.4 | yes | 2 | 171 ms |
| p04  | 0.3392 | 0.4 | no  | 2 | 319 ms |
| p05  | 0.5856 | 0.4 | yes | 3 | 304 ms |
| p06  | 0.4123 | 0.4 | yes | 3 | 203 ms |
| p07  | 0.3278 | 0.4 | no  | 8 | 306 ms |
| p08  | 0.8669 | 0.4 | yes | 9 | 263 ms |
| p09  | 0.4780 | 0.4 | yes | 8 | 312 ms |
| p10  | 1.0000 | 0.4 | yes | 0 (empty) | 188 ms |
| p11  | 1.0000 | 0.4 | yes | 0 (empty) | 142 ms |
| p12  | 1.0000 | 0.4 | yes | 0 (empty) | 173 ms |

Raw score sum: 9.00/13 (8.00/12 practice). **Dev points: 84/100**
(10 of 12 practice × 8 pts + ex1 4 pts).

Hidden-phase estimate (if hidden weeks behave like practice): all 9
practice breakout weeks score ≥ 0.2, 7/9 ≥ 0.4, 4/9 ≥ 0.6 — roughly
11 of 15 hidden breakout weeks passed plus both no-breakout weeks,
about 76/100. The two failing practice cases (p04, p07) miss the 0.4
bar narrowly and would still pass a 0.2 bar.

## Verification

- Determinism: all 13 outputs byte-identical across two runs.
- Directory mode (`INPUT_DIR`/`OUTPUT_DIR`): 13/13 outputs identical
  to single-file mode, 0.19 s for all 13 in one process.
- Runtime per case 142–319 ms, far inside the 2 s cap.
- No network, no randomness, no clock use; reads only the input file,
  writes only the `.out` file.
- Repo size ~7.5 KB (tie-break favors small).

## Known gaps (for V2)

- p04 (0.34) and p07 (0.33): both contain flat-at-snapshot breakouts
  the rules say nothing in the snapshot shows, plus several brand-new
  launches (days_since_release 1–4) whose latent growth is invisible.
  Ceiling on viral weeks is limited by those.
- The week gate rests on 12 practice weeks; the observed gap is wide
  (−0.022 vs −0.011) but a hidden week landing inside it would cost
  either a no-breakout week (5 pts) or a breakout week.
- Logistic regression on the same features was tried and dropped
  (LOO 3.52/12 — miscalibrated probabilities, worse than projection).
