# Cubing.io last-layer catalog

The training catalog contains all 57 OLL and 21 PLL cases. Algorithms also includes the [ZBLL library](zbll.html). OLL is grouped by J Perm's shape names; PLL is grouped by its conventional permutation name. These records power the offline Algorithms and Train screens on existing and new installs.

Each case includes the algorithms from the CubeSkills [OLL](https://www.cubeskills.com/uploads/pdf/tutorials/oll-algorithms.pdf) and [PLL](https://www.cubeskills.com/uploads/pdf/tutorials/pll-algorithms.pdf) sheets by Feliks Zemdegs and Andy Klise. The suggested algorithm comes first, followed by the published alternatives and distinct Cubing.io solutions. The October 24, 2026 snapshot of [J Perm OLL](https://jperm.net/algs/oll) and [J Perm PLL](https://jperm.net/algs/pll) supplies trainer scrambles and case metadata only.

## Contents

- [cases.json](cases.json) contains 78 cases, 589 distinct solutions, 4,777 setup records and recognition answers.
- [sources/cubeskills.json](sources/cubeskills.json) lists 124 reference sequences in sheet order within each case. The offline search supplies the remaining 465 solutions.
- [sources/jperm.json](sources/jperm.json) retains J Perm’s original source positions and notation. [sources/manifest.json](sources/manifest.json) records retrieval dates, URLs and response digests.
- [verification.json](verification.json) records the number of states checked for each case and the alignment for every solution.
- `images/manifest.json`: a stable mapping from each case ID to its custom image ID and SVG filename.
- `images/index.html`: a browsable atlas of all 78 case diagrams, with setup and solution algorithms.
- `oll-recognition.json`: 57 OLL identification quizzes with four U-alignment variants per case and documented distractor selection.
- `oll-quizzes/index.html` and `oll-quizzes/audit.json`: an author review of all 228 answer sets, including similarity measurements and the reason for each wrong choice.
- `pll-recognition.json`: 21 PLL quizzes with four U-angle variants and four name choices per question.
- `pll-similarity.json`: all 1,680 per-angle comparisons against the other 20 PLLs. This larger analysis file is not bundled into the app.
- `pll-quizzes/index.html` and `pll-quizzes/audit.json`: the complete PLL lookalike review, per-case peer summaries, visible candidate cube comparisons, and distractor rationale.

## ZBLL

[Browse the atlas](zbll.html) or use Algorithms → ZBLL. The [catalog](zbll.json) contains 472 non-PLL cases. The PLL shortcut opens the remaining 21 cases in the existing library. Cubing.io assigns case numbers locally. For example, Pi1.02 belongs to the Pi family, first corner group, second edge pattern.

| Yellow corner pattern | Corner groups | Cases |
| --- | ---: | ---: |
| U, L, T, Pi, Sune (S), Anti-Sune (AS) | 6 each | 72 each |
| H | 4 | 40 |

Match the top pattern, compare the corners with the side edges hidden, then match the side edges. The diagrams in a group all share the same corners. Each group has 12 cases except H1 and H4, which have eight each due to rotational symmetry. Each ID encodes the smallest combination of corner twists, corner permutation and edge permutation across starting and finishing U turns.

Run `npm run catalog:zbll` to regenerate all three files. The [generator](../scripts/build-zbll.cjs) starts from solved and matches paths with identical edge orientation, centers and first two layers. The search uses up to 16 turns for three-face sequences and 12 for four-face or S-slice sequences. The ranking rewards shorter algorithms and repeatable triggers. It estimates execution ease without claiming a globally shortest solution or measured finger speed.

The [grip audit](sources/zbll-grips.json) records preferred alternatives from [Mold Brained ZBLL](https://docs.google.com/spreadsheets/d/1BiQZkCZvTDRlW6Y6jTBHXPPjZF9k55x8YJgXXs5nhCs/edit?gid=1431185511#gid=1431185511). The comparison checked 805 sequences from the H, L, P, T, S/A and U tabs against the app’s case signatures. U4.09 and AS5.05 had no matching reference sequence. The app keeps its own numbering and U adjustments.

In 76 cases the builder substitutes preferred grips for 82 right-handed solutions after matching the cube position after every turn. Where grips merge, it fills the open slot from the original ranking and checks that choice against the reference. The atlas links the resulting 79 preferred options to their cells. They appear first in sheet order, followed by the other solutions. Bookmarks follow the equivalent grip.

The 2,369 algorithms include four right-hand options per case, a left-hand option without R or r, and a paired S and S' option in nine cases. Each move token, including a rotation, counts as one turn in the display. T3.10 includes a final z' to restore its starting grip. Blue starting and finishing U turns are shown separately and included in playback.

The [replay audit](zbll-verification.json) records the exact alignment for each solution. Cubejs and KPuzzle check the algorithms independently. Across the 26 possible nonzero twist patterns, 24 corner permutations and 12 parity-compatible edge permutations, every one of the 7,488 positions belongs to exactly one case. KPuzzle checks all 37,584 solution and position pairs. Tests also compare every animation's starting stickers to its diagram and its ending stickers to a solved cube.

## Generating OLL and PLL solutions

[The search](../scripts/generate-solutions.cjs) starts from a solved cube. It generates short move sequences, groups paths that place the same first-two-layer pieces and centers identically, then joins one path to the inverse of another. This leaves only the last layer changed. The search also considers inverses and left-handed mirrors. It reads no source algorithms.

The generator groups results by orientation for OLL and permutation for PLL, allowing U alignments. It favors short sequences and repeatable three-turn triggers such as `R U R'`. It penalizes hand changes, front turns and double turns. The ranking estimates ease of execution. Actual speed depends on the solver.

The shortlist excludes variants that just change turn direction, substitute wide turns throughout, or reorder commuting layers. It also checks the number of turn edits between right-handed options. A matching J Perm trainer state identifies the case after the search.

The [catalog builder](../scripts/build-case-catalog.cjs) compares the cube after each layer turn with the centers returned to their original positions. It tries all four starting grips around the vertical axis. When the entire sequence matches, CubeSkills supplies the preferred grip. Left-handed and slice options are compared within their own categories. Distinct sequences remain available even when they require a different initial U turn.

## OLL and PLL setups and verification

Start with **yellow on U and green on F**. Each diagram keeps the original setup from the first search result. The app accounts for the sheet's leading y rotations and final U adjustments by calculating the alignment from that diagram. Blue moves show the starting adjustment, any return to the original orientation and the final U adjustment. Rotations inside an algorithm stay in place, including Na's bracketed R' before the final z'.

For Aa, the diagram needs U' before the suggested `x R' U R' D2 R U' R' D2 R2 x'` and U after it. The former x' grip traverses the same positions but swaps the roles of the U and D faces.

Each setup has a stable ID, case ID, source, executable moves and verification result. External entries include their source URL. There are 4,188 J Perm trainer scrambles and 589 inverse setups from the solutions. The trainer deduplicates identical moves, excludes S and E slices and varies the U alignment.

The build fails before writing the catalog if a setup or algorithm fails verification.

1. Cube.js checks each setup against its case signature and verifies that every solution works from an independently labeled trainer scramble. The animation tests compare all 54 sticker positions with Cube.js after every move.
2. [A second verifier](../scripts/verify-solutions.mjs) uses cubing.js KPuzzle. It constructs every legal state for each case from the trainer reference, checks that no cases overlap, and replays every solution across all those states. It also checks each displayed diagram.
3. OLL covers 215 orientations with 288 parity-compatible permutations each, or 61,920 states. Every solution must orient the last layer and preserve F2L. PLL covers 284 non-skip states. Every solution must solve the entire cube after alignment.
4. The tests repeat the independent audit and compare the results with the saved report and the alignments used by the app. The current catalog passes 448,748 algorithm and state combinations.

## Diagrams

Image IDs follow `cubingio-oll-01-v1` through `cubingio-oll-57-v1` and `cubingio-pll-aa-v1`, etc. Each image exposes the **nine U stickers and all twelve side stickers of the last layer**: B above, F below, L to the left, R to the right. This contains the complete last-layer recognition pattern without hiding a side. F2L stickers are omitted because F2L is verified solved.

OLL diagrams highlight yellow orientation and mute other colors. PLL diagrams show the full side-color permutation. The F/B/L/R labels identify fixed faces; the label colors on PLL diagrams show their reference center colors. The cube scheme follows Cubing.io's existing convention: yellow U, white D, green F, blue B, orange R, red L. The static SVG atlas and live React Native diagrams share the same geometry and colors.

## Two-sided OLL identification

OLL recognition starts in two-sided mode. The question is a fixed UFR cube: all nine U stickers and the three last-layer stickers on each of F and R are visible. F2L is a null surface with no colored stickers or grid. Rotation controls and the two hidden side rows are unavailable even after a wrong answer. Each answer is the existing full U-plus-four-side-rows visual ID, labeled A–D; the four answer positions are shuffled.

Each OLL has four authored U-angle variants. These cover all **215 distinct non-skip legal last-layer orientations**; symmetric cases share some views. Exhaustive tests enumerate the 27 legal corner-orientation combinations and eight legal edge-orientation combinations (216 including skip), and confirm that no UFR pattern belongs to two different cases. Every verified OLL setup in the source bank is also checked at all four U alignments against the quiz bank.

Distractors are selected separately for the observed angle:

1. Keep the edge shape: dot, line, L, or cross. Prefer two other cases with the same number of oriented corners.
2. Add one case with the nearest available different corner count, within the same edge shape.
3. If fewer than two same-count peers exist, fill those slots using the nearest corner counts of that edge shape. For example, only OLL 1 and 2 are zero-corner dot cases, so both use OLL 3 and 4 (one oriented corner) as the remaining choices. OLL 20 has all four corners oriented, so its nearest dot choices are OLL 17–19 (two oriented corners).
4. Rank eligible candidates after trying all four candidate U alignments: U-sticker differences have weight four, visible F/R-sticker differences have weight two, and the complete last-layer pattern adds weight one. A small same-family preference and then case number make tie-breaking deterministic. Choice diagrams retain their standard orientation so the learner may need to mentally rotate them.

`oll-recognition.json` records the selected case IDs, matching candidate angle, U/visible-sticker difference counts, and plain-language reasons. This is a reproducible visual-similarity policy, not a claim of user-tested difficulty. The author audit makes each choice reviewable. These choices take precedence over older generic answer mappings in two-sided OLL mode; full-view mode retains its authored mappings. A shuffled case deck visits every available case before starting the next deck, avoiding immediate repeats across decks.

## Two-sided PLL identification

All 21 PLLs start in two-sided mode. The question shows a colored U face and only the three last-layer stickers on F and R. F2L is a blank, unsegmented surface; centers and lower-layer color references are absent. The four answers are PLL names, shuffled into A–D slots. The view stays fixed after both correct and incorrect answers. Full-view authored answer mappings remain available in full-view mode.

The 84 authored U-angle variants represent **71 distinct color-neutral visible configurations** and **284 colored non-skip states**. Tests independently enumerate all 288 legal oriented last-layer permutations (matching corner/edge parity), verify the four skip states are excluded, and confirm a unique PLL name for every other UFR view. Every saved PLL setup is tested with every initial and final U alignment.

A visible pattern consists of the F top row followed by the R top row. Color-neutral matching ignores a global cyclic shift around F→R→B→L while preserving clockwise color order and opposite-color relationships. Arbitrary color swapping and reflection are not allowed. Equal-color groupings alone are insufficient: some H/Z and Ua/Ub views share those groupings but differ in color relationships.

For each question, all 20 other PLLs are compared at all four candidate U angles. The best angle for each candidate is recorded. The similarity score counts mismatches in these features:

| Visible feature                                         | Weight per mismatch |
| ------------------------------------------------------- | ------------------: |
| Full same-color bars on F/R                             |                  15 |
| Headlights (matching row-end corners) on F/R            |                  12 |
| Adjacent same-color two-sticker blocks                  |                   9 |
| Same-color relationships among all six visible stickers |                   9 |
| Opposite-color relationships among all six stickers     |                   2 |
| Directed cyclic color relationships                     |                   1 |
| Color-normalized sticker positions                      |                   1 |

The first two distractors are the nearest measured matches. A third slot can include a user-specified confusion family—Ra/F, Ga/Gd with A perms, Gb/Gc with H, or U perms with Z—when that family is not already represented and an actual candidate angle has close geometry: at most two same-color-pair mismatches, one headlight mismatch, no full-bar mismatch, and one adjacent-block mismatch. Otherwise the third choice is the next nearest measured match. This makes the choices specific to the visible angle: an F-perm view with a full bar can have J-perm lookalikes, while another F-perm view includes Ra.

The author review lists the selected lookalikes for every case, all 20 ranked alternatives for every angle, and color-aligned candidate cubes so the comparison can be inspected. Candidate cyclic recoloring in the audit is equivalent to a valid initial U alignment; it does not change the PLL case. The numerical distance and confusion anchors are reproducible design choices, not a user-tested error-rate or difficulty model.

## Daily recognition groups

Every OLL and PLL has a daily recognition group: the case itself plus the distinct lookalikes selected across all four of its verified U-angle quizzes. Groups overlap and stay anchored to the daily case throughout a session. OLL groups contain 4–9 cases selected by edge shape, oriented-corner count, and sticker similarity; PLL groups contain 4–12 cases selected by visible bars, headlights, blocks, and color relationships.

Daily recognition quizzes draw questions from this entire group, including cases not yet marked learned. The first question is random, and a shuffled deck visits every group member before refilling, without repeating the last case immediately. Each question retains its own verified, angle-specific answer choices, and attempts are saved against the case actually shown. Daily execution continues to practice only the daily case; general recognition modes continue to use their learned-case pools.

For example, OLL 1 is quizzed alongside OLL 2, 3, and 4; OLL 20 alongside OLL 17, 18, and 19. Ua's group includes Ub and Z, and Ra's group includes F, together with their other angle-specific lookalikes. These groups are derived directly from the bundled quiz banks so rebuilding their lookalikes also updates daily question pools.

## Rebuild and verify

Run `npm run catalog:build` offline to regenerate the catalog, verification report, vector diagrams, atlas and quiz banks. Then run `npm test` and `npm run typecheck`. Use `npm run catalog:fetch` only to refresh the J Perm snapshot. The importer reads literal values from the TypeScript syntax tree without executing downloaded JavaScript.

The app migrates saved cases and version-1 imports using source provenance. Retired source entries and their default setups are replaced. Matching current solutions remain available, as do custom moves, authored setups, case names, family labels, answer choices and progress. Bookmarks for replaced grips transfer to their CubeSkills equivalents unless the original moves are saved as a custom algorithm.
