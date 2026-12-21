'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');
const solver = require('../solver.js');
const fights = require('../fights/index.js');

test('same fight + same edits gives an identical timeline', () => {
  for (const f of fights) {
    const edits = { [f.decisions[0].id]: 1 };
    const a = sim.run(f, edits), b = sim.run(f, edits);
    assert.strictEqual(sim.fingerprint(a), sim.fingerprint(b));
    assert.deepStrictEqual(a.frames, b.frames);
    assert.deepStrictEqual(a.events, b.events);
  }
});

test('the sim never touches Math.random or the clock', () => {
  const realRandom = Math.random, realNow = Date.now;
  Math.random = () => { throw new Error('Math.random used'); };
  Date.now = () => { throw new Error('Date.now used'); };
  try { for (const f of fights) sim.run(f, {}); } finally { Math.random = realRandom; Date.now = realNow; }
});

test('different edits really change the timeline', () => {
  const f = fights[0];
  assert.notStrictEqual(sim.fingerprint(sim.run(f, {})), sim.fingerprint(sim.run(f, { [f.decisions[0].id]: 1 })));
});

test('every default timeline loses, with a team wipe inside the time limit', () => {
  for (const f of fights) {
    const r = sim.run(f, {});
    assert.strictEqual(r.winner, 'red', f.id);
    assert.strictEqual(r.reason, 'TeamwipeError', f.id);
    assert.ok(r.endT > 5 && r.endT < 9.5, f.id + ' ends at ' + r.endT);
  }
});

test('the solver proves every fight has 1 to 3 winning single edits', () => {
  for (const f of fights) {
    const s = solver.solve(f);
    assert.ok(s.ok, f.id + ': ' + s.problems.join('; '));
    assert.ok(s.wins.length >= 1 && s.wins.length <= 3);
    for (const w of s.wins) assert.ok(w.endT < sim.MAX_T, f.id + ' win must be a wipe, not a timeout');
  }
});

test('fight 1 has the readable fix: focusing the healer wins', () => {
  const f = fights.find(x => x.id === 'fight-01');
  const d = f.decisions.find(x => x.id === 'focus');
  const healer = d.options.findIndex(o => o.label === 'Healer');
  assert.strictEqual(sim.run(f, { focus: healer }).winner, 'blue');
});

test('fights are well formed: 6 fights in 3 tiers (2 each), 2-3 decisions, at most 4 options each, ids unique', () => {
  assert.deepStrictEqual(fights.map(f => f.tier), [1, 2, 3, 2, 1, 3]);
  for (const f of fights) {
    assert.strictEqual(f.units.filter(u => u.team === 'blue').length, 5);
    assert.strictEqual(f.units.filter(u => u.team === 'red').length, 5);
    assert.ok(f.decisions.length >= 2 && f.decisions.length <= 3, f.id);
    for (const d of f.decisions) assert.ok(d.options.length >= 2 && d.options.length <= 4, f.id + ' ' + d.id);
    assert.strictEqual(new Set(f.units.map(u => u.id)).size, 10);
  }
});

test('cross-fight gates pass: fixes are spread out, wins convincing, options distinct', () => {
  const g = solver.gates(fights);
  assert.ok(g.ok, g.problems.join('\n'));
  const firstSpot = g.solutions.filter(s => s.wins.some(w => w.decisionIndex === 0 && w.option === 1));
  assert.ok(firstSpot.length <= 1);
  for (const s of g.solutions) for (const w of s.wins) assert.ok(w.margin.blueAlive >= 3 || w.margin.blueHp >= 0.30, s.fight);
});

test('the gates catch the old exploits: same fix spot everywhere, and two options that play out the same', () => {
  const clone = f => JSON.parse(JSON.stringify(f));
  const f1 = clone(fights[0]);
  const d = f1.decisions[0];
  [d.options[1], d.options[2]] = [d.options[2], d.options[1]];   // healer back to option 2
  const f1b = clone(f1); f1b.id = 'fight-01b';
  const g = solver.gates([f1, f1b]);
  assert.ok(g.problems.some(p => /first breakpoint, first option wins in 2 fights/.test(p)), g.problems.join('\n'));
  const dup = clone(fights[1]);
  dup.decisions[0].options[2] = clone(dup.decisions[0].options[1]); dup.decisions[0].options[2].label = 'Copy';
  assert.ok(solver.solve(dup).problems.some(p => /plays out exactly like/.test(p)));
});
