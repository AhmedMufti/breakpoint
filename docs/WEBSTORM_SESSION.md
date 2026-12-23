# WebStorm + Junie session (about 25 minutes, screen recorded)

This is the JetBrains part of the entry. The rules ask for the project to be built or significantly updated with a JetBrains tool, and the bonus prize asks for a write-up of that experience. So this session adds two real booth features with Junie inside WebStorm, and the recording becomes the video's JetBrains section.

## Before you start (5 min)
1. Install WebStorm. It is free for non-commercial use: on first launch choose **Non-commercial use** and sign in with a JetBrains Account.
2. In WebStorm: Settings > Plugins, make sure **Junie** is installed. Sign in to JetBrains AI if it asks (the free tier is enough for two small tasks).
3. Start screen recording: Windows `Win+Alt+R` (Xbox Game Bar), Mac `Cmd+Shift+5`. Record the whole screen.

## In the recording (about 20 min)
1. **Get the code.** File > New > Project from Version Control > the drawn-to-fly repo. Open it.
2. **Install and test.** Open the terminal, run `npm install`. Then open `package.json`, click the green run arrow next to `test`. Show the 11 green tests in the test runner.
3. **Show the flight lab.** Run `npm run lab` from the same gutter. It ends with `GATE PASS`.
4. **Junie task 1: staff hide key.** Open the Junie panel and paste:

   > Add a staff moderation key to Drawn to Fly. On the draw screen, pressing H removes the most recent drawing from today's shared sky (src/sky.js state and localStorage) and rebuilds the ambient gliders, and shows a short message "Removed the last drawing". It is for booth staff to take down an inappropriate drawing. Add a test in tests/game.test.js for it, run npm test, and keep the flight lab gate passing.

   Let Junie work. Read its plan and the diff. Run the tests again. Commit with the Git tool window (Commit: "Staff key H hides the last drawing", tick Push).
5. **Junie task 2: booth stats for staff.** Paste:

   > Add a staff stats overlay to Drawn to Fly. On the draw screen, pressing D toggles a small panel with today's numbers from src/sky.js: drawings flown, gliders vs bouncers, average cloud reached, and flights in the last hour. Keep it readable on a 1920x1080 canvas using the existing pill/card/text helpers. Add a test that the overlay toggles without errors, run npm test, then npm run build.

   Review, run, commit and push the same way.
6. **Play it once.** Right-click `index.html` > Open in > Browser. Draw something, throw it, press D, press H.
7. Stop the recording.

## After
- Send me the recording file (and any Junie chat you can export or screenshot). I'll cut the 20-30 s that go in the video and write the bonus-prize write-up from it.
- If Junie is not available on your account, do step 4 by hand with my help instead; WebStorm use alone still meets the rule.
