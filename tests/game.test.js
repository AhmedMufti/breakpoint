'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../tools/harness.js');

function until(h, pred, maxMs) { for (let t = 0; t < (maxMs || 30000) && !pred(); t += 16) h.step(16); assert.ok(pred(), 'timed out'); }

test('a whole session plays end to end in the real page: fail once, then fix all three fights', () => {
  const h = load();
  const g = h.game;
  h.tap(960, 700);
  for (let f = 0; f < 3; f++) {
    until(h, () => g.state === 'debug');
    const sol = g.fc.sol;
    if (f === 0) { // a losing change first: Tests failed, rewind, paused again
      const lose = sol.edits.find(e => !e.win);
      g.tapBreakpoint(lose.decisionIndex); g.tapTile(lose.option); g.tapRun();
      until(h, () => g.state === 'failed');
      until(h, () => g.state === 'debug');
      assert.strictEqual(g.fc.failedRuns, 1);
    }
    const win = sol.wins[0];
    g.tapBreakpoint(win.decisionIndex);
    assert.ok(g.view().tiles, 'tiles open after tapping a breakpoint');
    g.tapTile(win.option);
    assert.ok(g.view().runReady, 'Run lights up after one change');
    g.tapRun();
    assert.strictEqual(g.state, 'replay');
    until(h, () => g.state === 'passed');
  }
  until(h, () => g.state === 'results');
  const v = g.view();
  assert.deepStrictEqual([v.results.fixed, v.results.total, v.results.runs], [3, 3, 4]);
  assert.deepStrictEqual(h.errors, []);
});

test('only one change at a time: picking on a second breakpoint replaces the first', () => {
  const h = load();
  const g = h.game;
  h.tap(960, 700);
  until(h, () => g.state === 'debug');
  g.tapBreakpoint(0); g.tapTile(1);
  g.tapBreakpoint(1); g.tapTile(1);
  assert.strictEqual(g.fc.edit.decision, g.fc.fight.decisions[1].id);
  g.tapBreakpoint(1); g.tapTile(0);           // back to the default: nothing changed, Run is off
  assert.strictEqual(g.fc.edit, null);
  assert.strictEqual(g.view().runReady, false);
});

test('a failed change is spent: Run is off, the same edit cannot be picked again, guidance moves on', () => {
  const h = load();
  const g = h.game;
  h.tap(960, 700);
  until(h, () => g.state === 'debug');
  const fc = g.fc, lose = fc.sol.edits.find(e => !e.win && e.decisionIndex === 0);
  assert.strictEqual(g.view().pointer.x, h.BP.render.diamondPos(fc.fight.decisions[0]).x, 'finger starts on the first breakpoint');
  assert.strictEqual(fc.t, fc.fight.decisions[0].at, 'paused view shows the board at the breakpoint, not the end');
  g.tapBreakpoint(0); g.tapTile(lose.option); g.tapRun();
  until(h, () => g.state === 'failed');
  until(h, () => g.state === 'debug');
  const v = g.view();
  assert.strictEqual(fc.edit, null, 'the failed edit is cleared');
  assert.strictEqual(v.runReady, false, 'Run is dim, so it cannot replay the loss');
  g.tapRun(); assert.strictEqual(g.state, 'debug', 'tapping Run does nothing without a new change');
  assert.strictEqual(v.pointer.x, h.BP.render.diamondPos(fc.fight.decisions[0]).x, 'finger stays on the same breakpoint while it has untried options');
  assert.strictEqual(fc.t, fc.fight.decisions[0].at);
  g.tapBreakpoint(0); g.tapTile(lose.option);
  assert.strictEqual(fc.edit, null, 'an already-failed option cannot be picked again');
  assert.deepStrictEqual(Array.from(g.view().tiles.tried), [lose.option]);
});

test('breakpoint marks: white while pending, red cross after a fail, green tick only on BUILD PASSED', () => {
  const h = load();
  const g = h.game;
  h.tap(960, 700);
  until(h, () => g.state === 'debug');
  const fc = g.fc, lose = fc.sol.edits.find(e => !e.win && e.decisionIndex === 0), win = fc.sol.wins[0];
  g.tapBreakpoint(0); g.tapTile(lose.option);
  let bp = g.view().breakpoints[0];
  assert.ok(bp.pending && !bp.passed && !bp.failed);
  g.tapRun();
  until(h, () => g.state === 'failed');
  bp = g.view().breakpoints[0];
  assert.ok(!bp.passed && !bp.pending && bp.failed === 1, 'failed run shows no green tick');
  until(h, () => g.state === 'debug');
  g.tapBreakpoint(win.decisionIndex); g.tapTile(win.option); g.tapRun();
  until(h, () => g.state === 'replay' && fc.t > 1);
  assert.ok(!g.view().breakpoints[win.decisionIndex].passed, 'no tick while the replay is still running');
  until(h, () => g.state === 'passed');
  const v = g.view();
  assert.ok(v.breakpoints[win.decisionIndex].passed);
  assert.ok(v.banner.why && v.banner.why.length > 10, 'BUILD PASSED explains why it worked');
});

test('mashers get help and the booth still resets: 8 taps without Run light the hint, idle reset fires, drag is cleared', () => {
  const h = load();
  const g = h.game;
  h.tap(960, 700);
  until(h, () => g.state === 'debug');
  for (let i = 0; i < 8; i++) h.tap(300 + i * 40, 500);   // random taps on the arena
  const v = g.view(), hint = g.fc.sol.wins[0].decisionIndex;
  assert.ok(v.breakpoints[hint].hint, 'the fixing breakpoint glows');
  assert.strictEqual(v.pointer.x, h.BP.render.diamondPos(g.fc.fight.decisions[hint]).x);
  h.tap(700, 990);                                       // start a scrub drag and never release
  assert.strictEqual(g.dragging, true);
  h.step(61000);
  assert.strictEqual(g.state, 'title', 'idle reset back to the title');
  assert.strictEqual(g.dragging, false, 'reset clears a stuck drag');
  assert.deepStrictEqual(h.errors, []);
});

test('a failed run names why it lost, and the finger moves on only once a breakpoint is used up', () => {
  const h = load();
  const BP = h.BP, f2 = BP.fights.find(f => f.id === 'fight-02');
  const g = BP.createGame({ fights: [f2] });
  const tick = (pred) => { for (let i = 0; i < 4000 && !pred(); i++) g.update(1 / 30); assert.ok(pred(), 'timed out'); };
  g.startSession(); tick(() => g.state === 'debug');
  const d0 = f2.decisions[0];
  for (let k = 0; k < 2; k++) {   // fight 2, breakpoint 1: both non-default options lose
    const oi = d0.options.findIndex((o, i) => i !== (d0.default || 0) && !g.fc.tried[d0.id + ':' + i]);
    g.chooseOption(0, oi); g.run();
    tick(() => g.state === 'failed');
    const b = g.view().banner;
    assert.strictEqual(b.why, d0.options[oi].failWhy, 'Tests failed shows the authored reason');
    tick(() => g.state === 'debug');
    const v = g.view();
    const expect = k === 0 ? 0 : 1;
    assert.strictEqual(v.pointer.x, BP.render.diamondPos(f2.decisions[expect]).x, k === 0 ? 'stays on breakpoint 1' : 'moves to breakpoint 2 once 1 is used up');
  }
});

test('verify gate: every losing edit needs a failWhy line', () => {
  const solver = require('../solver.js'), fights = require('../fights/index.js');
  const copy = JSON.parse(JSON.stringify(fights[0]));
  copy.decisions.forEach(d => d.options.forEach(o => { delete o.failWhy; }));
  const s = solver.solve(copy);
  assert.ok(!s.ok && s.problems.some(p => /failWhy/.test(p)), 'missing failWhy is caught');
  assert.ok(solver.gates(fights).ok, 'the shipped fights all have one');
});
