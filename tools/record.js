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
  const h = load(); const g = h.game; seedSky(h, g);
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
  rec.until(() => {
    const st = g.sim && g.sim.st; if (!st) return false;
    const b = aero.nextBubble(st.x, g.seed, g.body.glideSlope);
    g.holding = g.kind === 'bouncer' ? st.vy < 0 : !!(b && b.x - st.x > 0 && b.x - st.x < 50 && st.y + st.vy / Math.max(1, st.vx) * (b.x - st.x) > b.y + 1);
    return g.state !== 'fly';
  }, 30);
  g.holding = false;
  rec.hold(5.5);
  console.log(name, g.kind, 'cloud', g.flight && g.flight.cloud, 'rings', g.flight && g.flight.rings, 'bounces', g.flight && g.flight.bounces);
  rec.finish();
  return { h, g };
}
fs.mkdirSync(out, { recursive: true });
const all = !want.length;
if (all || want.includes('bouncer')) play('bouncer', 'potato');
if (all || want.includes('glider')) play('glider', 'wing');
if (all || want.includes('sunrise')) { const h = load(); const g = h.game; seedSky(h, g); const rec = recorder(h, 'sunrise'); g.startSunrise(); rec.hold(9); rec.finish(); }
