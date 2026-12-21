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
