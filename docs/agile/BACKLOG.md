# BREAKPOINT: Debug the Throw — product backlog

Ordered by value to the booth and judges. Each item has an exit check; "machine" checks run in CI-style scripts, "human" checks need people.
Sprint 1 delivered the core loop (see SPRINT_LOG.md). Sprints 2–3 below. ✅ = done.

## Sprint 2 — content and booth flow

| # | Item | Why | Exit check |
|---|------|-----|------------|
| 1 | (cycle 3: 6 fights, 2 per tier, daily seeded draw: tier 1 + tier 2/3, or 1-2-3; 6 more to go) **12 fights in 3 tiers** (4 per tier), drawn 1 per tier per session | Replay value; a queue of players must not see the same fights back to back | `verify-fights.js` passes all 12 (default loses, 1–3 winning edits); each tier's median solve time within ±25% in cold tests (human) |
| 2 | (started: a throwaway seeded stat search tuned fights 1–3 in cycle 1, and a random search + hill climb with per-edit targets tuned fights 4–6 in cycle 3) **Fight-authoring tool** (`tools/author.js`): random search over unit stats/positions until the solver constraints hold, writes a fight file | Sprint 1 fights were tuned with throwaway search scripts; make it repeatable so 12 fights are cheap | Generates a valid tier-2 fight from a template in < 60 s (machine) |
| 3 | ✅ (cycle 3: attract cycles through all fights; cycle 2: attract bot, idle reset, tap restart, operator panel via Shift+O or 5 logo taps + PIN, offline storage; mute and fight-set switch still open) **Booth flow reuse from Final Blow**: attract loop, idle reset, big-tap restart, operator panel (hidden corner hold), offline storage | Same booth hardware and staff habits as Final Blow; proven patterns | Soak passes; operator can reset, mute, switch fight set without a keyboard |
| 4 | ✅ (cycle 2; daily reset in cycle 3: TODAY + ALL-TIME boards) **Leaderboard** (fewest runs, then time) with initials entry, daily reset | Booth competition drives repeat plays | Top 10 persists across reloads offline |
| 5 | ✅ (cycle 2: first-run share per fight, shown from 3 plays) **Booth-wide "x% found this fix" stats** on the BUILD PASSED card, per edit | Social proof and a reason to talk at the booth | Counts persist offline; stat shows after ≥ 5 plays of a fight |
| 6 | **Soak test**: 1,000 scripted sessions (random edits, random taps) headless | Booth software must not die on day 2 | 0 errors, no heap growth > 10% (machine) |
| 7a | ✅ **Review fixes (cycle 1)**: spread fix spots, failed-run loop, diamond marks, masher help, YOU/ENEMY, instruction line, question on tiles, why line, readable evidence, convincing margins + gates | Independent QA and judge findings | Done 2026-12-21: verify-fights gates + 14 tests pass (see SPRINT_LOG) |
| 7b | ✅ **Crowd moments (cycle 2)**: fail reasons, THE CALL flash, freeze on the payoff, BEFORE → NOW card with confetti and cheer, tiles clear of units, arena art, single-file build, PLAYTEST.md | Judge: nothing for the crowd to react to | Done 2026-12-21: 24 tests + gates (see SPRINT_LOG) |
| 7c | ✅ **Content depth (cycle 3)**: 3 new fights (bait, regroup, shield save) with tells, two fights with 2 fixes, daily draw, daily board, new gates | Judges: one fight type gets old; coach's call needs real choices | Done 2026-12-21: gates + content tests (see SPRINT_LOG) |
| 7d | ✅ (cycle 4: pace + crash-time gate, tier 1 < 6 s, others ≤ 7.5 s; Straggler fall-back cut; The Dive gets a 4/5 second fix) **Pacing** | Cycle 3 review | Done 2026-12-21 (see SPRINT_LOG) |
| 7e | ✅ **Judge fixes (cycle 4)**: code diff on BUILD PASSED + THE CALL, Bait/Straggler/Save reworks, declutter, opaque card, coach rule, day stats on the board, soft timer, session ≤ 75 s | Cycle 3 judge | Done 2026-12-21: 42 tests + gates (see SPRINT_LOG) |

## Next cycle (5)

| # | Item | Why | Exit check |
|---|------|-----|------------|
| 14 | **Booth throughput layer**: two-station duel on one screen (split arena, same fight, first BUILD PASSED wins) **or** a QR crowd poll (the queue votes the call on their phones before the player runs) | One player at a time leaves the queue idle; the crowd needs a stake | Two players finish a duel on one screen; or 10 phone votes show on the paused screen (offline fallback: none) |
| 15 | **Junie-authored fight 07**: have JetBrains Junie write a new fight file from the template + gates; keep the transcript | Shows the IDE agent in the build story (judging) | `verify-fights` passes with fight-07; transcript in docs |
| 16 | **Qodana** run on `` in CI, zero new issues | JetBrains tooling story; code quality | Qodana report committed, 0 critical |
| 17 | **Video** (see 12): 60-90 s, crash → ◆ → diff on BUILD PASSED within 20 s | Submission requirement | Video file + YouTube link |

| 7 | **Clarity pass from cold testers** (script: `docs/agile/PLAYTEST.md`): fix whatever stopped people in sprint 1 tests | The 10-second rule decides the booth | 4/5 non-coders fix fight 1 in < 60 s (human) |

## Sprint 3 — polish and story

| # | Item | Why | Exit check |
|---|------|-----|------------|
| 8 | **Patch-notes QR card** on results: "your patch notes" page listing the 3 fixes the player shipped | Take-home artifact; ties the IDE skin to a real habit | QR opens a static page that renders the player's edits from URL params, no server |
| 9 | ✅ (cycle 2: operator sets the coach's call per fight) **Pro-patch badge**: if the player found the fix that a pro coach picked (marked per fight), show a badge | Esports flavour without using any real game's content | Badge shows on the intended edit only |
| 10 | **Art pass**: unit motion trails, hit sparks, death pops, stronger slow-mo framing; still abstract shapes only | Spectators read the screen from 3 m away | Frame review at 1/3 scale: every unit role identifiable |
| 11 | **Audio pass**: Web Audio set (tap, run, crash, pass, fail, slow-mo whoosh), mute toggle | Booth energy; nothing to license | No clipping; mute persists |
| 12 | **Demo video** (60–90 s) recorded headlessly like Final Blow's recorder | Submission requirement | Video shows crash → breakpoint → fix → BUILD PASSED within 20 s |
| 13 | **Accessibility**: colour-blind check for blue/red/amber/green, larger hit targets on small screens | Booth audiences vary | Simulated deuteranopia frames still readable |

## Rules that do not change
- Abstract units and an original arena only: no champions, ability kits, maps or names from any Riot game; no Cloud9 or JetBrains logos or UI assets.
- One decision change per run. Every shipped fight must pass the solver gate.
