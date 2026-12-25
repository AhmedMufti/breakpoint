# Drawn to Fly

A booth mini game for the Cloud9 x JetBrains "Sky's The Limit" hackathon (Category 3: Event Mini Game).

**Draw anything. Slim ones glide. Round ones bounce. Reach Cloud 9!**

1. A fan draws any shape with a finger: a potato, a cat, their name.
2. The game reads the drawing and places it on one scale from GLIDER (long and slim) to BOUNCER (round and chunky). Wind lines bend around the shape before launch, so every result has a visible cause.
3. The drawing gets googly eyes and goes on a slingshot. Pull back, let go.
4. In flight you steer: mouse (or finger) above your drawing climbs, below it dives; arrow keys or W/S work too. Too steep a climb stalls.
   - Gliders: dive through the gold rings; each ring flings them up and faster.
   - Bouncers: dive into the cloud tops for a PERFECT BOING; perfect ones in a row build a combo.
5. It's a 25-second race to Cloud 9 (350 m) against today's best run of your kind, replayed exactly as it was flown. Each ending says why it ended; then Fly it again or Draw new.
6. Each kind has its own best of the day, flying as a gold ghost to race. Before anyone has flown, fans race the booth crew's own glider and bouncer.
7. The result card has a QR code. Scanning it opens a postcard of your own drawing on your phone. The drawing is packed into the link itself: no server, no account, nothing stored.
8. Every drawing joins today's shared sky on the draw screen. Every flight fills the booth's bar, and when it is full, all of the day's drawings fly into a rising sun together.

## Play it

- Online: the GitHub Pages link on the Devpost page.
- Offline: open `dist/drawn-to-fly.html` (one file, no install, no server). Touch screens and tablets work best; a mouse works too.
- Staff keys on the draw screen: `Shift+S` plays the sunrise finale, `H` takes down the last drawing, `D` shows today's numbers, `Shift+C` clears today's sky, `Shift+P` makes the next flight a named pro run that fans race all day.
- A booth running from a file can point the QR postcards at an online copy with `?card=https://.../index.html`.

## Develop

Open the folder in WebStorm (or any JetBrains IDE). Node 18+.

```
npm install      # dev tools for headless tests, screenshots and video
npm test         # physics, game flow, QR postcard round trip (18 tests)
npm run lab      # flight lab: 2,600 random drawings thrown at the physics
npm run frames   # renders the key screens to PNG without a browser
npm run build    # writes dist/drawn-to-fly.html
npm run record   # records real gameplay clips (needs ffmpeg)
```

### The flight lab

`tools/flightlab.js` throws 2,600 random drawings in 13 families (potatoes, circles, stars, scribbles, letters, spirals, hearts, planes...) at the real physics, plain and with a simple skilled-player bot. The gate: at least 95% get past Cloud 2 and fewer than 5% tumble in the first second. Today: 100% and 0%. It also checks that skill matters for both kinds: skilled play reaches Cloud 9 for about 16% of gliders and 4% of bouncers, plain play for none.

## Credits and licences

- Code: MIT (see LICENSE).
- Font: Fredoka, SIL Open Font License (`assets/fonts/OFL.txt`).
- QR codes: qrcode-generator by Kazuhiko Arase, MIT (`src/vendor/qrcode.js`).
- No third-party art, music or game assets.
