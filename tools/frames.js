#!/usr/bin/env node
/* Renders the key Drawn to Fly moments to PNG without a browser.
 * Usage: node tools/frames.js [outDir=/tmp/dtf-frames] [shape=potato] */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./harness.js');
const out = process.argv[2] || '/tmp/dtf-frames';
const shape = process.argv[3] || 'potato';
fs.mkdirSync(out, { recursive: true });
const h = load();
const g = h.game;
const save = name => { h.shot(path.join(out, name + '.png')); console.log('wrote', path.join(out, name + '.png')); };
const until = (pred, maxMs) => { for (let t = 0; t < (maxMs || 30000) && !pred(); t += 16) h.step(16); };

// a few earlier flights so the shared sky isn't empty
const lab = require('./flightlab.js'), aero = require('../src/aero.js'), { createRng } = require('../src/rng.js');
const r = createRng('frames');
['potato', 'heart', 'star', 'wave', 'letters', 'ellipse', 'spiral', 'walk', 'zigzag', 'heart', 'potato', 'wave'].forEach((k, i) => {
  const b = aero.makeBody(lab.KINDS[k](r)); if (!b || b.error) return;
  const f = aero.fly(b, { seed: i + 1, record: false });
  h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: f.cloud, distance: f.distance });
});
g.ambient = g.makeAmbient();
h.step(400); save('00-draw-empty');

// draw in the pad with pointer events
function drawPath(pts) {
  const c = h.win.document.getElementById('game');
  const ev = (type, p) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y }));
  ev('pointerdown', pts[0]); pts.slice(1).forEach(p => ev('pointermove', p)); ev('pointerup', pts[pts.length - 1]);
}
const cx = 1400, cy = 510, pts = [];
if (shape === 'potato') for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; const rad = 1 + 0.18 * Math.sin(a * 3 + 1) ; pts.push({ x: cx + Math.cos(a) * 250 * rad, y: cy + Math.sin(a) * 150 * rad }); }
if (shape === 'wing') for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * 300, y: cy + Math.sin(a) * 55 * (Math.cos(a) > 0 ? 0.7 : 1) }); }
if (shape === 'cat') { /* head + ears */ for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * 180, y: cy + Math.sin(a) * 150 }); } }
drawPath(pts);
if (shape === 'cat') { drawPath([{ x: cx - 150, y: cy - 80 }, { x: cx - 120, y: cy - 230 }, { x: cx - 40, y: cy - 140 }]); drawPath([{ x: cx + 40, y: cy - 140 }, { x: cx + 120, y: cy - 230 }, { x: cx + 150, y: cy - 80 }]); }
h.step(200); save('01-drawn');
g.launch(); h.step(1400); save('02-read');
until(() => g.state === 'aim'); h.step(300); save('03-aim-hint');
g.pointerDown({ x: 700, y: 500 }); g.pointerMove({ x: 470, y: 600 }); h.step(200); save('04-aim-pulled');
g.pointerUp({ x: 470, y: 600 }); h.step(120); save('05-launch');
// a player who aims at rings
let bounceShot = false, ringShot = false, bannerShot = false, flyShot = false;
until(() => {
  const st = g.sim.st, b = aero.nextBubble(st.x, g.seed, g.body.glideSlope);
  g.holding = (g.kind === 'bouncer' && st.y < 14 && st.vy < 0) || !!(b && b.x - st.x > 0 && b.x - st.x < 50 && st.y + st.vy / Math.max(1, st.vx) * (b.x - st.x) > b.y + 1);
  const ev = g.sim.events, lb = ev.filter(e => e.type === 'bounce').pop();
  if (!bounceShot && lb && g.sim.st.t - lb.t > 0.12) { bounceShot = true; h.shot(path.join(out, '14-bounce.png')); console.log('wrote 14-bounce'); }
  if (!flyShot && g.stateT > 1.5) { flyShot = true; h.shot(path.join(out, '06-flying.png')); console.log('wrote 06-flying'); }
  if (!ringShot && g.sim.events.some(e => e.type === 'ring') && g.fx.boost > 0.85) { ringShot = true; h.shot(path.join(out, '07-ring-hit.png')); console.log('wrote 07-ring-hit'); }
  if (!bannerShot && g.banner && g.banner.t > 0.3 && g.banner.n >= 3) { bannerShot = true; h.shot(path.join(out, '08-cloud-banner.png')); console.log('wrote 08-cloud-banner'); }
  return g.state !== 'fly';
});
g.holding = false; console.log('kind', g.kind, 'rings', g.flight && g.flight.rings, 'bounces', g.flight && g.flight.bounces, 'cloud', g.flight && g.flight.cloud);
h.step(300); save('09-landing-poof');
h.step(1500); save('10-result');
g.reset(); h.step(300); save('11-draw-again');
if (h.errors.length) { console.error(h.errors.join('\n')); process.exitCode = 1; }
// the booth's sunrise finale (staff shortcut Shift+S), and the draw screen with YOU tag
g.afterResult && (g.mineAt = true, g.mineUntil = g.t + 8, g.ambient = g.makeAmbient());
h.step(200); save('12-draw-you-tag');
g.startSunrise(); h.step(4500); save('13-sunrise');
// what a fan sees after scanning the QR on the result card (frame 10)
if (g.cardUrl) { const p = load({ url: g.cardUrl }); p.step(600); p.shot(path.join(out, '15-postcard.png')); console.log('wrote 15-postcard'); }
