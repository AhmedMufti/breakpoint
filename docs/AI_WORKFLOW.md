# How Drawn to Fly was built

Drawn to Fly was built with Claude (Anthropic) as the AI coding assistant, working in WebStorm.

## In WebStorm
- **Booth staff features.** H takes down the last drawing from the shared sky, and D shows the day's numbers (drawings flown, gliders vs bouncers, average cloud, best distance, flights in the last hour). Both were added in WebStorm with two new tests.
- **Tested in the IDE.** 13 tests pass, and the flight lab, which throws 2,600 random drawings at the physics, passes its gate (100% past Cloud 2, 0% tumbles).
- **Code analysis.** WebStorm's pre-commit checks flagged two blocks of dead code, which we removed in a follow-up commit.
- **Committed and pushed from WebStorm,** with the `.idea` project files.

## What helped most
A test that measures fun: the flight lab told us long thin shapes always won, so round drawings became bouncers with their own way to reach Cloud 9.
