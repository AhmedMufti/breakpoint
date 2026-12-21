# BREAKPOINT: Debug the Throw

**We lost the fight. Rewind it, change one call, and watch it win.**

A booth mini game for the Cloud9 x JetBrains "Sky's The Limit" hackathon (Event Mini Game).

A short 5v5 team fight plays and your team loses. The game pauses in a debugger: breakpoints sit on the
timeline at the moments that mattered. Tap one, pick a different call, press **RUN**, and watch the replay.
If your call fixes it: **BUILD PASSED**, with the before and after and the line of "code" you changed.

- **One minute, no reading needed.** Two fights per player, about 65 seconds, with hints that keep the queue moving.
- **Every fight is proven fixable.** A solver replays every possible single change for every fight, and the build
  fails if a fight has no fix, too many fixes, a lucky-looking win, or two options that play out the same.
- **Made for a booth.** Attract mode, daily and all-time boards, "x% of the booth found this fix", a coach's call
  that staff set at the event, and a PIN-locked operator panel (Shift+O).
- **Runs offline.** One HTML page, no server, no account. `dist/breakpoint.html` is the whole game in one file.

## Run it

Open `index.html`, or double-click `dist/breakpoint.html`.

```bash
npm install
npm run verify   # proves every fight: default loses, 1-2 fixes win convincingly
npm test         # sim determinism, fights, booth flow, full sessions in a headless page
npm run build    # rebuilds dist/breakpoint.html
```

All units and the arena are original. No game assets, names or logos from any publisher are used.

## License

MIT. See [LICENSE](LICENSE).
