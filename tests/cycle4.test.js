'use strict';
/* Sprint 2 / cycle 4: pace, crash-time and code-diff gates, declutter, card, booth day stats, soft timer, session cap. */
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');
const solver = require('../solver.js');
const fights = require('../fights/index.js');
const clone = x => JSON.parse(JSON.stringify(x));

test('pace: a fight played 1.5x faster keeps its result and lands its times 1.5x earlier', () => {
  const f2 = fights.find(f => f.id === 'fight-02'), fast = clone(f2); fast.pace = 1.5; delete fast.paced;
  sim.pace(fast);
  assert.ok(Math.abs(fast.decisions[1].at - f2.decisions[1].at / 1.5) < sim.DT);
  const a = sim.run(f2, {}), b = sim.run(fast, {});
  assert.strictEqual(b.winner, a.winner);
  assert.ok(Math.abs(b.endT - a.endT / 1.5) < 0.6, a.endT + ' vs ' + b.endT);
  assert.strictEqual(sim.pace(fast), fast, 'pacing twice is a no-op');
});

test('crash times: tier 1 under 6 s, tiers 2-3 at most 7.5 s, and the gate catches a slow fight', () => {
  for (const f of fights) {
    const t = sim.run(f, {}).endT;
    assert.ok(f.tier === 1 ? t < 6 : t <= 7.5, f.id + ' crashes at ' + t.toFixed(2));
  }
  const slow = clone(fights.find(f => f.id === 'fight-02')); slow.units.forEach(u => { if (u.team === 'red') u.hp = (u.hp || 800) * 1.15; });
  const s = solver.solve(slow);
  assert.ok(s.base.endT <= 7.5 || s.problems.some(p => /crashes at/.test(p)), s.problems.join('\n'));
});

test('code diff: every option has a short unique code line; the gate catches a missing one', () => {
  for (const f of fights) for (const d of f.decisions) {
    assert.ok(d.line > 0, f.id + ' ' + d.id);
    for (const o of d.options) assert.ok(o.code && o.code.length <= 34, f.id + ' ' + d.id + ' ' + o.label);
  }
  const f4 = fights.find(f => f.id === 'fight-04'), d = f4.decisions[1];
  assert.deepStrictEqual(solver.diffOf(f4, d, 2), { file: 'fight_04.js', line: 16, before: 'team.engage()', after: 'tank.engage(); team.wait(2)' });
  const bad = clone(f4); delete bad.decisions[0].options[1].code;
  assert.ok(solver.solve(bad).problems.some(p => /has no code/.test(p)));
});

// ---------- in the game (no page needed: createGame with a memory store) ----------
require('../rng.js'); require('../booth.js'); global.BP.fights = fights;
const R = require('../render.js'); require('../screens.js');
const { createGame } = require('../game.js');
const BP = global.BP;
const byId = id => fights.find(f => f.id === id);
const winOf = (g, k) => g.fc.sol.wins[k || 0];
function play(g, pick, think) {   // waits `think` seconds paused, then picks and runs; returns at the result card
  for (let i = 0; i < 3000 && g.state !== 'debug'; i++) g.update(1 / 30);
  for (let t = 0; t < think; t += 1 / 30) g.update(1 / 30);
  g.tapBreakpoint(pick.decisionIndex); g.tapTile(pick.option); g.tapRun();
  for (let i = 0; i < 3000 && g.state !== 'passed'; i++) g.update(1 / 30);
}

test('coach badge only on a fight with 2+ fixes, and only when the fix matches the coach\'s pick', () => {
  const store = BP.booth.memoryStore();
  let g = createGame({ fights: [byId('fight-06')], sessionFights: 1, store, inOrder: true });
  g.startSession(); play(g, winOf(g, 0), 1);
  assert.ok(g.view().card.coach.matched, 'first fix = default coach pick');
  g = createGame({ fights: [byId('fight-06')], sessionFights: 1, store, inOrder: true });
  g.startSession(); play(g, winOf(g, 1), 1);
  const c = g.view().card.coach; assert.ok(c && !c.matched && c.call, 'other fix: coach line, no badge');
  g = createGame({ fights: [byId('fight-01')], sessionFights: 1, store, inOrder: true });
  g.startSession(); play(g, winOf(g, 0), 1);
  assert.strictEqual(g.view().card.coach, null, 'one fix: nothing about the coach');
  assert.deepStrictEqual(g.view().card.diff, solver.diffOf(byId('fight-01'), byId('fight-01').decisions[0], 2));
});

test('soft timer: 30 s paused lights the fix ◆, 45 s opens its tiles with the right option ringed; nothing runs by itself', () => {
  const g = createGame({ fights: [byId('fight-04')], sessionFights: 1, store: BP.booth.memoryStore(), inOrder: true });
  g.startSession();
  for (let i = 0; i < 3000 && g.state !== 'debug'; i++) g.update(1 / 30);
  const w = winOf(g);
  for (let t = 0; t < 29; t += 0.05) g.update(0.05);
  assert.ok(!g.view().breakpoints[w.decisionIndex].hint, 'no hint before 30 s');
  for (let t = 0; t < 2; t += 0.05) g.update(0.05);
  assert.ok(g.view().breakpoints[w.decisionIndex].hint, 'hint at 30 s');
  for (let t = 0; t < 15; t += 0.05) g.update(0.05);
  const v = g.view();
  assert.strictEqual(g.state, 'debug'); assert.strictEqual(g.tilesFor, w.decisionIndex);
  assert.strictEqual(v.tiles.hint, w.option, 'the fix is ringed');
  assert.strictEqual(g.fc.runs, 0, 'the player still presses RUN');
});

test('session cap: a decent player (5 s per pause, one wrong run) finishes a 2-fight session in 75 s or less', () => {
  for (const day of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']) {
    const g = createGame({ sessionFights: 2, store: BP.booth.memoryStore(), day });
    g.startSession(); let wall = 0; const tick = () => { g.update(1 / 30); wall += 1 / 30; };
    for (let f = 0; f < 2; f++) {
      for (let i = 0; i < 3000 && g.state !== 'debug'; i++) tick();
      for (let t = 0; t < 5; t += 1 / 30) tick();
      if (f === 0) {   // one wrong try on the first fight
        const lose = g.fc.sol.edits.find(e => !e.win);
        g.tapBreakpoint(lose.decisionIndex); g.tapTile(lose.option); g.tapRun();
        for (let i = 0; i < 3000 && g.state !== 'debug'; i++) tick();
        for (let t = 0; t < 5; t += 1 / 30) tick();
      }
      const w = winOf(g); g.tapBreakpoint(w.decisionIndex); g.tapTile(w.option); g.tapRun();
      for (let i = 0; i < 3000 && g.state !== 'passed'; i++) tick();
      for (let i = 0; i < 3000 && g.stateT <= g.T.passedSkip + 0.4; i++) tick();
      g.pointerDown({ x: 960, y: 540 });   // tap to continue
    }
    assert.strictEqual(g.state, 'results', day);
    if (process.env.BP_TIMES) console.log(day, g.session.fights.map(f => f.id).join('+'), wall.toFixed(1));
    assert.ok(wall <= 75, day + ': ' + g.session.fights.map(f => f.id).join('+') + ' took ' + wall.toFixed(1) + ' s');
  }
});

test('booth day stats: players, first-run share and the most-found fix fill the empty board', () => {
  const store = BP.booth.memoryStore(), day = '2027-02-02';
  const g = createGame({ fights: [byId('fight-01')], sessionFights: 1, store, inOrder: true, day });
  g.startSession(); play(g, winOf(g), 1);
  for (let i = 0; i < 3000 && g.state !== 'results'; i++) g.update(1 / 30);
  g.key('Enter');   // save initials: 1 score on today's board, so 4 rows are empty
  const st = g.view().board.stats;
  assert.deepStrictEqual([st.players, st.fights, st.firstRunPct, st.topCall], [1, 1, 100, 'HIT THEIR HEALER']);
  const b = BP.booth.createBooth(store); b.clearStats();
  assert.strictEqual(b.dayStats(day).players, 0);
});

test('attract: the title panel is opaque and no HP bars are drawn behind it', () => {
  const calls = []; const ctx = new Proxy({}, { get: (_, p) => p === 'measureText' ? () => ({ width: 10 }) : (typeof p === 'string' && /fillRect|fill|stroke|fillText|arc|rect|moveTo|lineTo|beginPath|closePath|save|restore|translate|scale|rotate|setTransform|setLineDash|quadraticCurveTo|clip|ellipse|strokeText|createLinearGradient|createRadialGradient|drawImage/.test(p)) ? (...a) => { calls.push([p, a]); return { addColorStop() {} }; } : undefined, set: () => true });
  const g = createGame({ store: BP.booth.memoryStore() });
  for (let i = 0; i < 200; i++) g.update(1 / 30);
  const v = g.view(); assert.strictEqual(v.screen, 'title');
  R.draw(ctx, Object.assign(v, { scale: 1 }));
  const p = R.L.watches;   // HP bars are 20 px high rects inside the watches panel
  const bars = calls.filter(c => c[0] === 'fillRect' && c[1][0] > p.x + 60 && c[1][0] < p.x + 120 && c[1][3] === 20);
  assert.strictEqual(bars.length, 0);
});
