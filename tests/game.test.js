'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../tools/harness.js');

function draw(h, pts) {
  const c = h.win.document.getElementById('game');
  const ev = (type, p) => c.dispatchEvent(new h.win.MouseEvent(type, { bubbles: true, clientX: p.x, clientY: p.y }));
  ev('pointerdown', pts[0]); pts.slice(1).forEach(p => ev('pointermove', p)); ev('pointerup', pts[pts.length - 1]);
}
function oval(cx, cy, rx, ry) { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; p.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }); } return p; }

test('draw -> read -> fly -> land -> joins the sky, with no errors', () => {
  const h = load(); const g = h.game;
  const before = g.sky.count;
  draw(h, oval(1400, 510, 250, 120));
  assert.ok(g.hasInk());
  g.launch(); assert.strictEqual(g.state, 'read');
  for (let t = 0; t < 40000 && g.state !== 'land'; t += 16) h.step(16);
  assert.strictEqual(g.state, 'land');
  assert.ok(g.flight.cloud >= 3, 'cloud ' + g.flight.cloud);
  assert.strictEqual(g.sky.count, before + 1);
  assert.deepStrictEqual(h.errors, []);
});

test('a stick is refused with a friendly message and stays on the draw screen', () => {
  const h = load(); const g = h.game;
  draw(h, [{ x: 1100, y: 300 }, { x: 1400, y: 500 }, { x: 1700, y: 700 }]);
  g.launch();
  assert.strictEqual(g.state, 'draw');
  assert.match(g.msg, /stick/);
});

test('holding through warm air never makes a flight shorter on average', () => {
  const aero = require('../src/aero.js'), lab = require('../tools/flightlab.js');
  const { all } = lab.run(260);
  const plain = all.reduce((a, r) => a + r.d, 0), skilled = all.reduce((a, r) => a + r.dSkill, 0);
  assert.ok(skilled >= plain, `${skilled} vs ${plain}`);
});

test('an idle pad replays a fan glider, and a tap goes back to drawing', () => {
  const h = load(); const g = h.game;
  const aero = require('../src/aero.js');
  const pts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.28; pts.push({ x: Math.cos(a) * 200, y: Math.sin(a) * 70 }); }
  const b = aero.makeBody([pts]);
  h.win.DTF.sky.add(g.sky, { outline: b.outline, cloud: 5, distance: 120 });
  for (let t = 0; t < 40000 && !g.demo; t += 16) h.step(16);   // the first-play guide waits 25 s, then the replay starts
  assert.ok(g.demo, 'demo started'); assert.strictEqual(g.state, 'fly');
  const count = g.sky.count;
  g.pointerDown({ x: 960, y: 540 });
  assert.strictEqual(g.state, 'draw'); assert.strictEqual(g.demo, false);
  assert.strictEqual(g.sky.count, count, 'a replay never adds to the sky');
  assert.deepStrictEqual(h.errors, []);
});

test('the result card carries a QR postcard that opens the same glider on a phone', () => {
  const pc = require('../src/postcard.js');
  const h = load(); const g = h.game;
  draw(h, oval(1400, 510, 200, 170));
  g.launch();
  for (let t = 0; t < 40000 && g.state !== 'land'; t += 16) h.step(16);
  assert.ok(g.qr && g.cardUrl, 'QR made');
  assert.match(g.cardUrl, /^http:\/\/localhost\/drawn-to-fly\/index\.html#p=[A-Za-z0-9_-]+$/);
  const card = pc.fromHash(g.cardUrl.slice(g.cardUrl.indexOf('#')));
  assert.strictEqual(card.cloud, g.flight.cloud);
  assert.strictEqual(card.kind, g.kind);
  // open it as a phone would
  const p = load({ url: g.cardUrl });
  p.step(100);
  assert.strictEqual(p.game.state, 'postcard');
  assert.deepStrictEqual(h.errors.concat(p.errors), []);
});

test('staff key H takes the last drawing out of today\'s sky', () => {
  const h = load(); const g = h.game;
  draw(h, oval(1400, 510, 250, 120)); g.launch();
  for (let t = 0; t < 40000 && g.state !== 'land'; t += 16) h.step(16);
  g.afterResult();
  const n = g.sky.count, len = g.sky.flights.length;
  assert.ok(n >= 1);
  h.win.dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'h' }));
  assert.strictEqual(g.sky.count, n - 1);
  assert.strictEqual(g.sky.flights.length, len - 1);
  assert.strictEqual(g.msg, 'Removed the last drawing');
  assert.deepStrictEqual(h.errors, []);
});

test('staff key D toggles the booth stats panel without errors', () => {
  const h = load(); const g = h.game;
  h.win.dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'd' }));
  assert.strictEqual(g.showStats, true);
  h.step(100);
  const st = require('../src/sky.js').stats(g.sky);
  assert.ok(st.gliders + st.bouncers <= g.sky.flights.length);
  h.win.dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'D' }));
  assert.strictEqual(g.showStats, false);
  assert.deepStrictEqual(h.errors, []);
});

test('first play shows the how-to guide; a press on the paper closes it and starts drawing', () => {
  const h = load(); const g = h.game;
  assert.strictEqual(g.guide, true);
  draw(h, oval(1400, 510, 250, 120));
  assert.strictEqual(g.guide, false);
  assert.ok(g.hasInk());
  assert.match(g.say('hold'), /mouse/);
  g.touch = true; assert.match(g.say('hold'), /Touch/);
  assert.deepStrictEqual(h.errors, []);
});

test('staff key Shift+C clears today\'s whole sky', () => {
  const h = load(); const g = h.game;
  h.win.DTF.sky.add(g.sky, { outline: [[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 0.3 }]], cloud: 4, distance: 90 });
  assert.ok(g.sky.count >= 1);
  h.win.dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'C', shiftKey: true }));
  assert.strictEqual(g.sky.count, 0); assert.strictEqual(g.sky.flights.length, 0);
  assert.deepStrictEqual(h.errors, []);
});

test('steering: asking to climb keeps it higher than asking to dive', () => {
  const aero = require('../src/aero.js');
  const pts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.28; pts.push({ x: Math.cos(a) * 200, y: Math.sin(a) * 25 }); }
  const b = aero.makeBody([pts]);
  const up = aero.createFlight(b, { seed: 3 }), down = aero.createFlight(b, { seed: 3, noRings: true });
  const up2 = aero.createFlight(b, { seed: 3, noRings: true });
  for (let i = 0; i < 360; i++) { up2.step(0.6); down.step(-0.8); }
  assert.ok(up2.st.y > down.st.y + 5, `climb ${up2.st.y} vs dive ${down.st.y}`);
});

test('the best run replays its recorded path, and Fly it again relaunches the same drawing', () => {
  const h = load(); const g = h.game; g.closeGuide();
  draw(h, oval(1400, 510, 300, 60));
  g.launch();
  for (let t = 0; t < 60000 && g.state !== 'land'; t += 16) h.step(16);
  assert.strictEqual(g.state, 'land');
  const run = g.sky.runs[g.kind];
  assert.ok(run && run.p.length > 20, 'run recorded');
  for (let t = 0; t < 1500; t += 16) h.step(16);
  g.pointerDown({ x: 700, y: 920 });   // Fly it again
  assert.strictEqual(g.state, 'read');
  for (let t = 0; t < 9000 && g.state !== 'fly'; t += 16) h.step(16);
  assert.ok(g.ghost && g.ghost.path === g.sky.runs[g.kind].p, 'races the best run');
  assert.deepStrictEqual(h.errors, []);
});

test('staff key Shift+P records a pro run that the next fan races by name', () => {
  const h = load(); const g = h.game; g.closeGuide();
  h.win.prompt = () => 'Booth Pro';
  h.win.dispatchEvent(new h.win.KeyboardEvent('keydown', { key: 'P', shiftKey: true }));
  assert.strictEqual(g.proNext, 'Booth Pro');
  draw(h, oval(1400, 510, 300, 60)); g.launch();
  for (let t = 0; t < 60000 && g.state !== 'land'; t += 16) h.step(16);
  assert.strictEqual(g.sky.pros[g.kind].name, 'Booth Pro');
  for (let t = 0; t < 1500; t += 16) h.step(16);
  g.pointerDown({ x: 700, y: 920 });   // Fly it again: now racing the pro
  for (let t = 0; t < 9000 && g.state !== 'fly'; t += 16) h.step(16);
  assert.strictEqual(g.ghost.pro, 'Booth Pro');
  assert.deepStrictEqual(h.errors, []);
});

test('drawing traits: a big spiky drawing reads as BIG and SPIKY and flies differently from a small smooth one', () => {
  const aero = require('../src/aero.js');
  const shape = (r1, r2, spk) => { const p = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * 6.283, rr = spk && i % 6 === 3 ? 1.5 : 1; p.push({ x: Math.cos(a) * r1 * rr, y: Math.sin(a) * r2 * rr }); } return [p]; };
  const big = aero.makeBody(shape(320, 65, true)), small = aero.makeBody(shape(120, 25, false));
  assert.ok(big.traits.big && big.traits.spiky, JSON.stringify(big.traits));
  assert.ok(small.traits.small && !small.traits.spiky, JSON.stringify(small.traits));
  assert.ok(big.mass > small.mass);
  const fb = aero.fly(big, { seed: 3, launch: 0.9 }), fs = aero.fly(small, { seed: 3, launch: 0.9 });
  assert.notStrictEqual(Math.round(fb.distance), Math.round(fs.distance));
});
