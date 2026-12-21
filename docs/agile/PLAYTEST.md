# BREAKPOINT — cold playtest script (1 page)

**Goal:** prove the 10-second rule. A person who has never seen the game fixes fight 1 in under 60 s with no explanation. Exit check for backlog item 7: **4 of 5 non-coders**.

## Setup (2 min)
- Open `dist/breakpoint.html` by double-click (Chrome or Edge, full screen with F11). Sound on, moderate volume.
- Leave it on the title: the bot demo plays by itself. That is part of the test.
- Have a phone stopwatch and this sheet. One tester at a time; the next tester should not watch the previous one.

## What to say (exactly this, nothing more)
> "This is a game about a lost team fight. Have a go. I can't help while you play, but I'd love to hear you think out loud."

Then stay quiet. If they ask a question, answer only: *"What do you think?"* If they are stuck for 30 s with no input, say once: *"Try tapping something."* Note that you said it.

## What to time
| Mark | Start the clock | Stop |
|---|---|---|
| T1 first tap | they reach the screen | their first tap on the game |
| T2 first ◆ | debugger pauses (✖ banner ends) | they tap any ◆ |
| T3 fight 1 fixed | debugger pauses | ✔ BUILD PASSED card appears |

## What to note (tick or write a few words)
- Did they watch the bot demo before tapping? Did it help (what did they copy)?
- Did they read the loss clue (big green **+300** heal numbers) before choosing? Did they say "healer"?
- Runs used on fight 1, and which wrong options they tried.
- After **Tests failed**: did they read the reason line out loud or react to it?
- **THE CALL** flash and the **result card**: any reaction (smile, word, "oh!")? Could someone 3 m away read it?
- Anything they tapped that did nothing; anything they said was confusing (write their words).
- Did they enter initials? Did they ask to play again?

## Results table
| # | Gamer? (none/casual/core) | T1 (s) | T2 (s) | T3 fight 1 (s) | Runs f1 | Fixed f1 < 60 s? | Read clue? | Reaction at card | Played again? | Notes / quotes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | | |
| 2 | | | | | | | | | | |
| 3 | | | | | | | | | | |
| 4 | | | | | | | | | | |
| 5 | | | | | | | | | | |

**Pass:** at least 4 rows with "Fixed f1 < 60 s" = yes. Anything that stopped 2 or more people goes to the top of the backlog (item 7).

## After the session
- Operator panel: **Shift+O** (or 5 quick taps on the top-left logo), PIN **0909**. Clear the leaderboard and booth stats before the real event.
- Copy the table into `SPRINT_LOG.md` under the current sprint.
