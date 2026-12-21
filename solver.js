/* BREAKPOINT - brute-force solver. Tries every single-decision edit of a fight and reports which win.
 * The game uses it at load time (hints) and verify-fights.js uses it as the authoring gate. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim || (typeof require === 'function' ? require('./sim.js') : null);

  // minWinAlive / minWinHp: a winning edit must keep 3+ of 5 alive OR 30%+ of team HP (wins must feel earned, not lucky).
  // A losing edit (and the default) must lose clearly: red keeps 2+ alive AND 15%+ HP.
  var LIMITS = { minWins: 1, maxWins: 3, minWinAlive: 3, minWinHp: 0.30, minLossRedAlive: 2, minLossRedHp: 0.15 };

  // Positions and HP only: target ids and action tags do not count as a different fight.
  function timelineKey(r) {
    return r.frames.map(function (f) { return f.map(function (u) { return u[0] + ',' + u[1] + ',' + u[2] + ',' + u[3] + ',' + u[4]; }).join(';'); }).join('|');
  }
  function convincing(m) { return m.blueAlive >= LIMITS.minWinAlive || m.blueHp >= LIMITS.minWinHp; }
  function clearLoss(m) { return m.redAlive >= LIMITS.minLossRedAlive && m.redHp >= LIMITS.minLossRedHp; }

  function solve(fight) {
    var base = sim.run(fight, {});
    var baseKey = timelineKey(base);
    var edits = [], problems = [];
    (fight.decisions || []).forEach(function (d, di) {
      if (di > 0 && d.at <= fight.decisions[di - 1].at) problems.push('decision ' + d.id + ' is out of time order');
      var seen = {}; seen[baseKey] = d.options[d.default || 0].label;
      d.options.forEach(function (opt, oi) {
        if (oi === (d.default || 0)) return;
        var e = {}; e[d.id] = oi;
        var r = sim.run(fight, e), key = timelineKey(r), win = r.winner === 'blue';
        if (seen[key]) problems.push(d.id + ': "' + opt.label + '" plays out exactly like "' + seen[key] + '"');
        seen[key] = opt.label;
        var ok = win ? convincing(r.margin) : clearLoss(r.margin);
        if (!ok) problems.push(d.id + ' -> ' + opt.label + (win ? ' wins too narrowly' : ' loses too narrowly'));
        if (win && !opt.why) problems.push(d.id + ' -> ' + opt.label + ' wins but has no "why" line');
        if (!win && !opt.failWhy) problems.push(d.id + ' -> ' + opt.label + ' loses but has no "failWhy" line');
        edits.push({ decision: d.id, decisionIndex: di, option: oi, label: opt.label, at: d.at, why: opt.why || null, failWhy: opt.failWhy || null,
          win: win, reason: r.reason, endT: r.endT, margin: r.margin, marginOk: ok });
      });
    });
    var wins = edits.filter(function (e) { return e.win; });
    if (base.winner === 'blue') problems.push('default timeline wins (it must lose)');
    else if (!clearLoss(base.margin)) problems.push('default timeline loses too narrowly');
    if (wins.length < LIMITS.minWins) problems.push('no single edit wins');
    if (wins.length > LIMITS.maxWins) problems.push(wins.length + ' winning edits (max ' + LIMITS.maxWins + ')');
    return { fight: fight.id, tier: fight.tier, base: { winner: base.winner, reason: base.reason, endT: base.endT, margin: base.margin },
      edits: edits, wins: wins, ok: problems.length === 0, problems: problems };
  }

  // How close a result is: winners keep this share of team HP (0..1). Small = nail-biter.
  function closeness(margin, winner) {
    return winner === 'blue' ? margin.blueHp : margin.redHp;
  }

  // Gates across the whole fight set, so the answer is never "always the same spot".
  function gates(fights) {
    var sols = fights.map(solve), problems = [];
    sols.forEach(function (s) { s.problems.forEach(function (p) { problems.push(s.fight + ': ' + p); }); });
    var firstSpot = sols.filter(function (s) { return s.wins.some(function (w) { return w.decisionIndex === 0 && w.option === 1; }); });
    if (firstSpot.length > 1) problems.push('first breakpoint, first option wins in ' + firstSpot.length + ' fights (' +
      firstSpot.map(function (s) { return s.fight; }).join(', ') + '); max 1');
    var spots = {};
    sols.forEach(function (s) { s.wins.forEach(function (w) { spots[w.decisionIndex + ':' + w.option] = true; }); });
    if (fights.length > 1 && Object.keys(spots).length < 2) problems.push('every fight is fixed at the same breakpoint and option');
    return { solutions: sols, problems: problems, ok: problems.length === 0 };
  }

  var api = { solve: solve, gates: gates, closeness: closeness, LIMITS: LIMITS, timelineKey: timelineKey };
  BP.solver = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
