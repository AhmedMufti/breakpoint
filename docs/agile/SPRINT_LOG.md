# BREAKPOINT — sprint log

## Sprint 1 (2026-12-21)

**Goal:** one fight playable end to end, plus a solver that proves fights are fixable.

### Built (branch `sprint-1`, folder ``)
- `sim.js`: deterministic, seeded, fixed-timestep (1/30 s) 5v5 sim. Pure (time passed in, no `Math.random`, no clock). Roles: tank (shield), fighter, marksman, mage (telegraphed blast), support (heal, cannot self-heal). Fights are data with scripted orders and decision points.
- `solver.js` + `tools/verify-fights.js`: brute-forces every single-decision edit; fails if the default wins or a fight has 0 or > 3 winning edits; prints duration and margin.
- Three fights: **The Healer** (tier 1, fix: focus the healer), **The Trap** (tier 2, fix: wait 1 s for the blast to land), **The Dive** (tier 3, fixes: tank guards the marksman, or the team backs off at 3.2 s).
- `index.html`, `game.js`, `render.js`, `style.css`: title → fight (~7 s) → `TeamwipeError at 0:07` banner → paused debugger with pulsing breakpoints and a pointing hand → option tiles → Run → 2x replay, slow-mo at the change, ghost of the losing timeline → BUILD PASSED or Tests failed + rewind → 3 fights → results (time, runs, fixes). Mouse and touch. Hints after 2 and 4 failed runs. Idle reset. Optional Web Audio blips.
- Tests: `node --test tests/` (determinism, no randomness/clock in the sim, solver gate per fight, fight 1 fix, whole session played in the real page via jsdom).
- `tools/frames.js`: headless PNG frames of the key moments, used for a readability pass.

### Exit criteria
| Criterion | Type | Status |
|-----------|------|--------|
| Solver proves fights 1–3 each have 1–3 winning single edits and the default loses | machine | **Met** (1 / 1 / 2 winning edits) |
| 4/5 non-coder cold testers fix fight 1 in < 60 s with no explanation | human | **Pending** — needs people at a screen |

### Retro notes
- Tuning by hand was slow; a seeded random search over stat knobs found valid fights in seconds. Backlog item 2 turns that into a tool.
- Winning margins are tight (1–2 survivors). Good for drama, but tier 1 might feel lucky; watch cold testers.
- Readability changes came from looking at rendered frames: tiles now avoid the units being decided for, the default tile is neutral, aim lines only for 1–2 units.

## Sprint 2 / cycle 1 (2026-12-21) — review fixes

**Goal:** fix the QA exploits and the judges' 10-second clarity findings before adding content.

### Changed
- **Fix spots spread out.** Fight 1 fix = breakpoint 1, option 3 (Healer). Fight 2 = breakpoint 2, option 2 (Wait 1s, a timing fix). Fight 3 = breakpoint 2, option 3 (tank guards the marksman, a peel fix). "First breakpoint, first change" no longer wins anywhere.
- **Fights retuned** with a seeded stat search: every fix now wins convincingly and every wrong change loses clearly. Fight 3 rebuilt so the flanking diver really kills the marksman by default. Fight 2's duplicate "Lowest" option replaced by "Healer".
- **Evidence you can read during the loss:** big floating `+300` heal numbers (fight 1), long blast warning circle (fight 2), red dashed aim line with ⚠ from the diver to our marksman (fight 3, `tells` in fight data).
- **Failed-run loop fixed:** a failed change is cleared, can't be picked again (tile dimmed with ✗), Run goes dim, and the finger moves to the next untried breakpoint. Hints after 2 and 4 fails kept; 8 taps without a Run also light the hint. `reset()` clears a stuck drag; `pointercancel`/`pointerleave` end drags.
- **Diamond marks:** white with dot = changed, not run; red ✗ badge = a change here failed; red diamond = nothing left to try; green ✓ only on BUILD PASSED.
- **Clarity:** YOU / ENEMY labels; one instruction line ("Tap a ◆ to change a call, then RUN" → "Now press RUN ▶" → "Not that one. Tap another ◆" → "Hint: try the glowing ◆"); pausing shows the board at the breakpoint's moment; the decision's question above the tiles; default tile tagged CURRENT (dashed, not greyed); tiles pick the band that hides the fewest relevant units; RUN dim until a change, then pulsing; line-number gutter removed; Watches → HP with YOU/ENEMY; stronger ghost + legend; BUILD PASSED shows a one-line *why* (authored per winning option).

### Gates (`node tools/verify-fights.js`, all machine)
Default must lose clearly (red keeps ≥ 2 alive and ≥ 15% HP); 1–3 winning edits; each win keeps ≥ 3/5 alive or ≥ 30% team HP and has a `why`; each losing edit loses clearly; no two options of one decision play out the same (positions + HP compared frame by frame); breakpoints in time order; first breakpoint's first option wins in at most one fight.

| fight | edits | wins | winning edit | margin |
|---|---|---|---|---|
| fight-01 | 3 | 1 | bp 1, option 3 (Healer) | 4/5 alive, 44% HP |
| fight-02 | 5 | 1 | bp 2, option 2 (Wait 1s) | 3/5 alive, 42% HP |
| fight-03 | 6 | 1 | bp 2, option 3 (Guard) | 2/5 alive, 47% HP |

Tests: `node --test tests/` 14 pass (new: spent failed edits, diamond marks, masher help + idle reset + drag clear, cross-fight gates, gates catch the old exploits). Final Blow `npm test` 36 pass. Frames: `node tools/frames.js /tmp/bp-frames2`.

### Remaining issues
- Fight 3's fix keeps 2/5 alive (passes on HP, 47%); 3/5 would read as a cleaner win.
- Fight 2's Mage and Healer focus options both lose to the same blast at the same moment; distinct timelines, but the outcome looks alike.
- The question header can sit close to a decided unit's ring when units span the arena.
- Still no human cold tests; the 10-second rule is unproven.
- Only 3 fights; backlog items 1–2 (12 fights, authoring tool) next. The stat-search used this cycle is the seed of item 2.

## Sprint 2 / cycle 2 (2026-12-21) — something for the crowd to react to

**Goal:** a fresh judge said the payoff was a quiet banner. Make every run a moment people at the booth can see from 3 m, and add the booth loop.

### Changed
- **Fail guidance:** after a failed run the finger stays on the same ◆ until all its options are tried. Every losing edit has an authored `failWhy` shown big under "Tests failed" (e.g. "Their healer kept healing while we lost our tank."). New gate: a losing edit without `failWhy` fails `verify-fights`.
- **THE CALL:** RUN flashes the chosen call ("HIT THEIR HEALER", "TANK: GUARD OUR MARKSMAN") across the screen for ~1 s with a Web Audio stinger, then the replay plays.
- **Payoff:** the ghost units are gone (only the old crash ✖ stays on the timeline). A winning replay freezes 0.6 s on the moment it paid off, found by comparing timelines ("Their Healer down at 2.2s", "Blast dodged: it hit 1 of us, not 4"), with a ring on the unit. Then a result card: **BEFORE 0/5 → NOW n/5 alive**, the why line, runs, booth stat, coach badge, sky-blue/white confetti behind the card and a synth crowd cheer. Tap to continue after 1.4 s.
- **Booth loop:** 2 fights per session by default (operator 1–3; the first N fights, so scores compare like for like). Top 10 by fewest runs then time, 3-letter initials (on-screen arrows or keyboard), per session length, localStorage (`booth.js`, self-contained). Per-fight "x% of the booth found this fix on the first run" (shown from 3 plays; before that "You are player #n to fix this one here"). Operator panel: Shift+O or 5 quick taps on the logo, PIN 0909; fights per session, coach's call per fight (default: the first fix; can be None), clear board/stats. Attract: a bot plays and fixes the fights behind the title, silently, never counted in stats.
- **Readability:** outlined floating numbers drawn over the units (heals on top; damage only ≥ 200); blast warning and dive ⚠ 120 px and pulsing, drawn above units; tile panel picks a row, strip or column layout and a spot that covers no unit at the breakpoint's moment (tested for every breakpoint); one diamond highlight (pulsing white halo); the header clock shows only while paused and the crash banner reads "at 7.0s".
- **Arena:** original lit grid floor, two spawn pads with chevrons, a centre ring, vignette, soft unit shadows. Fights 2 and 3 start 10% more spread out (wider broke the gates).
- **Single file:** `node tools/build-single.js` → `dist/breakpoint.html` (118 KB, double-click to play). `docs/agile/PLAYTEST.md`: 1-page cold-test script with a results table.

### Gates
| fight | edits | wins | winning edit | margin |
|---|---|---|---|---|
| fight-01 | 3 | 1 | bp 1, option 3 (Healer) | 4/5 alive, 44% HP |
| fight-02 | 5 | 1 | bp 2, option 2 (Wait 1s) | 3/5 alive, 35% HP |
| fight-03 | 6 | 1 | bp 2, option 3 (Guard) | 2/5 alive, 47% HP |

`verify-fights` passes (new failWhy gate). `node --test tests/` 24 pass (new: fail reason + stay-on-◆, failWhy gate, tiles never cover units, THE CALL → freeze → card, leaderboard order/top 10/persistence, booth stats, operator PIN + session length + coach badge + initials in the page, attract bot, single-file build boots in jsdom). Final Blow `npm test` 36 pass. Frames: `node tools/frames.js /tmp/bp-frames3`.

### Remaining issues
- Every fight has exactly one fix, so the coach badge always matches; it matters once fights have 2–3 fixes (backlog 1).
- With 2 fights per session, fight 3 is only played when the operator picks 3 (backlog 1's tier draw fixes this).
- No daily leaderboard reset yet; the operator clears it by hand.
- Sound is untested on real speakers; the cheer is synthesized noise and may need tuning.
- Still no human cold tests: run `PLAYTEST.md`.

## Sprint 2 / cycle 3 (2026-12-21) — content depth

**Goal:** enough fights that a booth queue sees variety, each teaching a different fix, with two fights where more than one call works so the coach's call means something.

### Changed
- **6 fights in 3 tiers (2 per tier)**, each with its own fix type and a tell you can see while losing:

| fight | tier | fix type | tell during the loss |
|---|---|---|---|
| The Healer | 1 | target choice | big `+300` heal numbers on their front line |
| The Straggler (new) | 1 | regroup / reposition | `ALONE` tag and dashed ring on our fighter far ahead |
| The Trap | 2 | timing | long blast warning circle where we walk in |
| The Bait (new) | 2 | bait a big cooldown, then engage | `BLAST READY` ring on their mage until it fires; the blast lands on all five of us |
| The Dive | 3 | peel / guard | red aim line from their diver to our marksman |
| The Save (new) | 3 | save the support's one shield for the right ally | `SHIELD → OUR TANK`, then `NO SHIELD` over our healer; aim line from their diver to our mage |

- **Two fixes in two fights.** The Straggler: group up on our tank, or pull the fighter back. The Save: save the shield for our mage, or pull our mage back as the dive starts. The operator's coach's call now has a real choice, and the result card names the other fix when the player found a different one.
- **Sim:** new `protect` order (a shield caster shields only that ally); any mode other than hold/engage/retreat (e.g. `defend`) stands still but still casts and shields.
- **Freeze captions:** the payoff-moment finder moved into `solver.js` (the game calls the same function), so `verify-fights` checks that every win has a moment to freeze on. Options can set `freeze` (authored caption) and `freezeUnit` (only that unit's moment counts), e.g. The Dive now freezes on "Our Marksman still alive at 3.2s" instead of an unrelated blast.
- **Session draw by day:** 1 fight = a tier-1 fight; 2 fights (default) = a tier-1 fight, then a tier-2 or tier-3 fight; 3 fights = tiers 1-2-3. Picks come from a seeded RNG keyed by the booth's local date, so everyone that day plays the same fights (fair board) and the booth rotates daily (all 8 pairs appear over a month). The operator panel shows today's fights.
- **Daily leaderboard:** scores carry the day. TODAY and ALL-TIME boards side by side; the title and the initials prompt use today's board ("TOP 10 TODAY!"); storage keeps whatever can still reach either board. Operator: "Show boards", "Clear leaderboards" (both).
- **Attract mode cycles:** each time the title comes back, the bot starts on the next fight, so passers-by see all six.
- **Operator panel** fits six fights (one row each, tier shown, up to 3 fix buttons).
- **Tools:** `tools/fight-sheet.js` renders per fight the loss tell, the tiles at each fix's breakpoint, the freeze and the result card, plus a contact sheet. `frames.js` now picks edits from the solver (today's draw decides the fights).

### Gates (`node tools/verify-fights.js`)
New: every win has a payoff moment; no breakpoint+option spot fixes more than 2 fights; each tier has ≥ 2 fights; ≥ 2 fights have exactly 2 fixes.

| fight | tier | fix type | edits | wins | winning edit(s) | margin |
|---|---|---|---|---|---|---|
| fight-01 The Healer | 1 | target | 3 | 1 | bp 1 opt 3 Healer | 4/5, 44% |
| fight-05 The Straggler | 1 | regroup | 4 | 2 | bp 1 opt 3 Group up; bp 2 opt 2 Fall back | 4/5, 55%; 3/5, 29% |
| fight-02 The Trap | 2 | timing | 5 | 1 | bp 2 opt 2 Wait 1s | 3/5, 35% |
| fight-04 The Bait | 2 | bait | 4 | 1 | bp 2 opt 3 Tank first | 4/5, 39% |
| fight-03 The Dive | 3 | peel | 6 | 1 | bp 2 opt 3 Guard | 2/5, 47% |
| fight-06 The Save | 3 | shield save | 6 | 2 | bp 1 opt 2 Our Mage; bp 3 opt 2 Back off | 3/5, 35%; 4/5, 50% |

Tests: new `tests/content.test.js` (10 tests: tiers and fix spots, bait/save/straggler mechanics, freeze moments and tells, the new gates catch bad sets, daily draw determinism + rotation + same pair in the page, attract cycling, daily board reset/persistence, operator Show boards). Frames: `node tools/fight-sheet.js /tmp/bp-frames4` and `node tools/frames.js /tmp/bp-frames4/flow`.

### Remaining issues
- The Straggler's "Fall back" saves the fight but not the fighter (it dies 0.3 s later than before); the freeze is honest about it ("They chased our Fighter into all five of us"), but players may expect the fighter to live.
- Tier-1 fights now run 8.3–8.6 s before the crash; the intro tier should be quicker. The Dive's fix still keeps only 2/5 alive.
- Overlapping text in busy moments: heal numbers can sit on the `SHIELD → OUR TANK` tag; The Bait shows our own mage's blast circle next to theirs.
- The page tests are slow (~2.5 min) because every harness step renders a full 1920×1080 frame.
- Six of the planned twelve fights; the authoring tool (backlog 2) is still the throwaway tuner used this cycle.
- Still no human cold tests.

## Sprint 2 / cycle 4 (2026-12-21) — judge fixes: diff, fight reworks, declutter, pacing

**Goal:** fix everything a fresh judge flagged in cycle 3, in their order: show the fix as code, rework The Bait / The Straggler / The Save, declutter, fix the card and board bugs, and cap a session's length.

### Changed
- **Code diff on BUILD PASSED.** Every decision has a `line` and every option a short pseudo-JS `code` line (e.g. `fight_04.js:16` `- team.engage()` `+ tank.engage(); team.wait(2)`). The result card shows it as a red/green diff block; THE CALL flash shows the same diff on one line. New gate: every option has code, ≤ 34 chars, unique per decision.
- **Pace.** `sim.pace(fight)` plays a fight k times faster without changing how it plays out (speeds ×k, cooldowns and delays ÷k, every scripted time, breakpoint and order ÷k). Fights set `pace` and call it at load. New gate: tier-1 losses crash under 6 s, tiers 2-3 at 7.5 s or less. Second new gate: breakpoints at least 0.6 s apart (the ◆ overlapped).
- **The Bait (fight-04):** our mage has no blast (no second circle). Their mage carries a violet rotating hexagon and a `HOLDING BLAST` tag that stays until the blast lands, including through the Wait replay; that blast's circle is violet and finely dashed, never fight 2's orange. The tag sits on the ringed mage with a stem. Retuned (pace 1.1).
- **The Straggler (fight-05):** a search over ~5,000 variants found no tuning where "Fall back" (or any fighter-only call) keeps the fighter alive, so it is cut: one fix (Group up), honest freeze "Back together: five of us, on our side". Breakpoint 2 is now a late team call (both options lose, with a "too late" reason). Back off and Group up have arrow icons (three of ours walking back vs three pulling in to the tank). Pace 1.6.
- **The Dive (fight-03):** to keep two fights with two fixes, the tank gets "Hit diver" (4/5 alive) beside "Guard" (2/5). Pace 1.2.
- **The Save (fight-06):** "Whoever's hit first"; tile labels shrink to fit ("Our Marksman" no longer overflows); breakpoint 1 moved to 0.4 s so the ◆ do not touch. Pace 1.25.
- **Declutter:** tags and ⚠ are placed by a small layout pass: candidate spots around their anchor, scored so they never cover a unit's disc or HP bar, each other, or the YOU/ENEMY labels; tags keep a stem to their own unit. Floating numbers take the first spot that covers no unit, tag, ⚠ or earlier number. Tiles avoid the YOU/ENEMY labels; a 2x2 grid layout for 4 options; icons stay inside their tile; labels never collide with icons or the CURRENT chip.
- **Card:** opaque from its first frame (it scales in, no fade), NOW readable at 0.3 s. Coach badge only when the fight has 2+ fixes and the player's fix is the operator's pick; a different fix shows the coach's call as a line; one-fix fights show nothing.
- **Booth day stats:** booth keeps per-day totals (sessions, fixes, first-run fixes, most-found fix; last 3 days). The leaderboard's TODAY column and the title panel fill empty rows with them.
- **Attract:** no HP bars drawn behind the (now opaque) title panel.
- **Soft timer:** after 30 s paused on one fight the fix's ◆ glows; after 45 s its tiles open with the right option ringed. The player still presses RUN.

### Gates
| fight | tier | crash | fixes | margin |
|---|---|---|---|---|
| fight-01 The Healer | 1 | 5.63 s | Healer | 3/5, 44% |
| fight-05 The Straggler | 1 | 5.43 s | Group up | 4/5, 51% |
| fight-02 The Trap | 2 | 6.23 s | Wait 1s | 3/5, 35% |
| fight-04 The Bait | 2 | 6.33 s | Tank first | 4/5, 45% |
| fight-03 The Dive | 3 | 6.77 s | Hit diver; Guard | 4/5, 42%; 2/5, 47% |
| fight-06 The Save | 3 | 7.17 s | Our Mage; Back off | 3/5, 28%; 4/5, 50% |

`verify-fights` passes. `node --test tests/` 42 pass (new `tests/cycle4.test.js`: pace, crash-time gate, diff gate, coach rule, soft timer, session cap, day stats, attract). Session cap measured on 6 daily draws, 5 s per pause and one wrong run: 65.5-67.6 s. Frames: `node tools/fight-sheet.js /tmp/bp-frames5` and `node tools/frames.js /tmp/bp-frames5/flow`.

### Remaining issues
- Pace makes units move fast (The Straggler at 1.6x); the tell is on screen for under a second before the fighter is swarmed. Needs a cold test.
- The Dive's Guard fix still keeps only 2/5 alive (Hit diver is the clean one). The Save's shield fix is 3/5 at 28% HP.
- Floating numbers can still sit under an open tile panel (the panel draws on top).
- Still no human cold tests.
