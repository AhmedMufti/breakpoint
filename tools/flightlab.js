#!/usr/bin/env node
/* Flight lab: throws thousands of random drawings at the physics and reports how they fly.
 * Gate (from the judges): 95% of scribbles pass Cloud 2, under 5% tumble out within ~1 s.
 * Usage: node tools/flightlab.js [count] [--json] */
'use strict';
const aero = require('../src/aero.js');
const { createRng } = require('../src/rng.js');

const KINDS = {
  potato(r) { return [blob(r, 0.25, 2 + r.int(0, 3), r.range(0.6, 1.4))]; },
  circle(r) { return [blob(r, 0.02, 0, 1)]; },
  ellipse(r) { return [blob(r, 0.04, 0, r.range(2, 5))]; },
  star(r) { const n = r.int(4, 9), pts = []; for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, rad = i % 2 ? r.range(0.3, 0.5) : 1; pts.push(P(Math.cos(a) * rad, Math.sin(a) * rad)); } return [pts]; },
  walk(r) { const pts = [P(0, 0)]; let x = 0, y = 0, a = r.range(0, 6.28); for (let i = 0; i < r.int(8, 40); i++) { a += r.range(-1.2, 1.2); x += Math.cos(a) * 0.1; y += Math.sin(a) * 0.1; pts.push(P(x, y)); } return [pts]; },
  line(r) { const a = r.range(0, Math.PI); return [[P(0, 0), P(Math.cos(a), Math.sin(a))]]; },
  zigzag(r) { const pts = [], n = r.int(3, 10), h = r.range(0.1, 1); for (let i = 0; i <= n; i++) pts.push(P(i / n, i % 2 ? h : 0)); return [pts]; },
  wave(r) { const pts = [], f = r.range(1, 5), h = r.range(0.05, 0.4); for (let i = 0; i <= 30; i++) pts.push(P(i / 30, Math.sin(i / 30 * f * 6.28) * h)); return [pts]; },
  letters(r) { const strokes = []; const n = r.int(2, 6); for (let k = 0; k < n; k++) { const ox = k * 0.6; const m = r.int(2, 5), s = [P(ox, 0)]; for (let i = 0; i < m; i++) s.push(P(ox + r.range(0, 0.5), r.range(-0.5, 0.5))); strokes.push(s); } return strokes; },
  spiral(r) { const pts = [], turns = r.range(1, 4); for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * turns * 6.28; pts.push(P(Math.cos(a) * t, Math.sin(a) * t)); } return [pts]; },
  plane(r) { return [[P(0, 0), P(1, 0.05), P(0.3, 0.4), P(0.45, 0.02), P(0.3, -0.35), P(1, 0.05)]]; },
  tiny(r) { return [[P(0, 0), P(r.range(0.01, 0.05), r.range(-0.02, 0.02))]]; },
  scribble(r) { const pts = []; for (let i = 0; i < r.int(20, 80); i++) pts.push(P(r.range(0, 1), r.range(0, 1))); return [pts]; },
  heart(r) { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * 6.28; pts.push(P(16 * Math.sin(t) ** 3 / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16)); } return [pts]; }
};
function rider(seed, body) { // simple skilled player
  // aims: dives while its current line would pass above the next ring
  return (t, st) => { if (body && body.bounce >= 0.45 && st.vy < 0) return true; // a bouncer dives straight for the clouds // dive into the cloud tops: a faster landing bounces higher
    const b = aero.nextBubble(st.x, seed, body && body.glideSlope); if (!b) return false; const dx = b.x - st.x; if (dx <= 0 || dx > 50) return false; const pred = st.y + st.vy / Math.max(1, st.vx) * dx; return pred > b.y + 1; };
}
function P(x, y) { return { x: x * 200 + 400, y: -y * 200 + 300 }; } // to screen pixels, y down
function blob(r, noise, lobes, stretch) {
  const pts = [], n = 36, ph = r.range(0, 6.28);
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    const rad = 1 + noise * Math.sin(a * lobes + ph) + noise * 0.5 * r.range(-1, 1);
    pts.push(P(Math.cos(a) * rad * stretch, Math.sin(a) * rad));
  }
  return pts;
}

function run(count) {
  const rng = createRng('flightlab');
  const names = Object.keys(KINDS);
  const per = {}; const all = []; const refused = {};
  for (let i = 0; i < count; i++) {
    const kind = names[i % names.length];
    const strokes = KINDS[kind](rng);
    const rot = rng.range(0, 6.28); // drawings come in any rotation
    const c = Math.cos(rot), s = Math.sin(rot);
    const rs = strokes.map(st => st.map(p => ({ x: 400 + (p.x - 400) * c - (p.y - 300) * s, y: 300 + (p.x - 400) * s + (p.y - 300) * c })));
    const body = aero.makeBody(rs);
    if (!body || body.error) { refused[body ? body.error : 'empty'] = (refused[body ? body.error : 'empty'] || 0) + 1; continue; }
    const f = aero.fly(body, { seed: i + 1, record: false });
    // a "thermal rider": holds while inside rising air (what a player learns to do)
    const g = aero.fly(body, { seed: i + 1, record: false, hold: rider(i + 1, body) });
    const row = { kind, d: f.distance, cloud: f.cloud, time: f.time, tumble: f.tumble, spin: f.spinHits, st: body.stats, dSkill: g.distance, cSkill: g.cloud };
    (per[kind] = per[kind] || []).push(row); all.push(row);
  }
  return { per, all, refused };
}

function pct(a, p) { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }
function summary(rows) {
  const d = rows.map(r => r.d);
  return {
    n: rows.length,
    p10: +pct(d, 0.1).toFixed(0), p50: +pct(d, 0.5).toFixed(0), p90: +pct(d, 0.9).toFixed(0), max: +Math.max(...d).toFixed(0),
    pastCloud2: +(rows.filter(r => r.cloud >= 3).length / rows.length * 100).toFixed(1),
    tumble: +(rows.filter(r => r.tumble).length / rows.length * 100).toFixed(1),
    spinny: +(rows.filter(r => r.spin > 30).length / rows.length * 100).toFixed(1),
    time50: +pct(rows.map(r => r.time), 0.5).toFixed(1),
    skill50: +pct(rows.map(r => r.dSkill), 0.5).toFixed(0),
    skillClouds: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => rows.filter(r => r.cSkill === k).length),
    clouds: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => rows.filter(r => r.cloud === k).length)
  };
}

if (require.main === module) {
  const count = +(process.argv[2] || 2600);
  const { per, all, refused } = run(count);
  const out = { all: summary(all), kinds: {} };
  for (const k in per) out.kinds[k] = summary(per[k]);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); }
  else {
    console.log('ALL', JSON.stringify(out.all)); console.log('refused', JSON.stringify(refused));
    for (const k in out.kinds) console.log(k.padEnd(9), JSON.stringify(out.kinds[k]));
    const pass = out.all.pastCloud2 >= 95 && out.all.tumble < 5;
    console.log(pass ? 'GATE PASS' : 'GATE FAIL', `(past Cloud 2: ${out.all.pastCloud2}%, tumble: ${out.all.tumble}%)`);
    process.exitCode = pass ? 0 : 1;
  }
}
module.exports = { run, summary, KINDS };
