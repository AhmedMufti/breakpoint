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
if (shape === 'cat') { /* head + ears */ for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * 180, y: cy + Math.sin(a) * 150 }); } }
drawPath(pts);
if (shape === 'cat') { drawPath([{ x: cx - 150, y: cy - 80 }, { x: cx - 120, y: cy - 230 }, { x: cx - 40, y: cy - 140 }]); drawPath([{ x: cx + 40, y: cy - 140 }, { x: cx + 120, y: cy - 230 }, { x: cx + 150, y: cy - 80 }]); }
h.step(200); save('01-drawn');
g.launch(); h.step(900); save('02-read');
until(() => g.state === 'fly'); h.step(1200); save('03-flying');
// hold through warm air if there is one
let popped = false;
until(() => { const st = g.sim.st, b = aero.nextBubble(st.x, g.seed); g.holding = !!(b && b.y > st.y + 1 && b.x - st.x < 30 && b.x - st.x > -3); if (g.pops.length && !popped) { popped = true; return true; } return g.state !== 'fly'; });
h.step(250); save('04-cloud-pop');
until(() => g.state === 'land'); h.step(1800); save('05-result');
g.reset(); h.step(300); save('06-draw-again');
if (h.errors.length) { console.error(h.errors.join('\n')); process.exitCode = 1; }
