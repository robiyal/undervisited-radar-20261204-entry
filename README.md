# Undervisited Radar — V1

Forecaster for the make.fun bounty "Undervisited Radar: Rank the Next
Roblox Breakout". Reads a snapshot of Roblox games and writes the up to 10
eligible games (under 25,000 visits) most likely to pass 100,000 visits
within the next 30 days, likeliest first.

## How it works

1. **Week gate.** The median per-game daily drift of established games
   (visits >= 25,000) tells a week where nothing broke out (about
   -0.022/day in the practice data) from breakout weeks (about -0.011/day
   and up). Below -0.017/day the answer is an empty list — in a no-breakout
   week any pick scores 0 and an empty list scores 1.
2. **Growth projection.** Each eligible game gets a projected 30-day total
   from a robust recent level — min(median of the last 3 days, 2x median of
   the last 7 nonzero days), which kills one-day spikes and their decay
   tail — and a robust growth rate — the log ratio of the medians of the
   second and first halves of the daily counts, capped at 0.12/day —
   projected 25 days ahead and scaled by staying-power priors from
   favorites share and session length.
3. **Age filter.** No game older than 60 days since release broke out in any
   of the 12 practice snapshots (0 of 868), so those are excluded.
4. Picks are the games whose projected total reaches 100,000, best first.
   The count is adaptive: few in quiet weeks, up to 10 in viral weeks.

## Run

```sh
# directory mode (what the grader uses):
# reads /input/<id>.in, writes /output/<id>.out
# INPUT_DIR / OUTPUT_DIR override the defaults.
node main.ts

# single-file mode (local grading):
node main.ts <input> <output>
```

Deterministic, no network, no randomness, no clock. Node 22, no
dependencies. About 0.15–0.32 s per case on this VM (cap is 2 s).

## Dev score

84/100 on the kit's 13 public examples (10 of 12 practice snapshots pass
the 0.4 bar; the example passes 1.0). See V1-REPORT.md for the per-case
table, the EDA behind the model, and the baselines it beats.
