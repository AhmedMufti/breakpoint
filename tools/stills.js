#!/usr/bin/env node
/* Gallery stills of the steered race: plays the real game headless and saves PNGs at key moments.
 * Usage: node tools/stills.js <outdir> */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./harness.js');
const lab = require('./flightlab.js'), aero = require('../src/aero.js'), { createRng } = require('../src/rng.js');
const out = process.argv[2] || '/tmp/dtf-stills';
fs.mkdirSync(out, { recursive: true });
function seedSky(h, g) {
  const r = createRng('video');
  ['potato', 'heart', 'star', 'wave', 'letters', 'ellipse', 'spiral', 'walk', 'zigzag', 'heart', 'potato', 'wave', 'plane', 'circle'].forEach((k, i) => {
    const b = aero.makeBody(lab.KINDS[k](r)); if (!b || b.error) return;
    const f = aero.fly(b, { seed: i + 1, record: false });
    h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: f.cloud, distance: f.distance, kind: b.bounce >= 0.45 ? 'bouncer' : 'glider' });
  });
  g.ambient = g.makeAmbient();
}
function shape(kind) {
  const cx = 1400, cy = 500, pts = [];
  if (kind === 'potato') for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; const rad = 1 + 0.18 * Math.sin(a * 3 + 1); pts.push({ x: cx + Math.cos(a) * 250 * rad, y: cy + Math.sin(a) * 150 * rad }); }
  if (kind === 'wing') for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * 300, y: cy + Math.sin(a) * 55 * (Math.cos(a) > 0 ? 0.7 : 1) }); }
  return pts;
}
const save = (h, name) => { h.shot(path.join(out, name + '.png')); console.log('wrote', name); };
function play(kind, shots) {
  const h = load(); const g = h.game; seedSky(h, g); g.closeGuide();
  const c = h.win.document.getElementById('game'), ev = (type, p) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y }));
  h.step(600);
  const pts = shape(kind); ev('pointerdown', pts[0]); pts.slice(1).forEach(p => ev('pointermove', p)); ev('pointerup', pts[pts.length - 1]);
  h.step(300); g.launch(); h.step(1500); if (shots.read) save(h, shots.read);
  for (let t = 0; t < 4000 && g.state !== 'aim'; t += 16) h.step(16); h.step(400);
  ev('pointerdown', { x: 700, y: 500 }); for (let i = 1; i <= 15; i++) { ev('pointermove', { x: 700 - i * 16, y: 500 + i * 7 }); h.step(33); }
  h.step(300); ev('pointerup', { x: 460, y: 605 });
  let py = 540, got = {}, passT = null;
  for (let t = 0; t < 30000; t += 33) {
    const st = g.sim && g.sim.st; if (!st || g.state !== 'fly') break;
    const b = aero.nextBubble(st.x, g.seed, g.body.glideSlope), v = Math.hypot(st.vx, st.vy), gy = g.gsy || 540;
    let want;
    if (g.kind === 'bouncer') want = st.vy < 0 ? gy + 220 : gy;
    else if (b && b.x - st.x > 0 && b.x - st.x < 45) want = gy + Math.max(-200, Math.min(240, (st.y - b.y) * 40));
    else want = v < 12 ? gy + 160 : v > 17 ? gy - 110 : gy - 25;
    py += (want - py) * 0.25;
    ev('pointermove', { x: Math.min(1700, (g.gsx || 700) + 260), y: Math.max(60, Math.min(1040, py)) });
    h.step(33);
    if (shots.fly && !got.fly && g.stateT > 1.6 && g.ghost && !g.fx.passedGhost) { got.fly = 1; save(h, shots.fly); }
    if (g.fx.passedGhost && passT === null) passT = g.stateT;
    if (shots.pass && !got.pass && passT !== null && !g.banner && g.pops[0] && /YOU PASSED/.test(g.pops[0].text) && g.pops[0].t > 0.3) { got.pass = 1; save(h, shots.pass); }
    const lb = g.sim.events.filter(e => e.type === 'bounce').pop();
    if (shots.bounce && !got.bounce && lb && g.sim.st.t - lb.t > 0.1 && g.stateT > 4) { got.bounce = 1; save(h, shots.bounce); }
  }
  h.step(2500); if (shots.result) save(h, shots.result);
  console.log(kind, g.kind, 'cloud', g.flight && g.flight.cloud, 'passed', g.fx.passedGhost, h.errors.join(';'));
}
play('wing', { read: '2-read-glider', fly: '3-race-steer', pass: '4-passed', result: '6-result' });
play('potato', { bounce: '5-bouncer' });
{ // the draw screen's top drawings board with a pro run
  const h = load(); const g = h.game; seedSky(h, g); g.closeGuide();
  const b = aero.makeBody([shape('wing')]);
  const f = aero.fly(b, { seed: 5, launch: 0.9, hold: (t, st) => { const v = Math.hypot(st.vx, st.vy); return v < 12 ? -0.6 : v > 17 ? 0.4 : 0.1; } });
  const run = f.path.filter((q, i) => i % 3 === 0).map(q => [q.t, q.x, q.y, q.a]);
  h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: f.cloud, distance: f.distance, kind: 'glider', fill: '#9fd8ff', run, finished: f.finished, time: f.time, pro: 'Demo Pro' });
  g.ambient = g.makeAmbient(); h.step(2500); save(h, '1-board');
}
