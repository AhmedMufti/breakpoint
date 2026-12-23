# Drawn to Fly: notes for Junie

- Plain JavaScript, no framework, no build step for the game itself. Files in `src/` are loaded by `index.html` in order: rng, aero, sky, audio, vendor/qrcode, postcard, game.
- `src/aero.js` is pure and deterministic: same drawing, seed and holds give the same flight. Keep it free of DOM code.
- After any change to physics, run `npm test` and `npm run lab`; the lab gate (>=95% past Cloud 2, <5% tumble) must still pass.
- Screens are drawn on a 1920x1080 canvas in `src/game.js`. Use the existing helpers `text`, `pill`, `card`, `glider`.
- Keep words on screen short and plain; one callout at a time.
- Run `npm run build` before committing so `dist/drawn-to-fly.html` matches the source.
