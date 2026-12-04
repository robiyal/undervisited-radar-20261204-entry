# Undervisited Radar: Rank the Next Roblox Breakout

A single-file Node 22 program (`main.ts`, no dependencies) that reads one
snapshot of Roblox game records and writes a ranked shortlist of at most 10
game ids under 25,000 total visits, likeliest to pass 100,000 visits within
30 days, likeliest first.

## How it runs

The grader runs `node main.ts` once per case with the snapshot mounted at
`$MAKEFUN_INPUT_DIR/<id>.in` (default `/input`) and expects the answer at
`$MAKEFUN_OUTPUT_DIR/<id>.out` (default `/output`). With two argv paths it
runs on one input file instead, which is handy for local checks:

```sh
node main.ts /path/to/case.in /path/to/case.out
```

The answer is `{"ranked": [...]}`. It is deterministic: same input, same
bytes, every time. No network, no clock, no randomness. Worst case measured
locally is 337 ms against the 2,000 ms cap.

## The model

Current level is not the signal. A game needs roughly 2,500-3,300 visits a
day to close the gap to 100,000 in 30 days, yet even the games that break
out sit at only ~100-1,100 a day when the snapshot is taken. What matters is
the growth trajectory, and whether the week itself can produce breakouts at
all.

1. **Week gate.** Take the established games (25,000+ visits) and compute
   each one's daily drift, log(mean of last 7 daily counts / mean of first
   7) over 7 days. If the median drift is below -0.017/day, the week yields
   nothing: answer with an empty list. On the 12 practice weeks the three
   no-breakout weeks sit at -0.021 to -0.025/day and every breakout week at
   -0.012/day or above, so the gate separates them with room on both sides.
2. **Age filter.** Games older than 60 days since release never broke out
   in practice (0 of 868 eligible games), so they are excluded.
3. **Robust level.** The smaller of the median of the last 3 daily counts
   and twice the median of the last 7 nonzero counts. Medians shrug off the
   one-day spikes that wreck mean-based forecasts.
4. **Growth rate.** The median log-ratio of the second half of the 14 daily
   counts against the first half, per day, capped at 0.12/day. New launches
   (7 days or fewer since release) get no imputed growth rate: with too few
   paired days their rate is 0. Giving them a default rate was tested and
   floods the list with lottery tickets that mostly fail.
5. **Projection and priors.** Compound the level at the fitted rate over 30
   days and add current visits. Nudge that projection by staying power:
   favorites share (breakouts sit near 0.07 vs 0.05 for the rest) and session
   length (about 17 minutes vs 14), session capped at 25 minutes. The
   factors move a projection by at most ~40%, so trajectory stays the main
   signal.
6. **Pick bar.** A game is picked only when its adjusted projection clears
   130,000, a 30% margin over the 100,000 breakout bar, because every extra
   wrong pick costs score. The dev total is flat for any bar from 110,000 to
   140,000, so 130,000 sits in the middle of that plateau. At most 10 picks,
   strongest first; the list is shorter when few games clear the bar.

## Dev results

Graded with the kit checker on all 13 public examples: **100/100, 13/13
pass** (ex1 1.0000; p01 0.6131; p02 0.6131; p03 0.7654; p04 0.5087; p05
0.5856; p06 0.4483; p07 0.4647; p08 0.8007; p09 0.4487; p10-p12 1.0000 on
empty lists). Full per-case table and the analysis behind the numbers are in
`V1-REPORT.md`.

## Files

- `main.ts` — the whole program
- `package.json` — `{"type": "module"}`, so Node parses `main.ts` as ESM
  directly instead of re-parsing it
- `LICENSE` — MIT, written by `makefun init`
- `.makefun/freshness.json` — drand anchor from `makefun init`
- `.makefun/owner.json` — payout wallet claim
- `V1-REPORT.md` — concept, measured numbers, dev scores, known gaps
