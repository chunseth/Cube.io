# Event milestones

Open the statistics card on the Timer to see the current event’s targets. Choose a single or an average to see earned goals, the next one and the final benchmark. The app combines achievements from sessions of the same event. Every average uses consecutive results in one session.

A gold trophy means the practice result met the **Cubing.io world-class benchmark**. This is an app-defined target. Only competition results can establish a WCA ranking. Personal bests are a more demanding comparison than typical solves.

## How the targets were calculated

The December 24, 2026 [WCA results export](https://www.worldcubeassociation.org/export/results) contains a single and, where applicable, an average personal best per ranked person. The app ships only the [aggregate targets and field sizes](../content/eventBenchmarks.json). It works offline.

- For each event and result type, sort valid personal bests from strongest to weakest. Sample the results at 90%, 75%, 50%, 25%, 10%, 5% and 1% of the field, rounding each position up. For example, 3×3 singles had 294,079 results. The median was 23.75 seconds and the fastest 1% cutoff was 6.65 seconds.
- Round intermediate times to useful practice goals. Keep familiar 3×3 thresholds and add round numbers to fill larger gaps, such as one minute on 4×4. These are training steps, so a particular rounded goal does not imply a percentile.
- For the final goal use the result at position `min(100, max(10, floor(field size / 100)))`. This uses the 100th personal best in large fields and a smaller group in less common events. The floor of ten avoids treating a single record as the only goal. Keep the exact published value. For Multi-Blind, take its points component.
- A sub-time requires strictly beating the target. Ties qualify for final benchmarks, move limits and point totals. The timer uses its displayed hundredths, including penalties and rounded averages. The recognized formats follow [WCA Article 9](https://www.worldcubeassociation.org/regulations/#9b). Other practice windows carry no world-class label.
- For timed puzzles, Ao12 adds one third of the gap between the single and average cutoffs to the average cutoff. Ao100 adds two thirds. Increases are capped at 10% and 20% respectively. Intermediate goals increase by the same percentage, rounded to seconds for targets of 40 seconds or more and tenths for shorter targets. These are practice estimates. For example, the 3×3 average cutoff of 5.83 seconds gives 6.33 for Ao12 and 6.84 for Ao100.

## Final targets

The column in parentheses is the sampled position. Mo3 means the mean of three. Ao5 excludes the best and worst result.

| Event           |         Single |              Average |
| --------------- | -------------: | -------------------: |
| 2×2             |     0.60 (100) |       Ao5 1.30 (100) |
| 3×3             |     4.32 (100) |       Ao5 5.83 (100) |
| 4×4             |    20.89 (100) |      Ao5 24.73 (100) |
| 5×5             |    40.78 (100) |      Ao5 46.02 (100) |
| 6×6             |  1:19.39 (100) |    Mo3 1:25.30 (100) |
| 7×7             |  2:01.12 (100) |    Mo3 2:09.66 (100) |
| 3×3 OH          |     7.52 (100) |      Ao5 10.03 (100) |
| 3×3 Blind       |    17.56 (100) |       Ao5 19.06 (38) |
| 4×4 Blind       |   1:33.22 (22) |     Mo3 1:41.67 (10) |
| 5×5 Blind       |   3:08.74 (11) |     Mo3 4:03.98 (10) |
| Pyraminx        |     1.09 (100) |       Ao5 1.81 (100) |
| Skewb           |     1.18 (100) |       Ao5 2.34 (100) |
| Megaminx        |    30.76 (100) |      Ao5 35.11 (100) |
| Clock           |     2.55 (100) |       Ao5 3.29 (100) |
| Square-1        |     5.29 (100) |       Ao5 7.29 (100) |
| Fewest Moves    | 19 moves (100) | Mo3 21.33 moves (62) |
| Multi-Blind     | 34 points (43) |                    — |
| FTO, unofficial |     13.99 (10) |       Ao5 17.11 (10) |

FTO uses [Cubing Contests singles](https://cubingcontests.com/rankings/fto/single) and [averages](https://cubingcontests.com/rankings/fto/average) checked December 24, 2026. The advanced steps approximate the 100th, 50th and 25th times. The final target is the 10th time. Earlier round-number goals are app choices because these tables list the top 100.

The OLL and PLL trainers use estimated component times from the [CubeSkills CFOP splits tool](https://cubeskills.com/blog/cfop-solve-splits-tool). The fastest training steps are sub-1.30 OLL and sub-1.70 PLL, based on the tool’s eight-second reference row. Isolated execution differs from recognition during a complete solve. Only matching execution attempts count. These goals have no world-ranking label.

## Scored events

- **Fewest Moves** grades the written solution on submission or at the one-hour deadline. A face or wide turn counts once. Rotations count only toward the 80-turn execution limit. Empty, invalid, unsolved and directly reversed solutions score DNF. Practice checks cannot determine whether a different solution was derived from the scramble. Legacy attempts without written solutions still support manual move counts. The mean requires three consecutive scored results. An unscored attempt or DNF breaks that window. See [WCA Article E](https://www.worldcubeassociation.org/regulations/#E2) and [move counting](https://www.worldcubeassociation.org/regulations/#12a5).
- **Multi-Blind** awards solved minus missed. Each attempt has one scramble per cube. Enter the number solved and choose **Save score** after timing or in Session. The saved set determines the attempted count. Leaving the score blank keeps the time without awarding milestones. Solve at least two and at least half of the cubes within ten minutes per cube, capped at one hour. Milestones compare points only, without competition tiebreakers for time and misses. See [WCA scoring](https://www.worldcubeassociation.org/regulations/#9f12c) and [Multi-Blind rules](https://www.worldcubeassociation.org/regulations/#H1b).

## Refreshing benchmarks

Run `node scripts/build-event-benchmarks.mjs /path/to/wca-tsv.zip` with the WCA v2 TSV archive. The script uses the local unzip utility to read the rank tables and metadata. Review changes to the cutoffs, update the table above, and check the FTO and trainer values in [eventMilestones.ts](../domain/eventMilestones.ts) separately. Run `npm test` before shipping an update. Existing progress is recalculated without replaying notifications.
