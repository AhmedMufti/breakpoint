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

## Round 4 (Dec 23): readable at a glance
Round 3 review: cold player clarity 7, want-to-play 7; judge ~15%. Fixes:
- Rings are laid a short swoop under each drawing's OWN glide path (measured in an 8 s probe flight at makeBody), so the hint "swoop into the ring" never sends a glider into a crash. Ring magnet tightened, so reaching a ring takes a dive. Lab: gliders plain median Cloud 7, skilled Cloud 8, 48 skilled Cloud 9s vs 0 plain; bouncers Cloud 6 either way, skilled reach 8+ more often.
- Read card: one GLIDER <-> BOUNCER scale; the marker slides to where the drawing landed and that side lights up.
- One callout at a time, none while a CLOUD banner is up; the marker the banner is announcing is hidden; no marker under the HUD box.
- Result card: "Your BOUNCER/GLIDER flew to", distance with BOINGs and rings, rank among the same kind, one tip, QR. The sunrise line is gone.
- Bouncer is kept above the cloud tops on screen; rings never sit below 9 m (they were hidden behind the clouds).
- Sunrise: the flight that filled the bar leads the flock tagged YOU; "drawings" not "gliders".
- Draw screen: subtitle now says the rule ("Slim ones glide. Round ones bounce. Reach Cloud 9!"); sky tags stay clear of the header.

## Round 5 (Dec 23)
- The booth crew's own drawings (a slim paper wing, Cloud 8, and a lumpy potato, Cloud 6) are the gold ghost for the first glider and the first bouncer of the day, so even the first fan has something to race ("Booth crew's glider · Cloud 8", "You beat the booth crew's glider!").
- "A CLOUD9 FAN BOOTH GAME" tag on the title (words only, no logo).

## Round 6 (Dec 23): bouncers can reach Cloud 9 too
Round 5 review: judge P(top 2) about 22-28% (Idea 8, Design 7.5, Tech 7, Impact 6); cold players want-to-play 8. Biggest flaw: the title promises Cloud 9 but bouncers could not get there.
- Bouncers fall like a ball (extra weight that grows with roundness) and a dive into the clouds is a PERFECT BOING; perfect ones in a row build a combo that bounces harder and faster (callout "PERFECT BOING x3!"). Up to 5 bounces.
- Fixed a bug the new frames showed: a slow drawing diving while slower than the tailwind could nose round and fly backwards. Dives now aim by the path over the ground in that case.
- Lab (1,300 drawings, skilled bot): gliders skilled Cloud 9 16%, bouncers 4% (was 0), plain Cloud 9 0% for both. Gate passes.
- Bouncer gets its own in-flight hint ("Hold to dive at the clouds · BOING!"); collected rings burst and vanish instead of turning grey; drawings are coloured by kind (greens and blues for gliders, purples and pinks for bouncers); ghost label "To beat: Cloud n", hidden while a banner shows; ties with the crew handled; the read-screen marker swings further toward its side.

## Video tooling (Dec 23)
- tools/record.js records real gameplay headless at 30 fps (a drawn stroke, the slingshot pull, a player who knows the move, the result card): bouncer.mp4 (Cloud 7, 5 BOINGs), glider.mp4 (Cloud 9, 10 rings), sunrise.mp4.
- tools/lab-montage.js turns the flight lab into a 10 s clip: drawings ticking by on the left, every flight path over the nine sky layers on the right, live counter (100% past Cloud 2, 0 tumbles).
- tools/cut.js joins them with title cards into an 83 s draft (drawn-to-fly-draft.mp4). Still to add: the WebStorm screen recording (JetBrains proof), a voiceover or music, and ideally real people playing.
