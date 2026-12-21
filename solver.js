/* BREAKPOINT - brute-force solver. Tries every single-decision edit of a fight and reports which win.
 * The game uses it at load time (hints) and verify-fights.js uses it as the authoring gate. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim || (typeof require === 'function' ? require('./sim.js') : null);

  var ROLE_NAME = { tank: 'Tank', fighter: 'Fighter', marksman: 'Marksman', mage: 'Mage', support: 'Healer' };

  // The moment a winning change paid off, compared with the losing timeline: an enemy down sooner, one of
  // ours still standing where they died before, or a blast that hit fewer of us. Earliest one after the edit.
  // focusId (optional, an option's freezeUnit): only that unit's survival or death counts as the payoff.
  function moment(base, cur, after, focusId) {
    var best = null;
    function consider(t, caption, unit, area) { if (t > after && (!best || t < best.t)) best = { t: t, caption: caption, unit: unit, area: area || null }; }
    function hits(run, t) {
      return run.events.filter(function (e) { return e.type === 'blast-hit' && Math.abs(e.t - t) < 1e-6 && run.units[e.to].team === 'blue'; }).length;
    }
    // pair each caster's n-th blast in both timelines (the same blast may land a little earlier or later)
    function blastsBy(run) {
      var by = {};
      run.events.forEach(function (e) { if (e.type === 'blast') (by[e.from] = by[e.from] || []).push(e); });
      return by;
    }
    var bb = blastsBy(base), cb = blastsBy(cur);
    if (!focusId) Object.keys(cb).forEach(function (from) {
      cb[from].forEach(function (e, n) {
        var b = (bb[from] || [])[n]; if (!b || Math.abs(b.t - e.t) > 0.1) return;
        var hb = hits(base, b.t), hc = hits(cur, e.t);
        if (hb >= 2 && hc < hb) consider(e.t, 'Blast dodged: it hit ' + hc + ' of us, not ' + hb, -1, { x: e.x, y: e.y, r: e.r });
      });
    });
    cur.units.forEach(function (u, k) {
      if (focusId && u.id !== focusId) return;
      var bd = base.units[k].deathT, cd = u.deathT, name = ROLE_NAME[u.role];
      if (u.team === 'red' && cd >= 0 && (bd < 0 || cd < bd - 0.05)) consider(cd, 'Their ' + name + ' down at ' + cd.toFixed(1) + 's', k);
      if (u.team === 'blue' && bd >= 0 && (cd < 0 || cd > bd + 0.3)) consider(bd, 'Our ' + name + ' still alive at ' + bd.toFixed(1) + 's', k);
    });
    return best;
  }

  // minWinAlive / minWinHp: a winning edit must keep 3+ of 5 alive OR 30%+ of team HP (wins must feel earned, not lucky).
  // A losing edit (and the default) must lose clearly: red keeps 2+ alive AND 15%+ HP.
  var LIMITS = { minWins: 1, maxWins: 3, minWinAlive: 3, minWinHp: 0.30, minLossRedAlive: 2, minLossRedHp: 0.15,
    // the loss a player watches before the pause: short for the intro tier so the booth queue keeps moving
    maxCrashT: { 1: 6.0, 2: 7.5, 3: 7.5 }, maxCodeLen: 34, minGap: 0.6 };

  // The fix as a code diff: the decision's line, the default option's code (removed) and the picked option's (added).
  function diffOf(fight, d, oi) {
    var o = d.options[oi], was = d.options[d.default || 0];
    return { file: fight.id.replace('-', '_') + '.js', line: d.line, before: was.code, after: o.code };
  }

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
      else if (di > 0 && d.at - fight.decisions[di - 1].at < LIMITS.minGap) problems.push('decision ' + d.id + ' is under ' + LIMITS.minGap + 's after the one before (the ◆ would overlap)');
      if (!(d.line > 0)) problems.push('decision ' + d.id + ' has no code line number');
      var codes = {};
      d.options.forEach(function (o) {
        if (typeof o.code !== 'string' || !o.code) problems.push(d.id + ' -> ' + o.label + ' has no code for the diff');
        else if (o.code.length > LIMITS.maxCodeLen) problems.push(d.id + ' -> ' + o.label + ' code is longer than ' + LIMITS.maxCodeLen + ' chars');
        else if (codes[o.code]) problems.push(d.id + ' -> ' + o.label + ' has the same code as ' + codes[o.code]);
        else codes[o.code] = o.label;
      });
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
        var mo = win ? moment(base, r, d.at, opt.freezeUnit) : null;
        if (win && !mo) problems.push(d.id + ' -> ' + opt.label + ' wins but has no payoff moment to freeze on');
        if (!win && !opt.failWhy) problems.push(d.id + ' -> ' + opt.label + ' loses but has no "failWhy" line');
        edits.push({ decision: d.id, decisionIndex: di, option: oi, label: opt.label, at: d.at, why: opt.why || null, failWhy: opt.failWhy || null,
          win: win, reason: r.reason, endT: r.endT, margin: r.margin, marginOk: ok,
          freeze: mo ? { t: mo.t, caption: opt.freeze || mo.caption } : null });
      });
    });
    var wins = edits.filter(function (e) { return e.win; });
    var cap = LIMITS.maxCrashT[fight.tier];
    if (cap && base.endT > cap + 1e-9) problems.push('default timeline crashes at ' + base.endT.toFixed(2) + 's (tier ' + fight.tier + ' max ' + cap + 's)');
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
    // no breakpoint + option spot may be the fix in more than 2 fights, so "always try X" never pays
    var spotFights = {};
    sols.forEach(function (s) {
      var mine = {}; s.wins.forEach(function (w) { mine[w.decisionIndex + ':' + w.option] = true; });
      Object.keys(mine).forEach(function (k) { (spotFights[k] = spotFights[k] || []).push(s.fight); });
    });
    Object.keys(spotFights).forEach(function (k) {
      if (spotFights[k].length > 2) problems.push('breakpoint ' + (+k.split(':')[0] + 1) + ', option ' + (+k.split(':')[1] + 1) +
        ' is the fix in ' + spotFights[k].length + ' fights (' + spotFights[k].join(', ') + '); max 2');
    });
    // sessions draw one fight per tier, so every tier needs at least two fights to rotate
    [1, 2, 3].forEach(function (t) {
      var n = fights.filter(function (f) { return f.tier === t; }).length;
      if (fights.length >= 6 && n < 2) problems.push('tier ' + t + ' has ' + n + ' fight(s); need 2 to rotate');
    });
    var multi = sols.filter(function (s) { return s.wins.length === 2; }).length;
    if (fights.length >= 6 && multi < 2) problems.push(multi + ' fight(s) have exactly 2 fixes; need 2 so the coach\'s call means something');
    return { solutions: sols, problems: problems, ok: problems.length === 0 };
  }

  var api = { solve: solve, gates: gates, moment: moment, diffOf: diffOf, closeness: closeness, LIMITS: LIMITS, timelineKey: timelineKey };
  BP.solver = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
