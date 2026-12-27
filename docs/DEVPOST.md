# Devpost submission text: Drawn to Fly

(Ready to paste.)

**Name:** Drawn to Fly
**Tagline:** Draw anything, then steer it in a 25-second race to Cloud 9 against today's best drawing.
**Category:** Event Mini Game
**Demo:** https://ahmedmufti.github.io/breakpoint/  **Repo:** https://github.com/AhmedMufti/breakpoint  **Video:** https://youtu.be/FY3wX2ug4EY  **Bonus write-up:** https://github.com/AhmedMufti/breakpoint/blob/main/docs/AI_WORKFLOW.md

## Inspiration
Booth games are usually aim trainers: the crowd watches someone's reflexes for 60 seconds and walks on. We wanted a game where anyone, a kid, a parent, a pro, makes something of their own in five seconds, and the whole booth ends the day with a shared moment. Drawing is the one skill everyone has. And Cloud9's name gave us the goal: reach Cloud 9.

## What it does
- **Draw anything.** A potato, a cat, your name. The game reads the shape and places it on one scale: long and slim is a GLIDER, round and chunky is a BOUNCER. It also reads traits, shows them as chips and flies them differently: BIG drawings are heavy and keep their speed, SMALL ones are light and float, SPIKY ones turn sharp, and a shape with a TAIL flies steady and stalls less. Wind lines bend around your drawing before launch, so you see why it will fly the way it does.
- **Slingshot, then steer.** Your drawing gets googly eyes, you pull it back and let go. In flight the mouse (or your finger) steers: above your drawing it climbs, below it dives, and an arrow off its nose shows what you're asking for. Diving builds speed, climbing spends it, and a climb that's too steep stalls. Gold rings fling you up and faster; round bouncers dive into the cloud tops for a PERFECT BOING.
- **A race with a clear goal.** A bar across the top shows you, your rival and the Cloud 9 flag, with a 25-second clock. Every flight ends with one line on why it ended (time, stall, a dive into the clouds, or out of height) and what to try next, then "Fly it again" or "Draw new".
- **A real rival from the first throw.** Each kind keeps today's best run, and the next fan races that exact flight, replayed from its recorded path. Before anyone has played, you race a clearly labelled pace run. Pass your rival and the screen flashes: "YOU PASSED TODAY'S BEST!", and your run becomes the one the next fan races.
- **Race a Cloud9 pro.** Booth staff press Shift+P and type a player's name; that player's next flight is saved as the pro run, and every fan that day races it by name: "You beat [name]'s glider by 31 m!". It's the same pattern that made last year's booth winner: fans against pros, here with a real recorded run.
- **Take it home.** The result card shows a QR code. Scan it and your own drawing opens on your phone as a postcard. The drawing travels inside the link: no app, no account, no server, nothing stored.
- **Today's top drawings.** The draw screen shows the day's board in Cloud9 blue: the booth's pro run first, then the top drawings with their cloud and distance.
- **Together to the sunrise.** Every drawing joins today's shared sky on the draw screen. Every flight fills the booth's bar, and when it is full, all of the day's drawings fly into a rising sun together, the one that filled it tagged YOU.
- **Built for a booth.** One HTML file, no install, works offline on a tablet or a laptop; a how-to card speaks mouse or touch; flights last about 17 seconds; an idle replay pulls people in; staff keys record a pro run (Shift+P), play the finale (Shift+S), take down the last drawing (H), clear the day (Shift+C) and show the day's numbers (D).

## How we built it
- Plain JavaScript and canvas, no engine. The physics (`src/aero.js`) is deterministic: the same drawing and the same steering always fly the same way. Steering asks for a climb or dive angle and the drawing's own lift and drag decide how well it can fly it, so a slim wing and a potato handle differently.
- The drawing becomes a body: we measure how slim and how round it is, how much ink it has, and how it sits in the wind. Lift comes from slimness, drag from frontal height and bluntness, bounce from roundness. Each drawing's own glide path is measured in a quick probe flight, and its gold rings are laid just under that path, so "swoop into the ring" always helps.
- **The flight lab.** Because "draw anything" has to be fun for literally anything, every test run throws 2,600 random drawings in 13 families (potatoes, circles, stars, scribbles, letters, spirals, hearts...) at the real physics. The gate: 95% must get past Cloud 2 and under 5% may tumble. Today it is 100% and 0%. It also checks that skill matters for both kinds.
- 19 automated tests run the real game headless, including drawing, flying, landing, and opening the QR postcard link in a second page.
- Built with Claude (Anthropic) in WebStorm: the staff keys were added, tested and committed there, and WebStorm's code analysis caught two blocks of dead code we then removed.

## Methodology (how it solves the category's problem)
An event mini game has to be understood in seconds, playable by anyone in under a minute, and worth watching from the aisle. We iterated in short rounds, each ending with a fresh review of the game's screens against this hackathon's criteria. Those reviews drove every round: the first version let long thin shapes always win, so round drawings became bouncers with their own move and their own best of the day; text that piled up became one callout at a time; the read screen became one glider-to-bouncer scale. When cold players on laptops said the goal was unclear and one hold button felt thin, we compared three redesigns with an independent judge and built the winner: mouse steering around your drawing, a visible race against today's real best run, and a reason for every ending. Two more rounds of fresh harsh judges followed; the fixes they asked for (one set of steering words, a beatable pace run, a loud overtake, a booth pro run, a three-line guide) are all in.

## Challenges
- Making any scribble fly well without making every scribble fly the same. The flight lab found that long ovals always won; bouncing fixed it, then a second pass gave bouncers a real path to Cloud 9.
- A slow, round drawing diving slower than the tailwind could nose round and fly backwards. The lab's new bouncer bot found it; dives now aim by the path over the ground.
- Fitting a shareable keepsake into a game with no server: the postcard packs the drawing into about 90 characters of the link itself.

## Accomplishments
- Anyone gets it in the first screen: "Draw anything. Slim ones glide. Round ones bounce."
- A whole booth's day ends in one shared moment, the sunrise.
- 2,600 random drawings tested on every run.

## What we learned
Reviewers who have never seen your game are worth more than your own playtests: every round, they found the thing we had stopped seeing.

## What's next
Initials on your glider in the sky, the postcard replaying your actual flight (the physics is deterministic, so the steering fits in the link too), and a Cloud9-hosted booth leaderboard.

## Built with
JavaScript, HTML5 canvas, Web Audio, Node.js test runner, jsdom, @napi-rs/canvas, qrcode-generator, ffmpeg, WebStorm, Claude (Anthropic).
