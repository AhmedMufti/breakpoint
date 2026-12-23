'use strict';
const test = require('node:test');
const assert = require('node:assert');
const aero = require('../src/aero.js');
const lab = require('../tools/flightlab.js');

function oval(w, h) { const p = []; for (let i = 0; i <= 36; i++) { const t = i / 36 * Math.PI * 2; p.push({ x: 400 + Math.cos(t) * w, y: 300 + Math.sin(t) * h }); } return [p]; }

test('same drawing, same seed, same taps -> identical flight', () => {
  const b1 = aero.makeBody(oval(200, 80)), b2 = aero.makeBody(oval(200, 80));
  const hold = t => t > 1 && t < 1.6;
  const f1 = aero.fly(b1, { seed: 7, hold }), f2 = aero.fly(b2, { seed: 7, hold });
  assert.strictEqual(f1.distance, f2.distance);
  assert.strictEqual(f1.path.length, f2.path.length);
});

test('a dot and a bare stick are refused with a reason', () => {
  assert.strictEqual(aero.makeBody([[{ x: 0, y: 0 }, { x: 10, y: 3 }]]).error, 'tiny');
  assert.strictEqual(aero.makeBody([[{ x: 0, y: 0 }, { x: 300, y: 100 }]]).error, 'stick');
});

test('a slim oval out-glides a circle (shape matters, readably)', () => {
  const slim = aero.fly(aero.makeBody(oval(240, 60)), { seed: 3 });
  const round = aero.fly(aero.makeBody(oval(150, 150)), { seed: 3 });
  assert.ok(slim.distance > round.distance * 1.5, `${slim.distance} vs ${round.distance}`);
  const s1 = aero.makeBody(oval(240, 60)).stats, s2 = aero.makeBody(oval(150, 150)).stats;
  assert.ok(s1.lift > s2.lift && s1.drag < s2.drag);
});

test('drawing rotation does not change the flight much (we hold it by its long axis)', () => {
  const a = aero.fly(aero.makeBody(oval(240, 70)), { seed: 2 }).distance;
  const pts = oval(240, 70)[0].map(p => ({ x: 400 + (p.y - 300), y: 300 - (p.x - 400) }));
  const b = aero.fly(aero.makeBody([pts]), { seed: 2 }).distance;
  assert.ok(Math.abs(a - b) / a < 0.15, `${a} vs ${b}`);
});

test('flight lab gate: random scribbles pass Cloud 2 and do not tumble', () => {
  const { all } = lab.run(650);
  const s = lab.summary(all);
  assert.ok(s.pastCloud2 >= 95, 'past Cloud 2 ' + s.pastCloud2);
  assert.ok(s.tumble < 5, 'tumble ' + s.tumble);
});

test('flights end within the booth time box', () => {
  const { all } = lab.run(260);
  // in real seconds at the booth (the game plays flights at playSpeed)
  const B = aero.P.bounce, cap = (aero.P.maxTime + B.max * B.extra) / aero.P.playSpeed;
  assert.ok(all.every(r => r.time / aero.P.playSpeed <= cap + 0.01));
  assert.ok(cap <= 20, 'longest flight ' + cap + ' s');
  const s = lab.summary(all), real50 = s.time50 / aero.P.playSpeed;
  assert.ok(real50 >= 6 && real50 <= 19, 'median time ' + real50);
});
