/* BREAKPOINT - brute-force solver. Tries every single-decision edit of a fight and reports which win.
 * The game uses it at load time (hints) and verify-fights.js uses it as the authoring gate. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim || (typeof require === 'function' ? require('./sim.js') : null);

  var LIMITS = { minWins: 1, maxWins: 3 };

  function solve(fight) {
    var base = sim.run(fight, {});
    var edits = [];
    (fight.decisions || []).forEach(function (d, di) {
      d.options.forEach(function (opt, oi) {
        if (oi === (d.default || 0)) return;
        var e = {}; e[d.id] = oi;
        var r = sim.run(fight, e);
        edits.push({ decision: d.id, decisionIndex: di, option: oi, label: opt.label, at: d.at,
          win: r.winner === 'blue', reason: r.reason, endT: r.endT, margin: r.margin });
      });
    });
    var wins = edits.filter(function (e) { return e.win; });
    var problems = [];
    if (base.winner === 'blue') problems.push('default timeline wins (it must lose)');
    if (wins.length < LIMITS.minWins) problems.push('no single edit wins');
    if (wins.length > LIMITS.maxWins) problems.push(wins.length + ' winning edits (max ' + LIMITS.maxWins + ')');
    return { fight: fight.id, tier: fight.tier, base: { winner: base.winner, reason: base.reason, endT: base.endT, margin: base.margin },
      edits: edits, wins: wins, ok: problems.length === 0, problems: problems };
  }

  // How close a result is: winners keep this share of team HP (0..1). Small = nail-biter.
  function closeness(margin, winner) {
    return winner === 'blue' ? margin.blueHp : margin.redHp;
  }

  var api = { solve: solve, closeness: closeness, LIMITS: LIMITS };
  BP.solver = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
