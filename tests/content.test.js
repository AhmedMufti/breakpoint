'use strict';
/* Sprint 2 / cycle 3: six fights in three tiers, two fights with two fixes, daily session draw, today's board. */
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');
const solver = require('../solver.js');
const booth = require('../booth.js');
const fights = require('../fights/index.js');
const { load } = require('../tools/harness.js');
const byId = id => fights.find(f => f.id === id);
const winKeys = f => solver.solve(f).wins.map(w => w.decision + ':' + w.option).sort();

test('six fights, two per tier, each with its own kind of fix', () => {
  assert.deepStrictEqual([1, 2, 3].map(t => fights.filter(f => f.tier === t).map(f => f.id)),
    [['fight-01', 'fight-05'], ['fight-02', 'fight-04'], ['fight-03', 'fight-06']]);
  // the fix of each fight, by what it changes (target / timing / peel / bait / regroup / save)
  assert.deepStrictEqual(winKeys(byId('fight-01')), ['focus:2']);
  assert.deepStrictEqual(winKeys(byId('fight-02')), ['go:1']);
  assert.deepStrictEqual(winKeys(byId('fight-03')), ['tank:2', 'tank:3']);
  assert.deepStrictEqual(winKeys(byId('fight-04')), ['first:2']);
  assert.deepStrictEqual(winKeys(byId('fight-05')), ['spot:2']);
  assert.deepStrictEqual(winKeys(byId('fight-06')), ['mage:1', 'shield:1']);
  assert.strictEqual(new Set(fights.map(f => f.name)).size, 6);
});

test('the bait: waiting does not dodge the blast, sending the tank first does', () => {
  const f = byId('fight-04');
  const blueHits = r => r.events.filter(e => e.type === 'blast-hit' && r.units[e.to].team === 'blue' && e.from === 8).length;
  assert.ok(blueHits(sim.run(f, {})) >= 4, 'walking in together: 4+ of us hit');
  assert.ok(!f.units.find(u => u.id === 'b-mage').blastR, 'our mage has no blast here (no second blast circle)');
  assert.ok(blueHits(sim.run(f, { first: 1 })) >= 4, 'waiting 2s: still hit');
  assert.strictEqual(blueHits(sim.run(f, { first: 2 })), 1, 'tank first: only the tank');
});

test('the save: by default the shield goes on our tank; saved, it lands on our mage after the dive starts', () => {
  const f = byId('fight-06'), id = r => e => r.units[e.to].id;
  const base = sim.run(f, {}), saved = sim.run(f, { shield: 1 });
  const sb = base.events.filter(e => e.type === 'shield' && base.units[e.from].id === 'b-support');
  const ss = saved.events.filter(e => e.type === 'shield' && saved.units[e.from].id === 'b-support');
  assert.deepStrictEqual(sb.map(id(base)), ['b-tank']);
  assert.deepStrictEqual(ss.map(id(saved)), ['b-mage']);
  assert.ok(ss[0].t > 2.2, 'held until the dive');
  assert.ok(base.units.find(u => u.id === 'b-mage').deathT > 0 && saved.units.find(u => u.id === 'b-mage').deathT < 0);
});

test('the straggler: our fighter dies alone by default; grouping up wins as five; a late team call does not', () => {
  const f = byId('fight-05'), dies = (e, id) => sim.run(f, e).units.find(u => u.id === id).deathT;
  assert.ok(dies({}, 'b-fighter') > 0 && dies({}, 'b-fighter') < 1.5, 'swarmed early');
  assert.ok(dies({ spot: 2 }, 'b-fighter') > dies({}, 'b-fighter') + 0.5, 'grouped: our fighter lasts longer');
  const grouped = sim.run(f, { spot: 2 });
  assert.strictEqual(grouped.winner, 'blue'); assert.ok(grouped.margin.blueAlive >= 4);
  for (const o of [1, 2]) assert.strictEqual(sim.run(f, { team: o }).winner, 'red', 'late team option ' + o + ' still loses');
});

test('every win has a freeze moment and caption; new fights carry readable tells', () => {
  for (const f of fights) for (const w of solver.solve(f).wins) assert.ok(w.freeze && w.freeze.caption && w.freeze.t > w.at, f.id + ' ' + w.label);
  assert.deepStrictEqual(byId('fight-04').tells.map(t => t.type), ['hold']);
  assert.deepStrictEqual(byId('fight-05').tells.map(t => t.type), ['alone']);
  assert.deepStrictEqual(byId('fight-06').tells.map(t => t.type), ['aim', 'shield']);
});

test('gates: a spot that fixes 3 fights, a missing tier and too few two-fix fights are all caught', () => {
  const clone = x => JSON.parse(JSON.stringify(x));
  const set = fights.map(clone);
  set[4].tier = 2;   // tier 1 left with one fight
  let g = solver.gates(set);
  assert.ok(g.problems.some(p => /tier 1 has 1 fight/.test(p)), g.problems.join('\n'));
  const one = fights.map(clone); one[5].decisions[2].options[1].orders = [];   // the save: mage back off now does nothing
  one[5].decisions[2].options[1].failWhy = 'x';
  g = solver.gates(one);
  assert.ok(g.problems.some(p => /exactly 2 fixes/.test(p)), g.problems.join('\n'));
  const extra = clone(fights[3]); extra.id = 'fight-04b';
  g = solver.gates(fights.concat([extra, Object.assign(clone(fights[2]), { id: 'fight-03b' })]));
  assert.ok(g.problems.some(p => /option 3 is the fix in 4 fights/.test(p)), g.problems.join('\n'));
});

test('session draw: tier 1 first, then tier 2 or 3; same day = same fights; the days rotate', () => {
  const h = load(), BP = h.BP, all = BP.fights;
  const pairs = new Set(), firsts = new Set();
  for (let d = 1; d <= 28; d++) {
    const day = '2027-01-' + String(d).padStart(2, '0');
    const two = BP.drawFights(all, 2, day), three = BP.drawFights(all, 3, day);
    assert.strictEqual(two.map(f => f.id).join(), BP.drawFights(all, 2, day).map(f => f.id).join(), 'deterministic');
    assert.strictEqual(two[0].tier, 1); assert.ok(two[1].tier >= 2);
    assert.strictEqual(three.map(f => f.tier).join(), '1,2,3');
    assert.strictEqual(BP.drawFights(all, 1, day)[0].tier, 1);
    pairs.add(two.map(f => f.id).join('+')); firsts.add(two[1].id);
  }
  assert.ok(pairs.size >= 6, 'many pairs over a month: ' + pairs.size);
  assert.strictEqual(firsts.size, 4, 'every tier-2/3 fight comes up');
  // in the page: two players on the same day get the same pair
  const store = booth.memoryStore();
  const a = BP.createGame({ store, day: '2027-01-09' }), b = BP.createGame({ store, day: '2027-01-09' });
  a.startSession(); b.startSession();
  assert.strictEqual(a.session.fights.map(f => f.id).join(), b.session.fights.map(f => f.id).join());
  assert.strictEqual(a.session.fights.map(f => f.id).join(), BP.drawFights(all, 2, '2027-01-09').map(f => f.id).join());
  const c = BP.createGame({ store, day: '2027-01-09' }); c.booth.setSessionFights(3); c.startSession();
  assert.strictEqual(c.session.fights.map(f => f.tier).join(), '1,2,3');
  assert.deepStrictEqual(h.errors, []);
});

test('attract mode cycles: each time the title comes back, the demo starts on the next fight', () => {
  const h = load(), g = h.BP.createGame({ store: booth.memoryStore(), day: '2027-01-09' });
  const seen = [];
  for (let k = 0; k < 6; k++) { g.update(0.05); seen.push(g.attract.session.fights[0].id); g.reset(); }
  assert.deepStrictEqual(seen.slice(), ['fight-01', 'fight-02', 'fight-03', 'fight-04', 'fight-05', 'fight-06']);
});

test('daily board: today resets at midnight, all-time keeps the best; both survive a reload', () => {
  const store = booth.memoryStore(), b = booth.createBooth(store);
  b.addScore('old', 1, 20, 2, '2027-01-08');
  b.addScore('aaa', 3, 40, 2, '2027-01-09');
  const r = b.addScore('bbb', 2, 60, 2, '2027-01-09');
  assert.deepStrictEqual([r.rank, r.allRank], [1, 2], 'first today, second all-time');
  assert.deepStrictEqual(b.board(2, '2027-01-09').map(s => s.initials), ['BBB', 'AAA']);
  assert.deepStrictEqual(b.board(2).map(s => s.initials), ['OLD', 'BBB', 'AAA']);
  assert.deepStrictEqual(b.board(2, '2027-01-10'), [], 'a new day starts empty');
  assert.strictEqual(b.rankFor(9, 99, 2, '2027-01-10'), 1, 'anyone tops an empty day');
  // a full all-time board still keeps today's scores, so today's board never loses entries to old days
  for (let i = 0; i < 12; i++) b.addScore('z' + i, 1, i, 2, '2027-01-08');
  b.addScore('new', 6, 99, 2, '2027-01-10');
  assert.deepStrictEqual(b.board(2, '2027-01-10').map(s => s.initials), ['NEW']);
  const again = booth.createBooth(store);
  assert.strictEqual(again.board(2).length, 10);
  assert.deepStrictEqual(again.board(2, '2027-01-10').map(s => s.initials), ['NEW']);
  assert.ok(/^\d{4}-\d\d-\d\d$/.test(booth.dayKey()));
  assert.strictEqual(booth.dayKey(new Date(2027, 0, 9, 23, 59)), '2027-01-09');
});

test('operator sees both boards: Show boards opens TODAY and ALL-TIME side by side', () => {
  const h = load(), BP = h.BP, S = BP.screens;
  const g = BP.createGame({ store: booth.memoryStore(), day: '2027-01-09' });
  g.booth.addScore('tdy', 2, 30, 2, '2027-01-09'); g.booth.addScore('old', 1, 30, 2, '2027-01-01');
  g.key('O', true); '0909'.split('').forEach(k => g.key(k)); g.key('Enter');
  const op = g.view().op;
  assert.strictEqual(op.fights.length, 6);
  assert.ok(op.today && op.today.indexOf(' + ') > 0, 'today\'s draw is shown: ' + op.today);
  const two = op.fights.filter(f => f.wins.length === 2);
  assert.strictEqual(two.map(f => f.id).join(), 'fight-03,fight-06', 'coach can pick between two fixes');
  const btns = S.opButtons(op);
  for (const x of btns) assert.ok(x.y + x.h <= 1080 && x.x + x.w <= 1920, 'on screen: ' + x.id);
  const show = btns.find(x => x.id === 'boards'); g.pointerDown({ x: show.x + 5, y: show.y + 5 });
  const v = g.view();
  assert.strictEqual(g.state, 'board');
  assert.strictEqual(v.board.today.map(s => s.initials).join(), 'TDY');
  assert.strictEqual(v.board.all.map(s => s.initials).join(), 'OLD,TDY');
  assert.deepStrictEqual(h.errors, []);
});
