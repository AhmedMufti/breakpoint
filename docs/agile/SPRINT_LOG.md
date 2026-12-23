# Sprint log: Drawn to Fly

## Dec 22: idea selection
- Six independent brainstorm lenses produced about 35 ideas. Shortlist: Drawn to Fly, Cloud Nine Tower, Storm Nine, plus the earlier CLOUD NINE.
- Two fresh judges and a cold-viewer check: Drawn to Fly first with all three; CLOUD NINE dropped.

## Dec 22: sprint 0 and slice 1
- Physics: each drawing is read as a wing seen from the side. Lift from slimness, drag from frontal height and ink, a capped wobble from the drawn segments, a gentle assist so scribbles fly.
- Flight lab gate passes: 100% of 2,600 random drawings pass Cloud 2, 0% tumble.
- Playable slice with draw, read, fly, land and the shared sky. 9 tests pass.
- Open issues: holding through warm air adds too little; the draw screen's sky band is busy; art not locked.

## Dec 22: art and clarity passes
- Review 1 (Design 5/10): collisions, default font, lifeless glider, warm air looked like glitches, no visible shared sky.
- Pass 1: Fredoka font, faces on gliders, signposts per cloud, gold warm-air rings, Cloud 9 summit, sunrise card, idle replay of a fan's glider, rank and tip on the result card.
- Review 2 (Design 6/10): shared sky still invisible, scale confusing, stats don't teach, flights short.
- Pass 2: today's gliders drift with faces and cloud tags; today's best flies beside you as a gold ghost; HUD with 1-9 dots; stat hints (more = further, less = further) and the weakest bar pulses; taller cliff (60 m) for ~10 s median flights; layers retuned; warm air kept clear of signposts.
- Lab: 100% past Cloud 2, 0% tumble; median Cloud 4; Cloud 9 ~3% of random drawings. 10 tests pass.

## Round 3 (Dec 23): every shape has a way to win
Review of round 2 (fresh cold player 8/10 clarity, 7/10 want to play; fresh judge ~15% top 2) agreed on one flaw: the best plan was "draw a long slim oval", so "draw anything" stopped meaning anything, and the shape's effect was told, not shown.
- Round, chunky drawings now BOUNCE off the cloud tops (trampoline fling, up to 4 bounces); slim ones still glide. Diving into the clouds before a bounce makes it bigger, so bouncers have their own skill move.
- Every drawing is read as a GLIDER or a BOUNCER (read screen: GLIDE / BOUNCE / DRAG bars and "Your move" line). Each kind has its own best of the day, its own gold ghost and its own result line, so a potato competes with potatoes.
- Flight lab: round families went from Cloud 4-5 to Cloud 6; skilled bouncers reach Cloud 8+ 16 times in 784 vs 0 plain. Gate still passes (100% past Cloud 2, 0 tumble).
- Flights play at 1.5x so the longest is under 20 s at the booth; the test now checks real seconds.
- Fixes from the reviews: power ring labelled, rings hidden on the read screen, old drawing no longer shown on the pad, glider drawn in front of the cloud sea, landed glider no longer pokes out under the result card, booth bar wording ("% of the way to sunrise").
- Take-home: the result card shows a QR code. Scanning it opens the game on the fan's phone with a postcard of their own glider (cloud, kind, distance, date, "Draw your own"). The glider is packed into the link's #hash, so there is no server and nothing is stored or sent anywhere. QR library: qrcode-generator (MIT, vendored in src/vendor). Checked by decoding the rendered QR (jsQR) and by a test that opens the link in a second headless page.
