# Drawn to Fly

A booth mini game for the Cloud9 x JetBrains "Sky's The Limit" hackathon (Event Mini Game).

**Draw anything. It flies as far as its shape lets it.**

1. A fan draws any shape with a finger, like a potato, a cat or their name.
2. The game reads the drawing as a wing. Long, slim shapes get lift; tall, spiky, inky ones get drag. You see LIFT, DRAG and BALANCE before launch, so every result has a visible cause.
3. The glider jumps off a cloud cliff. Hold anywhere to pull up and fly through warm-air bubbles to climb.
4. Distance is counted in sky layers, Cloud 1 to Cloud 9.
5. Every glider joins today's shared sky, and every flight adds to the booth's climb. When the crowd's flights add up, the whole sky breaks through to a sunrise.

## Run it

Open `index.html` in a browser, or the single file `dist/drawn-to-fly.html`. Touch screens and tablets work best. No server and no install are needed.

## Develop

```
npm install      # dev tools for headless tests and screenshots
npm test         # physics, game flow and the flight-lab gate
npm run lab      # flight lab: 2,600 random drawings, reports how they fly
npm run frames   # renders the key screens to PNG without a browser
npm run build    # writes dist/drawn-to-fly.html
```

### The flight lab

Every drawing must be fun to throw, so `tools/flightlab.js` throws thousands of random drawings at the physics in 13 families (potatoes, circles, stars, scribbles, letters, spirals, hearts...). The gate: at least 95% pass Cloud 2 and fewer than 5% tumble out in the first second. A simple "thermal rider" bot checks that holding through warm air helps.

## License

MIT
