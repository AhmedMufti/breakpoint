'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../tools/harness.js');
const booth = require('../booth.js');
const fights = require('../fights/index.js');
const solver = require('../solver.js');

test('leaderboard: fewest runs first, then time; top 10 only; per session length; survives a reload', () => {
  const store = booth.memoryStore();
  const b = booth.createBooth(store);
  assert.strictEqual(b.rankFor(3, 40, 2), 1, 'an empty board takes anyone');
  b.addScore('aaa', 4, 30, 2);
  b.addScore('bbb', 2, 90, 2);
  const r = b.addScore('ccc', 2, 50, 2);
  b.addScore('ddd', 1, 99, 3);   // other session length: its own board
  assert.deepStrictEqual(b.board(2).map(s => s.initials), ['CCC', 'BBB', 'AAA']);
  assert.strictEqual(r.rank, 1);
  for (let i = 0; i < 12; i++) b.addScore('x' + i, 5 + i, 10, 2);
  assert.strictEqual(b.board(2).length, 10, 'top 10 kept');
  assert.strictEqual(b.rankFor(99, 1, 2), 0, 'a slow result does not qualify');
  assert.strictEqual(b.rankFor(2, 45, 2), 1, 'ties on runs are broken by time');
  const again = booth.createBooth(store);
  assert.deepStrictEqual(again.board(2).slice(0, 2).map(s => s.initials), ['CCC', 'BBB'], 'persists across reloads');
  assert.strictEqual(again.board(3)[0].initials, 'DDD');
  assert.strictEqual(booth.sanitizeInitials('kkk'), '???', 'blocked tags are hidden');
  assert.strictEqual(booth.sanitizeInitials('a!b'), 'AB');
});

test('booth stats: share of players who found the fix on their first run, counted per fight', () => {
  const b = booth.createBooth(booth.memoryStore());
  assert.deepStrictEqual(b.firstRun('fight-01'), { plays: 0, pct: 0 });
  b.recordFight('fight-01', 1, 'focus:2');
  b.recordFight('fight-01', 3, 'focus:2');
  b.recordFight('fight-01', 1, 'focus:2');
  b.recordFight('fight-02', 2, 'go:1');
  assert.deepStrictEqual(b.firstRun('fight-01'), { plays: 3, pct: 67 });
  assert.deepStrictEqual(b.firstRun('fight-02'), { plays: 1, pct: 0 });
  b.clearStats();
  assert.strictEqual(b.firstRun('fight-01').plays, 0);
});

test('operator settings: PIN, fights per session, coach pick (default = first fix, can be cleared)', () => {
  const b = booth.createBooth(booth.memoryStore());
  assert.ok(b.checkPin('0909') && !b.checkPin('1234'));
  assert.strictEqual(b.sessionFights(), 2);
  b.setSessionFights(7); assert.strictEqual(b.sessionFights(), 3, 'clamped to 1-3');
  const wins = solver.solve(fights[0]).wins;
  assert.strictEqual(b.coachPick('fight-01', wins), 'focus:2');
  b.setCoachPick('fight-01', null);
  assert.strictEqual(b.coachPick('fight-01', wins), null);
});

test('in the page: operator panel (Shift+O + PIN) sets 1 fight per session; card shows the diff and booth stat (no coach badge on a one-fix fight); initials reach the board', () => {
  const h = load(); const g = h.game, S = h.BP.screens;
  const tapBtn = id => { const btn = S.opButtons(g.view().op).find(x => x.id === id); assert.ok(btn, 'button ' + id); g.pointerDown({ x: btn.x + 5, y: btn.y + 5 }); };
  g.key('O', true);
  assert.strictEqual(g.view().op.stage, 'pin');
  ['k1', 'k2', 'ok'].forEach(tapBtn);
  assert.ok(g.view().op.bad && g.view().op.stage === 'pin', 'wrong PIN refused');
  ['k0', 'k9', 'k0', 'k9', 'ok'].forEach(tapBtn);
  assert.strictEqual(g.view().op.stage, 'menu');
  tapBtn('n1');
  tapBtn('close');
  assert.strictEqual(g.op, null);
  g.pointerDown({ x: 960, y: 500 });
  for (let i = 0; i < 2000 && g.state !== 'debug'; i++) h.step(16);
  assert.strictEqual(g.session.fights.length, 1);
  const w = g.fc.sol.wins[0];
  g.tapBreakpoint(w.decisionIndex); g.tapTile(w.option); g.tapRun();
  for (let i = 0; i < 3000 && g.state !== 'passed'; i++) h.step(16);
  const card = g.view().card;
  assert.strictEqual(card.coach, null, 'tier-1 fights have one fix: no coach badge to match');
  assert.ok(card.diff && card.diff.after, 'the card carries the fix as a code diff');
  assert.deepStrictEqual([card.before, card.runs, card.stat.plays, card.stat.pct], [0, 1, 1, 100]);
  assert.ok(card.now >= 3);
  for (let i = 0; i < 1000 && g.state !== 'results'; i++) h.step(16);
  assert.ok(g.view().results.entry, 'top 10 asks for initials');
  const up = S.initialsButtons().find(x => x.id === 'up' && x.slot === 0);
  g.pointerDown({ x: up.x + 10, y: up.y + 10 });                 // A -> B on the first letter
  assert.strictEqual(g.view().results.entry.text, 'BAA');
  ['B', 'U', 'G'].forEach(k => g.key(k)); g.key('Enter');         // a keyboard types over the letters
  const v = g.view();
  assert.strictEqual(g.state, 'board');
  assert.strictEqual(v.board.list[0].initials, 'BUG');
  assert.strictEqual(v.board.highlight, v.board.list[0].id);
  assert.deepStrictEqual(h.errors, []);
});

test('attract mode: on the title a bot fixes a fight by itself, silently, and a tap starts a real session', () => {
  const h = load(); const g = h.game;
  let sawCall = false, sawCard = false;
  for (let i = 0; i < 2600 && !sawCard; i++) {
    h.step(16);
    const dm = g.attract; if (!dm) continue;
    if (dm.state === 'call') sawCall = true;
    if (dm.state === 'passed') sawCard = true;
  }
  assert.ok(sawCall && sawCard, 'the bot ran a fix and reached BUILD PASSED');
  assert.strictEqual(g.state, 'title');
  assert.ok(g.view().attract);
  assert.strictEqual(g.booth.firstRun('fight-01').plays, 0, 'the bot does not count in booth stats');
  h.tap(960, 500);
  assert.strictEqual(g.state, 'intro');
  assert.strictEqual(g.attract, null);
  assert.deepStrictEqual(h.errors, []);
});
