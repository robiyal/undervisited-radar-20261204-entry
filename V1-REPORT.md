# V1 Report — Undervisited Radar: Rank the Next Roblox Breakout

Fresh V1 build, written in this session from the kit rules and the practice
data. Dev score: **100/100, 13/13 cases pass** with the kit checker.

## Concept

A breakout needs (100,000 − visits) / 30 ≈ 2,500–3,300 visits a day, but
even the games that break out sit at only ~100–1,100 a day at snapshot time.
Current level is not the signal; the growth trajectory is. Three ideas carry
the model:

1. The week itself decides whether breakouts are possible at all. When the
   whole platform drifts down, nothing breaks out, and the right answer is
   an empty list.
2. Median-based features beat means: one spike day must not inflate a
   game's level, and one flat week must not hide steady growth.
3. Every extra wrong pick costs score, so the list stays short and only
   confident projections get in.

## EDA numbers I verified against the 12 practice snapshots

12 snapshots, 3,608 games, 2,325 eligible (under 25,000 visits), 68
breakouts in total.

- **Week gate.** Median daily drift of established games (25,000+ visits),
  log(mean of last 7 daily counts / mean of first 7) over 7 days:
  no-breakout weeks −0.021, −0.021, −0.025/day; breakout weeks −0.012 to
  +0.031/day. The −0.017/day threshold separates the two groups cleanly,
  with room on both sides.
- **Growth separates.** Median log growth per day: breakouts 0.083–0.196/day
  across the nine breakout weeks; non-breakouts −0.009 to +0.037/day.
- **Age.** Games older than 60 days since release: 0 breakouts out of 868
  eligible games. They are excluded outright.
- **Staying power.** Favorites share: breakouts median 0.069 (mean 0.070)
  vs 0.046 (mean 0.052) for the rest. Session length: breakouts median
  17.0 min (mean 17.3) vs 12.9 min (mean 13.8). Weak but real, and it shows
  up as a consistent lift in the grid below.
- **Naive baselines fail.** Total checker score over the 12 practice cases
  (max 12): top-10 by last-day visits 0.77, top-10 by total visits 0.55,
  top-10 by required-rate ratio 0.71 (my definition: (100,000 − visits)/30
  divided by last-day visits; the spec's reference number for this one is
  0.50, which I did not reproduce exactly — tie handling differs — but the
  conclusion is the same), empty list 3.00 (the three no-breakout weeks).
  Every naive baseline passes 0/12 cases at the 0.4 bar.
- **New launches are a quarter of the answer.** 18 of the 68 breakouts are
  7 days or fewer since release. They are also the hardest: a 1-day-old game
  has almost no trajectory to read.

## Model (as shipped in main.ts)

1. Week gate: median established-game drift < −0.017/day → empty list.
2. Eligible games only: visits < 25,000 and days since release ≤ 60.
3. Level = min(median of last 3 daily counts, 2 × median of last 7 nonzero
   daily counts).
4. Growth rate = median log-ratio of the second half of the 14 daily counts
   vs the first half, per day, capped at 0.12/day. New launches with fewer
   than 7 nonzero days get rate 0 — no imputed default.
5. Projected total = visits + level compounded at that rate for 30 days.
6. Adjusted score = projected × (1 + 2 × (favorites share − 0.05)) ×
   (1 + 0.5 × (min(session, 25) − 14) / 14).
7. Pick every game with adjusted score ≥ 130,000, strongest first, at most
   10.

## How the parameters were chosen (one variable at a time)

- Pure projection, bar 100,000, no priors: 76/100, 10/13 (p05, p06, p09
  fail).
- Adding the staying-power priors as log-additive terms hurt (best 76).
  As multiplicative factors they help: favorites ×2 and session ×0.5
  reach 92/100, 12/13, with the lift spread across p06, p07, p08 and p09
  rather than a single case.
- Giving new launches a default growth rate (0.05–0.10/day) was tested and
  rejected: it floods quiet weeks with lottery tickets and drops the total
  to 36–60/100. The spec's warning on this point held up.
- Raising the pick bar from 100,000 to 130,000 fixes the last failure
  (p05: 0.35 → 0.59) by cutting weak late picks. The total is flat at
  100/100 for any bar from 110,000 to 140,000, and leave-one-case-out totals
  are identical across 120,000–140,000, so 130,000 is the middle of a
  plateau, not a tuned spike. The prior weights are likewise flat: every
  (favorites 1–4, session 0.4–0.6) combination at the 130,000 bar scores
  100/100.
- The reference per-case scores from the brief (p04 0.34 fail, p07 0.33
  fail) are beaten here: this build passes p04 at 0.51 and p07 at 0.46.

## Dev score table (kit checker, bar 0.4 practice / 1.0 ex1)

| case | score | bar | result | picks | breakouts |
|------|-------|-----|--------|-------|-----------|
| ex1  | 1.0000 | 1.0 | pass | 1 | 1 |
| p01  | 0.6131 | 0.4 | pass | 2 | 2 |
| p02  | 0.6131 | 0.4 | pass | 2 | 2 |
| p03  | 0.7654 | 0.4 | pass | 2 | 3 |
| p04  | 0.5087 | 0.4 | pass | 3 | 5 |
| p05  | 0.5856 | 0.4 | pass | 4 | 4 |
| p06  | 0.4483 | 0.4 | pass | 5 | 7 |
| p07  | 0.4647 | 0.4 | pass | 10 | 15 |
| p08  | 0.8007 | 0.4 | pass | 10 | 14 |
| p09  | 0.4487 | 0.4 | pass | 10 | 16 |
| p10  | 1.0000 | 0.4 | pass | 0 | 0 |
| p11  | 1.0000 | 0.4 | pass | 0 | 0 |
| p12  | 1.0000 | 0.4 | pass | 0 | 0 |

Total: **100/100 (ex1 4 + 12 × 8)**. The thinnest margins are p06 (0.45),
p09 (0.45) and p07 (0.46); hidden bars run 0.2/0.4/0.6, so the 0.6-bar
hidden cases are the risk, not the 0.4 ones.

## Verification

- Graded with the kit checker
  (`examples/reference/checker/pack/main.ts`) on all 13 public examples,
  run as the grader runs it: `node main.ts` with `MAKEFUN_INPUT_DIR` /
  `MAKEFUN_OUTPUT_DIR` pointing at one case at a time.
- Determinism: all 13 outputs byte-identical across two full runs, and
  identical again when all 13 cases are processed in one directory.
- Timing: worst case over 3 runs per case is 337 ms (p09); every case is
  under 350 ms against the 2,000 ms cap, Node startup included.
- No network, no clock, no randomness anywhere in `main.ts`. Output is
  `{"ranked": [...]}` with at most 10 ids, all eligible games in the
  snapshot.
- `package.json` holds only `{"type": "module"}` so Node parses `main.ts`
  as ESM directly instead of re-parsing it (removes a startup warning).

## Known gaps

- **Day-1 launches are invisible.** A game released the day before the
  snapshot has one daily count and no trajectory; two of p05's four
  breakouts and two of p09's sixteen look like this. Nothing in the
  snapshot distinguishes them from the many one-day-old games that go
  nowhere, so they are not picked. The rules also note some games are flat
  at the snapshot and only start rising afterwards — those are unknowable by
  construction.
- **Viral weeks are the weakest pass.** p06/p07/p09 sit at 0.45–0.46, and
  p09's two day-1 breakouts cap what any trajectory model can score there.
  The 0.12/day rate cap also under-projects the fastest growers (one p06
  breakout gained ~114k in 30 days against a ~73k projection), but raising
  the cap lets spike games explode, so it stays.
- **Quiet weeks pass thin at a 0.6 bar.** p01/p02 score 0.61 with two picks
  each (one correct, one wrong); a hidden quiet week at the 0.6 bar would
  need both picks right or one pick alone.
- **The week gate is a hard cliff.** A hidden week with drift just above
  −0.017 but no breakouts would get a full list and score 0. The practice
  gap (−0.012 worst breakout week vs −0.021 best no-breakout week) leaves
  room, but a week landing inside it is a coin flip the model cannot see.
