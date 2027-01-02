# Cubing.io

An iOS and iPadOS app for iPhone and iPad: an offline-first Expo / React Native timer for multiple puzzles with dedicated 3×3 last-layer trainers.

## iPhone and iPad layouts

The package supports iOS and iPadOS (`ios.supportsTablet: true`), portrait and landscape. The iOS build requests full screen to enable optional portrait lock, which limits iPad Split View. Layouts respond to available window width: compact phone spacing, two-column phone case grids, three-column iPad grids, and four columns on larger iPad windows. The timer places previews beside the clock in landscape; dialogs use centered panels on iPad and safe-area-aware bottom sheets on phones.

Validate on 320, 375, 390, and 430-point phone widths and 768, 820, 1024, and 1366-point iPad widths, including rotation, larger text, and the keyboard. An Expo iOS export is a JavaScript bundle; App Store distribution still requires a signed native build.

## SDK upgrade status

The project is currently on Expo SDK 58. The SDK 54 baseline is preserved in commit `3662c42`. See [SDK 58 upgrade checks](docs/sdk-58-upgrade.md) for current validation and iPhone demo instructions. Previous steps: [SDK 57](docs/sdk-57-upgrade.md), [SDK 56](docs/sdk-56-upgrade.md), [SDK 55](docs/sdk-55-upgrade.md). Physical-device testing remains outstanding.

## Run

```sh
npm install
npm start
# Browser content authoring and preview
npm run web
# Tests and type checking
npm test
npm run typecheck
```

Use Expo Go on iPhone, or an iOS simulator, for native interaction testing. The browser version is a local preview and content authoring tool; iPhone remains the product target.

## EAS builds

The app is linked to [@esht/cube-io](https://expo.dev/accounts/esht/projects/cube-io). `eas.json` includes development, preview, and production profiles, plus separate iOS simulator profiles. Use `npm run build:ios` for an App Store/TestFlight build, `npm run build:ios:preview` for a registered device preview, or `npm run build:ios:simulator` for a standalone simulator build. See [EAS setup and signing](docs/eas-build.md) for all commands and first-build requirements.

## App listing website

GitHub Pages publishes the static website from the `docs/` folder on `main`:

- Marketing URL: https://chunseth.github.io/Cube.io/
- Support URL: https://chunseth.github.io/Cube.io/support.html
- Privacy policy URL: https://chunseth.github.io/Cube.io/privacy.html

The site uses plain HTML and CSS with local assets and no build step. Keep GitHub **Settings → Pages → Deploy from a branch** set to **main /docs**. Push changes to `main` to publish them. Support requests go to this repository's GitHub Issues.

## Implemented

- Five tabs include Timer, Session, Train, Algorithms and Progress.
- Dark theme with blue accents and white text, bundled Inter UI font and Share Tech Mono timer font.
- Timestamp-based timer; adjustable red-to-green preparation (500 ms by default), release to start, touch anywhere to stop. Active solves clear the UI.
- After 150 ms of a red hold, the contact locks to timer preparation. Later movement cannot trigger a swipe or cancel readiness; swipes that start before that boundary still work normally.
- Optional inspection with 8/12 second visual, haptic and spoken cues; +2 at 15 seconds and DNF at 17. Tap to inspect, then hold until green and release to start the solve.
- Directional swipes: right refreshes the scramble, left confirms deletion, down enters Stackmat time, up opens penalties and (only for manual entries) editing.
- Use + on Timer or New session in either session list to pick an event. Sessions follow most recent use across restarts. Session holds individual results, splits, comments and penalties. Tap the timer statistics for current and best results.
- In Session, tap the copy icon beside a time to copy the full solve. For just the moves, open the solve, tap the scramble, then tap **Copy scramble**. On Timer, touch and hold the scramble to copy it. A short tap opens the preview.
- The first-run tutorial guides you through the real timer, Session tab, event picker, swiping down for Stackmat entry, up for penalties and right for a new scramble, inspection, Algorithms and Train. Tutorial solves, temporary sessions and learned cases are discarded on Finish or Skip. Replay it from Timer settings. Choose OLL and PLL levels together or mark individual cases in Algorithms. Open the built-in practice sessions via Train or the session list, or create additional OLL, PLL and ZBLL trainers.
- In OLL, PLL and ZBLL sessions, Progress shows **Best Case** and **Worst Case** with their names and times. These are the fastest and slowest case personal bests in the active session, including +2 penalties. Tap either card to see its scramble.
- Mixed practice requires no gap for 1–3 selected cases. For 4, 5, 6 or 7 cases, the minimum gap is 1, 2, 3 or 4 intervening solves respectively. With 8 or more cases, the minimum is 5. A third appearance requires every other selected case to have appeared since the first of those three turns.
- OLL covers the learned set in rounds. With all 57 cases, at least ten new cases separate reviews, for at most five early repeats per round. Smaller sets use shorter intervals. Reviews go to the slowest eligible case in the slowest 10% of timed cases, using the median of up to three recent successful executions. Cases at or faster than the median wait for the next round. PLL retains up to 50% extra weight for slower cases once all are learned. ZBLL can add one slow-case review between shuffles.
- Timer settings include live precision, clock size and color, small decimals, one to four phases, post-solve review, haptics, inspection voice and direction, keep-awake, portrait lock, scramble text size, vivid diagrams, panel visibility and a local background photo. On web, hold and release Space to time a solve and press Escape to cancel.
- iOS requests the system review sheet after 100 successful full-puzzle solves across sessions, once per installation. DNF and training attempts are excluded. Apple controls presentation.
- Pure statistics: single, Mo3, Ao5, Ao12, Ao100, best possible Ao5. DNF and +2 are included in calculations. Trimming uses 5% rounded up on each side. The statistics sheet remembers when a session has first reached five solves.
- SQLite on native, browser storage on web, serialized persistence with error visibility and retry. Native sessions/solves use relational tables; training/content/preferences currently use a versioned JSON state record. Existing `cubeio.timer.v1` data migrates without deleting the old copy.
- Algorithms covers all 57 OLL and 21 PLL cases with 589 solutions. Each case lists the suggested CubeSkills algorithm first, followed by any published alternatives and distinct Cubing.io solutions. Blue moves align the diagram, restore the cube orientation or finish the solve. The practice bank retains 4,188 J Perm trainer scrambles.
- Original vector diagrams with stable image IDs show U and all four last-layer side rows. A browsable atlas and source/verification records are in `content/`. Existing installs receive the catalog while preserving authored data and progress.
- Content studio in Algorithms: edit case metadata, setup, algorithms and recognition answer IDs; JSON import/export and browser download.
- Execution timer for authored cases; AUF variation; separate attempts, penalties, PBs, and learned prompts after 5/10/15 attempts.
- Algorithms → ZBLL covers 472 additional cases across seven families and 40 corner groups. Match the yellow corners, corner colors, then side edges. Tap the circle on a ZBLL case or use **Mark as learned** in its details. To edit several at once, open **Learning settings → Select multiple learned**, select families, corner groups, or individual cases, then tap **Save**. A green check marks a learned case. A bookmark indicates a saved solution. Preferred grips from the [ZBLL reference](content/sources/zbll-grips.json) appear first by default. ZBLL selections stay separate from OLL and PLL training progress.
- In OLL, PLL and ZBLL, tap an algorithm to select it and bring it to the top. Tap **Reorder**, use the arrows to move any algorithm, and tap **Done**. Each case saves its order automatically on this device. **Reset order** restores the default list with selected algorithms first.
- Enter your own solution with spaces between moves. In Algorithms and Fewest Moves, the phone keyboard defaults to uppercase. Tap **Shift** for a lowercase move such as `r`. **Add algorithm** checks the notation and solves the displayed case before saving and opening the preview. Hold your own algorithm and tap **Delete** to remove it.
- Tap the play icon beside any solution to preview it. Pause and resume with the playback button. Tap a move to travel forward or backward at 3× speed and pause just after that move.
- Train → ZBLL Trainer offers execution practice for all 472 cases, any family or one corner group. **Learned only** is on by default. Turn it off to practice every case in the selected set. **Manage cases** opens the corresponding section in Algorithms. The selected set and filter are saved and also apply to ZBLL timer sessions. Each deck shuffles the chosen cases and varies the setup and U alignment. Tap the scramble and choose **Show case and solution** to see your first saved algorithm aligned to that scramble. Practice history opens the ZBLL Practice session and makes it active. Search by case name, such as `Pi1.02`, to review past solves.
- OLL two-sided identification covers all 57 cases and all 215 distinct non-skip orientations: fixed UFR prompts with F2L blank, four full-diagram answer choices, and angle-specific structural lookalikes. An author audit documents all 228 answer sets.
- PLL two-sided identification covers all 21 cases: fixed colored UFR prompts with F2L blank and four PLL-name answers. Per-angle distractors compare blocks, headlights and color relationships; an audit records every comparison against the other 20 PLLs.
- Recognition uses the verified scramble bank: four-sided diagrams in full view, locked 3D cubes in two-sided mode, OLL diagram choices and PLL names, immediate correction, and timed attempts. After an answer, the next question is chosen from available cases of the same type.
- Deterministic daily OLL/PLL persisted by local calendar date; midnight refresh and foreground refresh; 20/8 distinct-case suppression where possible.
- Session and global milestones, training PBs, learned percentages, skippable knowledge onboarding with group selection and authored case diagrams.

## Offline practice scrambles

Install dependencies with Node 22.3+ and npm. The postinstall script builds the offline puzzle engine and icon paths into the ignored generated directory. Run `npm run postinstall` again after changing the puzzle scripts. This adds native dependencies, so rebuild development clients and distribution binaries.

[The cubing.js scramble API](https://js.cubing.net/cubing/scramble/) supplies the event-specific generators. A local WebView runs its bundled worker and WebAssembly on iOS. No puzzle data is sent to a server. The app checks short states, including the specific 2×2, Skewb, Pyraminx and Square-1 limits in [Regulation 4b3](https://www.worldcubeassociation.org/regulations/#4b3). Event symbols come from [cubing/icons](https://github.com/cubing/icons). Settings includes source and license information.

These are practice sessions. Use the [current official WCA scramble program](https://www.worldcubeassociation.org/regulations/scrambles) for competitions. FTO is available as an additional puzzle.

Scrambles for 4×4 through 7×7 include two-layer wide turns such as `Rw`. On 6×6 and 7×7 they also include three-layer turns such as `3Rw`. Only OLL, PLL and ZBLL trainers allow wide turns on 3×3 or M, E and S slices. Blind events use the standard generator for their cube size. Megaminx uses seven rows of alternating R++/R-- and D++/D-- moves ending in U or U′. Tap a scramble to expand the preview and see notation help.

### Multi-Blind and Fewest Moves

- **Multi-Blind** — Tap **Cube 1 of 2**, enter the number of cubes and choose **Set count**. Each cube gets a distinct scramble. Use the arrows to review them, swipe right to replace one, or choose **Copy all** or **New set**. The prepared set survives a restart. Hold and release to begin. The timer allows ten minutes per cube up to one hour. Tap to stop and enter how many cubes you solved. The attempt stores every scramble in order and locks the attempted count.
- **Fewest Moves** — Start the 60-minute attempt to reveal the scramble. Write one solution and watch the move count update. Submit early or let the timer submit your draft at the deadline. Session stores your written solution and score or DNF reason. See [scoring and practice limits](docs/event-milestones.md#scored-events).

Both events keep their original deadlines if you leave the app. Reopening after the deadline finishes the attempt using the last saved draft.

## Achievements

New timed session records for single, mo3, ao5, ao12, and ao100 play a repeatable, 32-point white text scroll above the Timer's cube and statistics cards at 300 points per second. The first result/window in each session counts as a record. Starting the next solve clears the scroll; reduced-motion mode shows the same text without scrolling.

Open Timer statistics to see [event milestone targets and their sources](docs/event-milestones.md). Banners show the event icon, event name and the strongest new achievement. A gold trophy marks a world-class practice benchmark. Singles and competition averages use separate targets. Other rolling windows are practice goals. Achievements span sessions for the same event, while windows stay inside one session. Timed event counts celebrate 100, 500, 1,000, 2,000, 5,000 and 10,000 attempts.

Fewest Moves uses solution length and mean of three. Multi-Blind uses points. Enter the Multi-Blind score after timing or edit it in Session. Time alone earns no score awards. OLL and PLL executions have their own training targets. Recognition attempts never unlock full-solve milestones.

Learning banners celebrate OLL counts 1/5/20/29/50/57, PLL counts 1/10/21, and completion of each actual 2-look set. Individual learned actions and execution-training learned confirmations can celebrate progress. For OLL and PLL, onboarding, presets, and bulk knowledge entry quietly acknowledge intermediate milestones; a newly acknowledged full set produces only `Learned 57 OLL` or `Learned 21 PLL`. Unlearning/relearning never repeats learning achievements.

ZBLL awards a banner at 1, 5, 10, 20, 50, 100, 150, 200, 250, 300, 350, 400, and 450 learned cases, plus one for each completed corner group (such as U1 or Pi1). Learning all 472 earns **Great Job learning Full ZBLL!** Individual and bulk edits queue every new ZBLL award. Banners appear one at a time and advance automatically or when tapped.

For solves and individual OLL or PLL learning actions, only the strongest new milestone gets a banner. Banners pause during timer preparation, inspection, and solving, and also appear inside learning dialogs. Loading saved progress is quiet. Result edits, penalties, and deletions recalculate speed milestones and pending record scrolls. A +2 uses the corrected time; a DNF invalidates a single or mo3 but can be discarded by a trimmed average. Invalid milestones can be earned again.

## Authoring case content

The complete bundled catalog is ready to train. See [the catalog documentation](content/CATALOG.md) for source attribution, verification rules, setup kinds, image IDs, and the offline rebuild workflow. Open `content/images/index.html` to browse all 78 diagrams.

The content studio remains available for authoring:

1. Open **Algorithms → Content editor**.
2. Choose a case and edit its metadata, primary setup, algorithms, or recognition answer IDs.
3. Setups must start from solved and preserve F2L while producing the correct case. Imports validate this semantically; OLL is matched by orientation and PLL by permutation.
4. Export/download the full JSON to preserve the setup bank and source metadata. Imported edits stay on that device.

Use `npm run catalog:zbll` to rebuild the [ZBLL atlas](content/zbll.html), solution catalog and replay audit entirely offline. Use `npm run catalog:build` to regenerate OLL and PLL content and diagrams using the CubeSkills reference moves, offline search and checked-in J Perm snapshot. Use `npm run catalog:fetch` only to refresh that snapshot. Algorithms and scrambles are available offline after bundling.

## Verification

The automated tests cover averages/trimming/DNF/+2 and rounding, manual time parsing, inspection boundaries, best-possible averages, achievements, random daily tie-breaking and repeat prevention, cube projection, SQLite constraints/cascade deletion, every last-layer setup at every U alignment, all 589 OLL and PLL algorithms in two independent cube simulators, case identification, semantic imports, catalog migration and SVG image mappings. Browser interaction checks cover startup, hold/release/stop, manual minute entry, swipe actions, penalties, persistence, case editing, execution/AUF variation, and two-sided recognition with immediate correction and rotation unlock. Web and iOS JavaScript exports both succeed. Expo Go startup and the tutorial have been checked on iPhone and iPad simulators. Test physical interactions before release.

An iOS export verifies bundling; it does not replace simulator or physical-device testing.

## Remaining before release

- Device QA: multitouch/gesture cancellation, system interruptions, haptics/audio, inspection boundaries, keyboard/safe-area layouts and VoiceOver.
- Longer-session database migration/persistence and performance testing. Training tables can be normalized as usage grows.
- Solve/attempt data backup and restore; the current JSON export is for authored case content only.
- App icons, accessibility polish, release metadata, signing, privacy review and App Store submission.
- No accounts, cloud, analytics, hardware integration, F2L, leaderboards or monetization were added.

Inspection timing reference: [WCA Regulations](https://www.worldcubeassociation.org/regulations/).
