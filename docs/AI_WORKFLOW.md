# AI-powered workflow: how Drawn to Fly was made

(Bonus prize write-up. The Junie section is filled in from the WebStorm session.)

## The loop
1. **Pick the idea with judges, before building.** A brainstorm produced about 35 booth game ideas across six angles. Fresh AI "judges", given only this hackathon's criteria, and a cold-player check scored them. Drawn to Fly won; two earlier prototypes we had built were dropped because the judges and testers found them hard to follow.
2. **Build in short rounds.** Each round: change the game, run the tests and the flight lab, render the key screens headless, then hand the screenshots to reviewers who have never seen the game: three passers-by (a parent, a 13-year-old, a journalist) and a harsh judge scoring the five criteria. Their top findings became the next round. Six rounds took the judge's estimate from about 15% to about 25% for a top-2 place.
3. **Let a test gate argue with the design.** The flight lab throws 2,600 random drawings at the physics every run. It told us long thin ovals always won (so we added bouncers), that bouncers could never reach Cloud 9 (so we added BOING combos), and that a slow dive could fly backwards (so we fixed it).

## In WebStorm with Junie
[From the session: the two tasks given to Junie, what its plan looked like, what we changed in its diff, how the tests and lab gate caught or confirmed things, and what we'd do differently.]

## What worked, what didn't
- Worked: fresh reviewers every round; screenshots instead of descriptions; a test gate that measures fun ("does every scribble get past Cloud 2?").
- Didn't: our first two ideas looked fine to us and were "average" to everyone else. Judging ideas before building saved the third.
