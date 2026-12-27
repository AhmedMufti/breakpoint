#!/usr/bin/env node
/* Records real gameplay clips for the submission video: runs the actual game headless, a fan's hand
 * drawn stroke by stroke, then the real flight, and writes 30 fps MP4s with ffmpeg.
 * Usage: node tools/record.js <outdir> [clip...]   clips: bouncer glider sunrise postcard */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { load } = require('./harness.js');
const lab = require('./flightlab.js'), aero = require('../src/aero.js'), { createRng } = require('../src/rng.js');
const out = process.argv[2] || '/tmp/dtf-video';
const want = process.argv.slice(3);
const FPS = 30, MS = 1000 / FPS;

function seedSky(h, g) {   // a morning's worth of earlier drawings, so the shared sky isn't empty
  const r = createRng('video');
  ['potato', 'heart', 'star', 'wave', 'letters', 'ellipse', 'spiral', 'walk', 'zigzag', 'heart', 'potato', 'wave', 'plane', 'circle'].forEach((k, i) => {
    const b = aero.makeBody(lab.KINDS[k](r)); if (!b || b.error) return;
    const f = aero.fly(b, { seed: i + 1, record: false });
    h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: f.cloud, distance: f.distance, kind: b.bounce >= 0.45 ? 'bouncer' : 'glider' });
  });
  g.sky.climb = 228;   // close to sunrise, so the finale can happen on camera
  g.ambient = g.makeAmbient();
}
function recorder(h, name) {
  const dir = path.join(out, 'frames-' + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  const cv = () => h.win.document.getElementById('game');
  return {
    frame() { h.step(MS); fs.writeFileSync(path.join(dir, String(n++).padStart(5, '0') + '.jpg'), h.jpeg()); },
    hold(sec) { for (let i = 0; i < sec * FPS; i++) this.frame(); },
    until(pred, maxSec) { for (let i = 0; i < (maxSec || 40) * FPS && !pred(); i++) this.frame(); },
    finish() {
      const file = path.join(out, name + '.mp4');
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', file]);
      fs.rmSync(dir, { recursive: true, force: true });
      console.log('wrote', file, (n / FPS).toFixed(1) + ' s');
    }, cv
  };
}
function stroke(h, rec, pts, perFrame) {   // draws like a hand: a few points per frame
  const c = rec.cv(), ev = (type, p) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y }));
  ev('pointerdown', pts[0]);
  for (let i = 1; i < pts.length; i++) { ev('pointermove', pts[i]); if (i % perFrame === 0) rec.frame(); }
  ev('pointerup', pts[pts.length - 1]); rec.frame();
}
function tapAt(h, rec, p) { const c = rec.cv(), ev = (type) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y })); ev('pointerdown'); ev('pointerup'); }
function shape(kind) {
  const cx = 1400, cy = 500, pts = [];
  if (kind === 'potato') for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; const rad = 1 + 0.18 * Math.sin(a * 3 + 1); pts.push({ x: cx + Math.cos(a) * 250 * rad, y: cy + Math.sin(a) * 150 * rad }); }
  if (kind === 'wing') for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * 300, y: cy + Math.sin(a) * 55 * (Math.cos(a) > 0 ? 0.7 : 1) }); }
  return pts;
}
// one full turn: draw, read, pull the slingshot, fly (holding like a player who knows the move), land, result
function play(name, kind) {
  const h = load(); const g = h.game; seedSky(h, g); g.closeGuide();
  const rec = recorder(h, name);
  rec.hold(1.2);
  stroke(h, rec, shape(kind), 2);
  rec.hold(0.5);
  g.launch(); rec.until(() => g.state === 'aim', 4); rec.hold(0.6);
  // pull back over half a second, hold, let go
  const c = rec.cv(), ev = (type, p) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y }));
  ev('pointerdown', { x: 700, y: 500 });
  for (let i = 1; i <= 15; i++) { ev('pointermove', { x: 700 - i * 16, y: 500 + i * 7 }); rec.frame(); }
  rec.hold(0.4); ev('pointerup', { x: 460, y: 605 });
  // steer like a player with a mouse: the pointer sits above or below the drawing on screen
  let py = 540;
  rec.until(() => {
    const st = g.sim && g.sim.st; if (!st || g.state !== 'fly') return g.state !== 'fly';
    const b = aero.nextBubble(st.x, g.seed, g.body.glideSlope), v = Math.hypot(st.vx, st.vy), gy = g.gsy || 540;
    let want;
    if (g.kind === 'bouncer') want = st.vy < 0 ? gy + 220 : gy;
    else if (b && b.x - st.x > 0 && b.x - st.x < 45) want = gy + Math.max(-200, Math.min(240, (st.y - b.y) * 40));
    else want = v < 12 ? gy + 160 : v > 17 ? gy - 110 : gy - 25;
    py += (want - py) * 0.25;
    ev('pointermove', { x: Math.min(1700, (g.gsx || 700) + 260), y: Math.max(60, Math.min(1040, py)) });
    return false;
  }, 30);
  rec.hold(5.5);
  console.log(name, g.kind, 'cloud', g.flight && g.flight.cloud, 'rings', g.flight && g.flight.rings, 'bounces', g.flight && g.flight.bounces);
  rec.finish();
  return { h, g };
}
fs.mkdirSync(out, { recursive: true });
const all = !want.length;
if (all || want.includes('bouncer')) play('bouncer', 'potato');
if (all || want.includes('glider')) play('glider', 'wing');
// the day's board with a pro run on it (booth staff save a player's run with Shift+P)
if (all || want.includes('board')) {
  const h = load(); const g = h.game; seedSky(h, g); g.closeGuide();
  const pts = shape('wing').map(p => ({ x: p.x, y: p.y })), b = aero.makeBody([pts]);
  const f = aero.fly(b, { seed: 5, launch: 0.9, hold: (t, st) => { const v = Math.hypot(st.vx, st.vy); return v < 12 ? -0.6 : v > 17 ? 0.4 : 0.1; } });
  const run = f.path.filter((q, i) => i % 3 === 0).map(q => [q.t, q.x, q.y, q.a]);
  h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: f.cloud, distance: f.distance, kind: 'glider', fill: '#9fd8ff', run, finished: f.finished, time: f.time, pro: 'Demo Pro' });
  g.ambient = g.makeAmbient();
  const rec = recorder(h, 'board'); rec.hold(4.5); rec.finish();
}
if (all || want.includes('sunrise')) { const h = load(); const g = h.game; seedSky(h, g); const rec = recorder(h, 'sunrise'); g.startSunrise(); rec.hold(9); rec.finish(); }
