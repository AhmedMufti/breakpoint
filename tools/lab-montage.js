#!/usr/bin/env node
/* The flight lab as a video clip: 2,600 random drawings in 13 families thrown at the real physics.
 * Left: the drawings tick by. Right: every flight path, drawn as it happens, over the nine sky layers.
 * Usage: node tools/lab-montage.js <outdir> */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const aero = require('../src/aero.js'), lab = require('./flightlab.js'), { createRng } = require('../src/rng.js');
const out = process.argv[2] || '/tmp/dtf-video';
for (const w of [600, 700]) GlobalFonts.registerFromPath(path.join(__dirname, '..', 'assets', 'fonts', 'fredoka-latin-' + w + '-normal.woff2'), 'Fredoka');
const W = 1920, H = 1080, FPS = 30, SEC = 10, N = 2600;
const rng = createRng('flightlab'), names = Object.keys(lab.KINDS), flights = [];
for (let i = 0; i < N; i++) {
  const kind = names[i % names.length], strokes = lab.KINDS[kind](rng), rot = rng.range(0, 6.28), c = Math.cos(rot), s = Math.sin(rot);
  const rs = strokes.map(st => st.map(p => ({ x: 400 + (p.x - 400) * c - (p.y - 300) * s, y: 300 + (p.x - 400) * s + (p.y - 300) * c })));
  const body = aero.makeBody(rs); if (!body || body.error) continue;
  const f = aero.fly(body, { seed: i + 1 });
  flights.push({ body, path: f.path, d: f.distance, cloud: f.cloud, bouncer: body.bounce >= 0.45, tumble: f.tumble });
}
const dir = path.join(out, 'frames-lab'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const cv = createCanvas(W, H), x = cv.getContext('2d');
const chart = { x: 760, y: 170, w: 1100, h: 780 }, maxD = 560, maxY = 70;
const px = d => chart.x + d / maxD * chart.w, py = y => chart.y + chart.h - y / maxY * chart.h;
const trails = createCanvas(W, H), tx = trails.getContext('2d');
function outline(ctx, body, cx, cy, size, fill) {
  const pts = []; body.outline.forEach(l => l.forEach(p => pts.push(p)));
  let ext = 0; pts.forEach(p => { ext = Math.max(ext, Math.abs(p.x), Math.abs(p.y)); });
  const k = size / 2 / Math.max(ext, 1e-3);
  ctx.strokeStyle = '#13284a'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.fillStyle = fill;
  body.outline.forEach(l => { ctx.beginPath(); l.forEach((p, i) => i ? ctx.lineTo(cx + p.x * k, cy - p.y * k) : ctx.moveTo(cx + p.x * k, cy - p.y * k)); ctx.stroke(); });
}
const frames = SEC * FPS, perFrame = Math.ceil(flights.length / (frames - 60));
let shown = 0, past2 = 0, tumbles = 0;
for (let fi = 0; fi < frames; fi++) {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#13306b'); g.addColorStop(1, '#2f7fd6'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // new flights this frame leave a faint trail
  const end = Math.min(flights.length, shown + perFrame);
  for (let i = shown; i < end; i++) {
    const f = flights[i]; tx.strokeStyle = f.bouncer ? 'rgba(200,160,255,0.10)' : 'rgba(140,240,200,0.10)'; tx.lineWidth = 2;
    tx.beginPath(); f.path.forEach((p, j) => j ? tx.lineTo(px(p.x), py(p.y)) : tx.moveTo(px(p.x), py(p.y))); tx.stroke();
    if (f.cloud >= 3) past2++; if (f.tumble) tumbles++;
  }
  shown = end;
  // sky layers
  x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(chart.x, chart.y, chart.w, chart.h);
  aero.LAYERS.forEach((d, i) => { if (!i) return; x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px(d), chart.y); x.lineTo(px(d), chart.y + chart.h); x.stroke();
    x.fillStyle = '#ffffff'; x.font = '700 30px Fredoka'; x.textAlign = 'center'; x.fillText(String(i + 1), px(d) + (px(aero.LAYERS[i + 1] || maxD) - px(d)) / 2, chart.y + 36); });
  x.drawImage(trails, 0, 0);
  // the newest few flights, bright, flying now
  for (let i = Math.max(0, shown - 6); i < shown; i++) {
    const f = flights[i], k = Math.min(f.path.length - 1, Math.floor(((fi % 20) / 20) * f.path.length));
    x.strokeStyle = f.bouncer ? '#c9a2ff' : '#8be3c3'; x.lineWidth = 4; x.beginPath(); f.path.slice(0, k + 1).forEach((p, j) => j ? x.lineTo(px(p.x), py(p.y)) : x.moveTo(px(p.x), py(p.y))); x.stroke();
  }
  // the drawings ticking by
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
    const idx = Math.max(0, shown - 30) + r * 5 + c; if (idx >= shown) continue; const f = flights[idx];
    const bx = 60 + c * 130, by = 200 + r * 125;
    x.fillStyle = 'rgba(255,250,240,0.95)'; x.beginPath(); x.roundRect(bx, by, 116, 110, 14); x.fill();
    outline(x, f.body, bx + 58, by + 48, 70, f.bouncer ? '#c3b5ff' : '#8be3c3');
    x.fillStyle = '#13284a'; x.font = '700 20px Fredoka'; x.textAlign = 'center'; x.fillText('Cloud ' + f.cloud, bx + 58, by + 100);
  }
  x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.font = '700 64px Fredoka'; x.fillText('Flight lab', 60, 110);
  x.font = '700 34px Fredoka'; x.fillStyle = '#ffd166';
  x.fillText('2,600 random drawings thrown · ' + shown.toLocaleString('en-US') + ' flew · ' + (shown ? (past2 / shown * 100).toFixed(0) : 0) + '% past Cloud 2 · ' + tumbles + ' tumbles', 760, 110);
  x.font = '600 24px Fredoka'; x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillText('(the rest were sticks and dots, which the game asks you to redraw)', 760, 148);
  x.font = '600 26px Fredoka'; x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillText('Every test run throws them all at the real physics. Green: gliders. Purple: bouncers.', 60, 1030);
  fs.writeFileSync(path.join(dir, String(fi).padStart(5, '0') + '.jpg'), cv.toBuffer('image/jpeg', 92));
}
const file = path.join(out, 'flight-lab.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', file]);
fs.rmSync(dir, { recursive: true, force: true });
console.log('wrote', file, flights.length, 'flights,', (past2 / flights.length * 100).toFixed(1) + '% past Cloud 2,', tumbles, 'tumbles');
