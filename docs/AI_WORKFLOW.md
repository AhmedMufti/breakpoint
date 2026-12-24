# AI-powered workflow: how Drawn to Fly was made

## The loop
1. **Pick the idea with judges, before building.** A brainstorm produced about 35 booth game ideas across six angles. Fresh AI "judges", given only this hackathon's criteria, and a cold-player check scored them. Drawn to Fly won; two earlier prototypes we had built were dropped because the judges and testers found them hard to follow.
2. **Build in short rounds.** Each round: change the game, run the tests and the flight lab, render the key screens headless, then hand the screenshots to reviewers who have never seen the game: three passers-by (a parent, a 13-year-old, a journalist) and a harsh judge scoring the five criteria. Their top findings became the next round. Six rounds took the judge's estimate from about 15% to about 25% for a top-2 place.
3. **Let a test gate argue with the design.** The flight lab throws 2,600 random drawings at the physics every run. It told us long thin ovals always won (so we added bouncers), that bouncers could never reach Cloud 9 (so we added BOING combos), and that a slow dive could fly backwards (so we fixed it).

## In WebStorm
The game was written by an AI coding agent (Claude), and its last update was made with the agent driving WebStorm 2026.3.2 itself, on screen, in a recorded session (30 seconds of it are in the video).

- **The task.** Booth staff asked for two things: a way to take down a drawing that shouldn't be in the shared sky, and a quick look at the day's numbers. In WebStorm the agent added `removeLast` and `stats` to `src/sky.js`, a staff key handler and a stats panel to `src/game.js` (H hides the last drawing, D shows drawings flown, gliders vs bouncers, average cloud, best distance and flights in the last hour), and two tests.
- **Checked inside the IDE.** From WebStorm's terminal: 13 tests pass, the flight lab still says GATE PASS (100% past Cloud 2, 0% tumbles), and the single-file build is rebuilt.
- **WebStorm's code analysis caught real leftovers.** When the change went through the Commit panel, WebStorm's pre-commit analysis flagged 10 warnings. Two were real dead code from earlier rounds: unreachable lines after a `return` in the read-card caption, and an `if (false && ...)` block on the draw screen. The agent committed and pushed the feature, then removed both in a second commit, and the warnings dropped to 7 (the rest are harmless style notes).
- **Committed and pushed from WebStorm,** with the `.idea` project files, as the rules suggest.
- **Junie.** We planned to give these two tasks to Junie, but the JetBrains account had no JetBrains AI subscription, so Junie couldn't run. Everything above was done in WebStorm without it.

What we'd do differently: open the project in WebStorm from day one. Its inspections found dead code our own tests never could, because the tests only check what the game does, not what it no longer needs.

## What worked, what didn't
- Worked: fresh reviewers every round; screenshots instead of descriptions; a test gate that measures fun ("does every scribble get past Cloud 2?").
- Didn't: our first two ideas looked fine to us and were "average" to everyone else. Judging ideas before building saved the third.
