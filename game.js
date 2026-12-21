/* BREAKPOINT - game flow: attract (a bot fixes a fight) -> fight plays -> crash banner -> debugger pause ->
 * pick one change -> RUN: THE CALL flashes -> 2x replay, slow-mo at the change, freeze on the moment it
 * paid off -> result card (BEFORE x/5 -> NOW y/5) or Tests failed + reason + rewind -> results, initials,
 * leaderboard. A session is 1-3 fights (operator setting). All time comes in through update(dtSeconds). */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim, solver = BP.solver, R = BP.render;

  var T = { crash: 1.9, call: 1.15, passed: 5.6, passedSkip: 1.4, failed: 2.8, failedSkip: 0.8, rewind: 0.6,
    freeze: 0.6, idleReset: 60, resultsReset: 40 };
  // Soft timer, so the booth queue keeps moving: after 30 s paused on one fight the fix's ◆ glows;
  // after 45 s its tiles open by themselves with the right option ringed.
  var SOFT = { hint: 30, reveal: 45 };
  var MASH_TAPS = 8;   // taps without a Run before the next breakpoint lights up as a hint
  var REPLAY_SPEED = 2, SLOWMO_SPEED = 0.35, SLOWMO_BEFORE = 0.3, SLOWMO_AFTER = 1.6;
  var ROLE_NAME = { tank: 'Tank', fighter: 'Fighter', marksman: 'Marksman', mage: 'Mage', support: 'Healer' };
  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function callText(d, o) { return o.call || (d.label + ' ' + o.label).toUpperCase(); }

  var momentOf = solver.moment;

  // Session draw. n = 1: one tier-1 fight. n = 2: a tier-1 fight, then a tier-2 or tier-3 fight. n = 3: tiers 1, 2, 3.
  // The pick comes from a seed made from the day, so the booth rotates daily and everyone that day plays the same
  // fights (a fair leaderboard). Fight lists without tiers 1-3 (tests, demos) fall back to the first n fights.
  function drawFights(fights, n, day) {
    var tier = function (t) { return fights.filter(function (f) { return f.tier === t; }); };
    var t1 = tier(1), t2 = tier(2), t3 = tier(3), later = t2.concat(t3);
    if (!t1.length || (n >= 2 && !later.length) || (n >= 3 && (!t2.length || !t3.length))) return fights.slice(0, n);
    var r = BP.rng.createRng('breakpoint-day|' + day);
    var pick = function (list) { return list[Math.min(list.length - 1, Math.floor(r.range(0, list.length)))]; };
    var first = pick(t1), a = pick(later), b = pick(t2), c = pick(t3);   // always draw all four: same stream every day
    if (n <= 1) return [first];
    if (n === 2) return [first, a];
    return [first, b, c];
  }   // the payoff moment lives in the solver so verify-fights can gate it

  function createGame(opts) {
    opts = opts || {};
    var allFights = opts.fights || BP.fights || [];
    var solved = {};   // solver results per fight id: solving is pure, so do it once per game
    function solveOnce(f) { return solved[f.id] || (solved[f.id] = solver.solve(f)); }
    var attractTurn = 0;   // the demo starts one fight later each time it comes back, so the booth sees them all
    function today() {
      if (typeof opts.day === 'function') return opts.day();
      return opts.day || (BP.booth ? BP.booth.dayKey() : '');
    }
    var audio = opts.audio || null, demo = !!opts.demo;
    var booth = demo ? null : (opts.booth || (BP.booth ? BP.booth.createBooth(opts.store) : null));
    var g = {
      screen: 'title', state: 'title', now: 0, idle: 0, demo: demo, booth: booth,
      session: null, fc: null, tilesFor: -1, tilesPanel: null, stateT: 0, dragging: false,
      attract: null, bot: null, botPointer: null, entry: null, lastScore: null, op: null, cornerTaps: []
    };

    function sfx(name) { if (audio && !demo) try { audio.play(name); } catch (e) { /* sound is optional */ } }

    function unitIndex(run, id) { for (var k = 0; k < run.units.length; k++) if (run.units[k].id === id) return k; return -1; }
    function highlightFor(fc, d) {
      if (!d) return [];
      if (d.units) return d.units.map(function (id) { return unitIndex(fc.base, id); }).filter(function (k) { return k >= 0; });
      if (d.unit === 'blue' || d.unit === 'red') return fc.base.units.filter(function (u) { return u.team === d.unit; }).map(function (u) { return u.i; });
      var k = unitIndex(fc.base, d.unit); return k >= 0 ? [k] : [];
    }
    function sessionLength() {
      var n = opts.sessionFights || (booth ? booth.sessionFights() : allFights.length);
      return Math.max(1, Math.min(allFights.length, n));
    }

    function startSession() {
      g.attract = null; g.bot = null; g.entry = null; g.lastScore = null;
      var n = sessionLength(), day = today();
      var fights = demo || opts.inOrder ? allFights.slice(0, n) : drawFights(allFights, n, day);
      g.session = { index: 0, runs: 0, time: 0, fixed: 0, perFight: [], day: day, fights: fights };
      startFight(0); sfx('start');
    }

    function startFight(i) {
      var fight = g.session.fights[i];
      var base = sim.run(fight, {}), sol = solveOnce(fight);
      g.fc = { fight: fight, base: base, sol: sol, edit: null, tried: {}, cur: null, t: 0,
        failedRuns: 0, runs: 0, tapped: false, pauseT: 0, revealed: false, rewindFrom: 0, lastEdit: null, lastFailed: -1, taps: 0, mashHint: false,
        moment: null, momentDone: false, freezeT: 0, card: null, coachKey: booth ? booth.coachPick(fight.id, sol.wins) : null };
      g.session.index = i;
      g.tilesFor = -1; g.botPointer = null;
      setState('intro');
    }

    function setState(s) {
      g.state = s; g.stateT = 0;
      g.screen = s === 'title' || s === 'results' || s === 'board' ? s : 'play';
    }

    function editKey(e) { return e.decision + ':' + e.option; }
    function triedOpt(fc, d, oi) { return !!fc.tried[d.id + ':' + oi]; }
    function untried(fc, di) {
      var d = fc.fight.decisions[di];
      return d.options.some(function (o, oi) { return oi !== (d.default || 0) && !triedOpt(fc, d, oi); });
    }
    // Where the guidance points: the hinted fix once hints are on; else the breakpoint that just failed while it
    // still has untried options; else the next breakpoint with untried changes.
    function hintDecision(fc) {
      return (fc.failedRuns >= 2 || fc.mashHint || fc.pauseT >= SOFT.hint) && fc.sol.wins.length ? fc.sol.wins[0].decisionIndex : -1;
    }
    function guideDecision(fc) {
      var h = hintDecision(fc); if (h >= 0) return h;
      if (fc.lastFailed >= 0 && untried(fc, fc.lastFailed)) return fc.lastFailed;
      var n = fc.fight.decisions.length, start = fc.lastFailed >= 0 ? fc.lastFailed + 1 : 0;
      for (var k = 0; k < n; k++) { var i = (start + k) % n; if (untried(fc, i)) return i; }
      return 0;
    }
    // Pausing shows the board at the guided breakpoint's moment, not the end state.
    function enterDebug() {
      var fc = g.fc; fc.cur = null; fc.t = fc.fight.decisions[guideDecision(fc)].at; fc.taps = 0; g.tilesFor = -1;
      setState('debug');
    }

    function openTiles(di) {
      var fc = g.fc, d = fc.fight.decisions[di];
      g.tilesFor = di; fc.tapped = true; fc.t = d.at; sfx('tap');
      var fr = R.frameAt(fc.base, fc.t), told = [];
      (fc.fight.tells || []).forEach(function (tl) {
        var k = unitIndex(fc.base, tl.unit); if (k < 0) return;
        told.push(k); if (fr[k].target >= 0) told.push(fr[k].target);
      });
      g.tilesPanel = R.tilePanel(fr, fc.base.units, d.options.length, highlightFor(fc, d), told);
    }

    function chooseOption(di, oi) {
      var fc = g.fc, d = fc.fight.decisions[di];
      if (oi !== (d.default || 0) && triedOpt(fc, d, oi)) { sfx('fail'); return; }   // already failed: no re-runs
      if (oi === (d.default || 0)) { if (fc.edit && fc.edit.decision === d.id) fc.edit = null; }
      else fc.edit = { decision: d.id, decisionIndex: di, option: oi, at: d.at };   // only ONE change at a time
      g.tilesFor = -1; sfx('pick');
    }

    function run() {
      var fc = g.fc; if (!fc.edit || g.state !== 'debug') return;
      var e = {}; e[fc.edit.decision] = fc.edit.option;
      fc.cur = sim.run(fc.fight, e);
      fc.t = 0; fc.runs++; g.session.runs++; fc.taps = 0;
      fc.tried[editKey(fc.edit)] = true; fc.lastEdit = fc.edit;
      var picked = fc.fight.decisions[fc.edit.decisionIndex].options[fc.edit.option];
      fc.moment = fc.cur.winner === 'blue' ? momentOf(fc.base, fc.cur, fc.edit.at, picked.freezeUnit) : null;
      if (fc.moment && picked.freeze) fc.moment.caption = picked.freeze;   // authored caption, same moment
      fc.momentDone = false; fc.freezeT = 0;
      g.tilesFor = -1;
      setState('call'); sfx('call');
    }

    function rewind() {
      if (g.state !== 'debug') return;
      g.fc.cur = null; g.fc.t = 0; g.tilesFor = -1; setState('intro'); g.fc.replayingBase = true; sfx('pick');
    }

    function passed() {
      var fc = g.fc, d = fc.fight.decisions[fc.edit.decisionIndex], o = d.options[fc.edit.option], key = editKey(fc.edit);
      var stat = booth ? booth.recordFight(fc.fight.id, fc.runs, key, g.session.day) : null;
      var coach = null;
      if (fc.coachKey && fc.sol.wins.length >= 2) {   // one fix only: there is no call to match, so no badge
        var parts = fc.coachKey.split(':'), cd = fc.fight.decisions.filter(function (x) { return x.id === parts[0]; })[0];
        var co = cd && cd.options[+parts[1]];
        if (co) coach = { call: callText(cd, co), matched: fc.coachKey === key };
      }
      fc.card = { before: fc.base.margin.blueAlive, now: fc.cur.margin.blueAlive, why: o.why || null,
        diff: solver.diffOf(fc.fight, d, fc.edit.option),
        runs: fc.runs, stat: stat && stat.plays ? stat : null, coach: coach };
      setState('passed'); sfx('cheer');
    }

    function finishFight() {
      var fc = g.fc;
      g.session.perFight.push({ id: fc.fight.id, runs: fc.runs, fixed: true, edit: fc.edit ? editKey(fc.edit) : null });
      g.session.fixed++;
      if (g.session.index + 1 < g.session.fights.length) { startFight(g.session.index + 1); return; }
      if (demo) { startSession(); return; }
      if (booth) booth.recordSession(g.session.day);
      var s = g.session, rank = booth ? booth.rankFor(s.runs, s.time, s.fights.length, s.day) : 0;
      g.entry = rank ? { letters: [0, 0, 0], slot: 0, rank: rank } : null;
      setState('results');
    }

    function speedNow(fc) {
      if (g.state !== 'replay' || !fc.edit) return 1;
      var at = fc.edit.at;
      return fc.t >= at - SLOWMO_BEFORE && fc.t <= at + SLOWMO_AFTER ? SLOWMO_SPEED : REPLAY_SPEED;
    }

    // ---------- attract: a bot fixes fights on a loop behind the title ----------
    function attractStep(dt) {
      if (!g.attract) {
        var k = attractTurn++ % Math.max(1, allFights.length);
        var order = allFights.slice(k).concat(allFights.slice(0, k));
        g.attract = createGame({ fights: order, demo: true, sessionFights: order.length });
        g.attract.startSession(); g.bot = { t: 0, step: 0 };
      }
      var dm = g.attract, b = g.bot;
      dm.update(dt); dm.idle = 0;
      if (dm.state !== 'debug') { b.t = 0; b.step = 0; dm.botPointer = null; return; }
      b.t += dt;
      var w = dm.fc.sol.wins[0], dd = dm.fc.fight.decisions[w.decisionIndex];
      if (b.step === 0) {
        dm.botPointer = R.diamondPos(dd);
        if (b.t > 1.3) { dm.tapBreakpoint(w.decisionIndex); b.step = 1; b.t = 0; }
      } else if (b.step === 1) {
        var r = R.tileRects(dd.options.length, dm.tilesPanel)[w.option];
        dm.botPointer = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
        if (b.t > 1.1) { dm.tapTile(w.option); b.step = 2; b.t = 0; }
      } else if (b.step === 2) {
        dm.botPointer = { x: R.L.run.x + R.L.run.w / 2, y: R.L.run.y + 20 };
        if (b.t > 0.9) { dm.tapRun(); b.step = 3; dm.botPointer = null; }
      }
    }

    function update(dt) {
      dt = Math.min(dt, 0.1);
      g.now += dt;
      if (g.op) return;   // the operator panel pauses the booth
      g.stateT += dt; g.idle += dt;
      var fc = g.fc;
      if (g.state === 'title') { if (!demo) attractStep(dt); return; }
      if (g.state === 'results' || g.state === 'board') { if (g.idle > T.resultsReset) reset(); return; }
      if (g.state === 'debug') g.session.time += dt;
      if (g.state === 'intro') {
        fc.t += dt * (fc.replayingBase ? REPLAY_SPEED : 1);
        if (fc.t >= fc.base.endT + 0.35) {
          fc.t = fc.base.endT;
          if (fc.replayingBase) enterDebug(); else { setState('crash'); sfx('crash'); }
          fc.replayingBase = false;
        }
      } else if (g.state === 'crash') {
        if (g.stateT >= T.crash) enterDebug();
      } else if (g.state === 'debug') {
        fc.pauseT += dt;
        if (fc.pauseT >= SOFT.reveal && !fc.revealed && fc.sol.wins.length && !demo) {   // show the answer, do not run it
          fc.revealed = true; var w = fc.sol.wins[0];
          if (!(fc.edit && fc.edit.decision === w.decision && fc.edit.option === w.option)) openTiles(w.decisionIndex);
        }
        if (g.idle > T.idleReset) reset();
      } else if (g.state === 'call') {
        if (g.stateT >= T.call) setState('replay');
      } else if (g.state === 'replay') {
        if (fc.freezeT > 0) { fc.freezeT = Math.max(0, fc.freezeT - dt); return; }
        var next = fc.t + dt * speedNow(fc);
        if (fc.moment && !fc.momentDone && next >= fc.moment.t) {   // freeze on the moment it paid off
          fc.t = fc.moment.t; fc.momentDone = true; fc.freezeT = T.freeze; sfx('freeze'); return;
        }
        fc.t = next;
        if (fc.t >= fc.cur.endT + 0.35) {
          fc.t = fc.cur.endT;
          if (fc.cur.winner === 'blue') passed();
          else { // a failed change is spent: clear it so Run cannot replay it
            fc.failedRuns++; fc.rewindFrom = fc.t; fc.lastFailed = fc.edit.decisionIndex; fc.edit = null; fc.tapped = false;
            setState('failed'); sfx('fail');
          }
        }
      } else if (g.state === 'passed') {
        if (g.stateT >= T.passed) finishFight();
      } else if (g.state === 'failed') {
        if (g.stateT >= T.failed) { // rewind animation back to the edited moment, then pause again
          var k = Math.min(1, (g.stateT - T.failed) / T.rewind);
          fc.t = fc.rewindFrom + (fc.lastEdit.at - fc.rewindFrom) * k;
          if (k >= 1) enterDebug();
        }
      }
    }

    function hitDiamond(p) {
      var fc = g.fc, best = -1, bestD = 70;
      fc.fight.decisions.forEach(function (d, i) {
        var q = R.diamondPos(d), dd = Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
        if (dd < bestD) { bestD = dd; best = i; }
      });
      return best;
    }
    function hitList(list, p) { for (var i = 0; i < list.length; i++) if (R.inRect(p, list[i])) return list[i]; return null; }

    // ---------- initials, leaderboard ----------
    function initials() { return g.entry.letters.map(function (k) { return LETTERS[k]; }).join(''); }
    function saveInitials() {
      if (!g.entry || !booth) return;
      var s = g.session;
      g.lastScore = booth.addScore(initials(), s.runs, s.time, s.fights.length, s.day);
      g.entry = null; g.boardFor = { fights: s.fights.length, day: s.day }; setState('board');
    }
    function entryButton(b) {
      if (b.id === 'done') { saveInitials(); return; }
      var e = g.entry; e.slot = b.slot;
      e.letters[b.slot] = (e.letters[b.slot] + (b.id === 'up' ? 1 : LETTERS.length - 1)) % LETTERS.length;
      sfx('tap');
    }

    // ---------- operator panel (Shift+O, or 5 quick taps on the top-left logo) ----------
    function opData() {
      if (!g.op) return null;
      var fights = allFights.map(function (f) {
        var sol = solveOnce(f), pick = booth ? booth.coachPick(f.id, sol.wins) : null;
        return { id: f.id, name: f.name, tier: f.tier, pick: pick, wins: sol.wins.map(function (w) {
          var d = f.decisions[w.decisionIndex]; return { key: w.decision + ':' + w.option, call: callText(d, d.options[w.option]) };
        }) };
      });
      return { stage: g.op.stage, entry: g.op.entry, bad: g.op.bad, note: g.op.note,
        sessionFights: booth ? booth.sessionFights() : sessionLength(), fights: fights,
        today: drawFights(allFights, sessionLength(), today()).map(function (f) { return f.name; }).join(' + ') };
    }
    function openOperator() { if (!g.op) { g.op = { stage: 'pin', entry: '', bad: false, note: '' }; g.dragging = false; } }
    function opButton(id) {
      var op = g.op;
      if (id === 'close') { g.op = null; g.idle = 0; return; }
      if (op.stage === 'pin') {
        if (/^k\d$/.test(id)) { if (op.entry.length < 6) op.entry += id.slice(1); op.bad = false; }
        else if (id === 'clr') op.entry = '';
        else if (id === 'ok') {
          if (booth && booth.checkPin(op.entry)) { op.stage = 'menu'; op.note = ''; }
          else { op.bad = true; op.entry = ''; }
        }
        return;
      }
      if (!booth) return;
      var m;
      if ((m = /^n(\d)$/.exec(id))) { booth.setSessionFights(+m[1]); op.note = 'Next session: ' + m[1] + ' fight' + (m[1] === '1' ? '' : 's'); }
      else if ((m = /^coach\|([^|]+)\|(.+)$/.exec(id))) { booth.setCoachPick(m[1], m[2] === 'none' ? null : m[2]); op.note = 'Coach\'s call saved'; }
      else if (id === 'boards') {   // both boards for the current session length, read-only
        g.op = null; g.idle = 0; g.lastScore = null; g.boardFor = { fights: booth.sessionFights(), day: today() }; setState('board'); return;
      }
      else if (id === 'clearBoard' || id === 'clearStats') {
        var what = id === 'clearBoard' ? 'leaderboards (today and all-time)' : 'booth stats';
        if (op.confirm === id) { booth[id](); op.note = 'Cleared the ' + what; op.confirm = null; }
        else { op.confirm = id; op.note = 'Tap again to clear the ' + what; }
        return;
      }
      op.confirm = null;
    }
    function key(k, shift) {
      g.idle = 0;
      if ((k === 'O' || k === 'o') && shift) { openOperator(); return; }
      if (g.op) {
        if (k === 'Escape') opButton('close');
        else if (g.op.stage === 'pin' && /^\d$/.test(k)) opButton('k' + k);
        else if (g.op.stage === 'pin' && k === 'Backspace') g.op.entry = g.op.entry.slice(0, -1);
        else if (g.op.stage === 'pin' && k === 'Enter') opButton('ok');
        return;
      }
      if (k === 'Escape') { reset(); return; }
      if (g.state === 'results' && g.entry) {
        var e = g.entry;
        if (/^[a-zA-Z]$/.test(k)) { e.letters[e.slot] = LETTERS.indexOf(k.toUpperCase()); e.slot = Math.min(2, e.slot + 1); }
        else if (k === 'Backspace') e.slot = Math.max(0, e.slot - 1);
        else if (k === 'Enter') saveInitials();
      }
    }

    function pointerDown(p) {
      g.idle = 0;
      if (audio && audio.unlock) audio.unlock();
      if (g.op) { var ob = hitList(BP.screens.opButtons(opData()), p); if (ob) opButton(ob.id); return; }
      if (p.x < 180 && p.y < 76) {   // hidden operator gesture: 5 taps on the logo within 3 s
        g.cornerTaps = g.cornerTaps.filter(function (t) { return g.now - t < 3; }); g.cornerTaps.push(g.now);
        if (g.cornerTaps.length >= 5) { g.cornerTaps = []; openOperator(); return; }
      }
      if (g.state === 'title') { startSession(); return; }   // any tap starts: booth players do not aim
      if (g.state === 'results') {
        if (g.entry) { var eb = hitList(BP.screens.initialsButtons(), p); if (eb) entryButton(eb); return; }
        if (R.inRect(p, BP.screens.boardBtn)) { g.boardFor = { fights: g.session.fights.length, day: g.session.day }; setState('board'); }
        else if (R.inRect(p, BP.screens.againBtn)) reset();
        return;
      }
      if (g.state === 'board') { if (R.inRect(p, BP.screens.boardAgainBtn)) reset(); return; }
      var fc = g.fc;
      if (g.state === 'crash') { enterDebug(); return; }
      if (g.state === 'passed') { if (g.stateT > T.passedSkip) finishFight(); return; }
      if (g.state === 'failed') { if (g.stateT > T.failedSkip && g.stateT < T.failed) g.stateT = T.failed; return; }
      if (g.state !== 'debug') return;
      if (++fc.taps >= MASH_TAPS && !fc.mashHint) { fc.mashHint = true; fc.tapped = false; }
      if (g.tilesFor >= 0) {
        var d = fc.fight.decisions[g.tilesFor], rects = R.tileRects(d.options.length, g.tilesPanel);
        for (var i = 0; i < rects.length; i++) if (R.inRect(p, rects[i])) { chooseOption(g.tilesFor, i); return; }
      }
      var di = hitDiamond(p);
      if (di >= 0) { openTiles(di); return; }
      if (R.inRect(p, R.L.run)) { run(); return; }
      if (R.inRect(p, R.L.rewind)) { rewind(); return; }
      var tr = R.L.track;
      if (p.y >= R.L.gutter.y && p.y <= tr.y + tr.h + 40 && p.x >= tr.x - 20 && p.x <= tr.x + tr.w + 20) {
        g.dragging = true; g.tilesFor = -1; fc.t = Math.min(fc.base.endT, R.tFromX(p.x)); return;
      }
      g.tilesFor = -1;
    }
    function pointerMove(p) { if (g.dragging && g.state === 'debug' && !g.op) { g.idle = 0; g.fc.t = Math.min(g.fc.base.endT, R.tFromX(p.x)); } }
    function pointerUp() { g.dragging = false; }

    function reset() {
      g.session = null; g.fc = null; g.tilesFor = -1; g.idle = 0; g.dragging = false; g.entry = null;
      g.attract = null; g.bot = null; setState('title');
    }

    // Today's booth totals for the leaderboard's empty space: players, first-run fix share, the fix found most.
    function dayStatsView(day) {
      if (!booth) return null;
      var st = booth.dayStats(day), call = null;
      if (st.top) {
        var f = allFights.filter(function (x) { return x.id === st.top.fight; })[0], parts = st.top.key.split(':');
        var d = f && f.decisions.filter(function (x) { return x.id === parts[0]; })[0], o = d && d.options[+parts[1]];
        if (o) call = callText(d, o);
      }
      return { players: st.players, fights: st.fights, firstRunPct: st.firstRunPct, topCall: call };
    }

    // Build the plain view object the renderer draws.
    function playView() {
      var v = { now: g.now, screen: g.screen };
      var fc = g.fc, d = fc.fight.decisions;
      v.fight = fc.fight;
      v.session = { time: g.session.time, runs: g.session.runs, fixed: g.session.fixed, total: g.session.fights.length,
        index: g.session.index, clock: g.state === 'debug' };
      v.run = fc.cur || fc.base; v.t = fc.t;
      var debugging = g.state === 'debug';
      var hint = hintDecision(fc), guide = guideDecision(fc);
      var passedNow = g.state === 'passed';
      v.breakpoints = d.map(function (dd, i) {
        var failed = 0;
        dd.options.forEach(function (o, oi) { if (oi !== (dd.default || 0) && triedOpt(fc, dd, oi) && !(passedNow && fc.edit && fc.edit.decision === dd.id && fc.edit.option === oi)) failed++; });
        var mine = !!(fc.edit && fc.edit.decision === dd.id);
        return { decision: dd, index: i, glow: debugging && (g.tilesFor >= 0 ? g.tilesFor === i : ((!fc.edit && guide === i) || hint === i)),
          hint: hint === i, pending: mine && !passedNow, passed: mine && passedNow, failed: failed, exhausted: !untried(fc, i) };
      });
      if (g.state === 'call' || g.state === 'replay' || g.state === 'passed' || g.state === 'failed') {
        v.oldEnd = fc.base.endT;   // the only trace of the old timeline: where it crashed
        v.trackColor = g.state === 'passed' ? R.C.greenDark : '#1f4f6e';
        var slow = g.state === 'replay' && speedNow(fc) === SLOWMO_SPEED && !fc.freezeT;
        v.speedLabel = g.state === 'replay' && !fc.freezeT ? (slow ? 'SLOW-MO' : '▶▶ 2x') : null; v.slowmo = slow || !!fc.freezeT;
        if (slow) v.highlight = highlightFor(fc, d[fc.edit ? fc.edit.decisionIndex : fc.lastEdit.decisionIndex]);
      }
      if (g.state === 'call') {
        var ce = fc.lastEdit, cd = d[ce.decisionIndex];
        v.call = { text: callText(cd, cd.options[ce.option]), k: g.stateT, dur: T.call, diff: solver.diffOf(fc.fight, cd, ce.option) };
      }
      if (g.state === 'replay' && fc.freezeT > 0 && fc.moment) v.freeze = { caption: fc.moment.caption, unit: fc.moment.unit, area: fc.moment.area, k: T.freeze - fc.freezeT };
      if (debugging) {
        v.paused = true;
        v.canRewind = true;
        v.runReady = !!fc.edit;
        if (g.tilesFor >= 0) {
          var dd = d[g.tilesFor];
          var tried = [];
          dd.options.forEach(function (o, oi) { if (fc.tried[dd.id + ':' + oi]) tried.push(oi); });
          var hintOpt = -1;
          if (fc.failedRuns >= 4 || fc.revealed) fc.sol.wins.forEach(function (w) { if (w.decisionIndex === g.tilesFor && hintOpt < 0) hintOpt = w.option; });
          v.tiles = { panel: g.tilesPanel, question: dd.label, options: dd.options, defaultIndex: dd.default || 0, tried: tried, hint: hintOpt,
            chosen: fc.edit && fc.edit.decision === dd.id ? fc.edit.option : (dd.default || 0) };
          v.highlight = highlightFor(fc, dd);
        }
        // the animated finger: first to the guided diamond, then to Run
        if (!fc.tapped) v.pointer = R.diamondPos(d[guide]);
        else if (fc.edit && g.tilesFor < 0) v.pointer = { x: R.L.run.x + R.L.run.w / 2, y: R.L.run.y + 20 };
        if (g.tilesFor < 0) {
          if (fc.edit) v.instruction = { text: 'Now press RUN  ▶', tone: 'go' };
          else if (fc.revealed) v.instruction = { text: 'Here is a fix: tap the glowing ◆ and its ringed option', tone: 'hint' };
          else if (hint >= 0) v.instruction = { text: 'Hint: try the glowing ◆', tone: 'hint' };
          else if (fc.failedRuns) v.instruction = { text: guide === fc.lastFailed ? 'Not that one. Try another option on this ◆' : 'Not that one. Tap another ◆', tone: 'retry' };
          else v.instruction = { text: 'Tap a ◆ to change a call, then RUN', tone: 'start' };
        }
      }
      if (g.botPointer) v.pointer = g.botPointer;
      if (g.state === 'crash' || (g.state === 'intro' && fc.t >= fc.base.endT)) {
        v.banner = { kind: 'crash', text: fc.base.reason + ' at ' + fc.base.endT.toFixed(1) + 's', k: g.stateT, sub: null };
      }
      if (passedNow) v.card = Object.assign({ k: g.stateT, skip: g.stateT > T.passedSkip }, fc.card);
      if (g.state === 'failed' && g.stateT < T.failed) {
        var lost = fc.lastEdit && d[fc.lastEdit.decisionIndex].options[fc.lastEdit.option];
        v.banner = { kind: 'failed', k: g.stateT, why: lost && lost.failWhy || null };
      }
      return v;
    }

    function view() {
      var v;
      if (g.state === 'title') {
        v = g.attract ? g.attract.view() : { now: g.now };
        v.now = g.now; v.screen = 'title'; v.attract = !!g.attract;
        v.top = booth ? booth.board(sessionLength(), today()).slice(0, 5) : [];
        if (v.top.length < 5) v.dayStats = dayStatsView(today());
      } else if (g.state === 'results' || g.state === 'board') {
        var s = g.session;
        v = { now: g.now, screen: g.screen };
        if (s) v.results = { fixed: s.fixed, total: s.fights.length, runs: s.runs, time: s.time,
          entry: g.entry ? { text: initials(), slot: g.entry.slot, rank: g.entry.rank } : null };
        if (g.state === 'board') {
          var bf = g.boardFor || { fights: sessionLength(), day: today() };
          v.results = v.results || {};
          v.board = { today: booth ? booth.board(bf.fights, bf.day) : [], all: booth ? booth.board(bf.fights) : [], list: booth ? booth.board(bf.fights, bf.day) : [],
            day: bf.day, fights: bf.fights, stats: dayStatsView(bf.day), highlight: g.lastScore ? g.lastScore.id : -1, rank: g.lastScore ? g.lastScore.rank : 0 };
        }
      } else v = playView();
      if (g.op) v.op = opData();
      return v;
    }

    g.update = update; g.view = view; g.pointerDown = pointerDown; g.pointerMove = pointerMove; g.pointerUp = pointerUp;
    g.reset = reset; g.startSession = startSession; g.run = run; g.chooseOption = chooseOption; g.rewind = rewind;
    g.key = key; g.openOperator = openOperator; g.T = T; g.SOFT = SOFT;
    g.tapBreakpoint = function (i) { var p = R.diamondPos(g.fc.fight.decisions[i]); pointerDown(p); };
    g.tapTile = function (i) { var r = R.tileRects(g.fc.fight.decisions[g.tilesFor].options.length, g.tilesPanel)[i]; pointerDown({ x: r.x + r.w / 2, y: r.y + r.h / 2 }); };
    g.tapRun = function () { pointerDown({ x: R.L.run.x + 50, y: R.L.run.y + 50 }); };
    return g;
  }

  // Browser boot: fit the 1920x1080 canvas to the window, wire mouse + touch + keys, run the loop.
  function boot() {
    var canvas = root.document.getElementById('game');
    if (!canvas || BP.game) return;   // idempotent: a harness may boot before DOMContentLoaded
    var ctx = canvas.getContext('2d');
    var game = createGame({ audio: BP.createAudio ? BP.createAudio() : null });
    BP.game = game;
    var scale = 1;
    function fit() {
      var dpr = root.devicePixelRatio || 1;
      var s = Math.min(root.innerWidth / R.W, root.innerHeight / R.H);
      canvas.style.width = Math.floor(R.W * s) + 'px'; canvas.style.height = Math.floor(R.H * s) + 'px';
      canvas.width = Math.floor(R.W * s * dpr); canvas.height = Math.floor(R.H * s * dpr);
      scale = s * dpr;
    }
    fit(); root.addEventListener('resize', fit);
    function toLogical(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * R.W, y: (e.clientY - r.top) / r.height * R.H };
    }
    canvas.addEventListener('pointerdown', function (e) { if (e.preventDefault) e.preventDefault(); game.pointerDown(toLogical(e)); });
    canvas.addEventListener('pointermove', function (e) { game.pointerMove(toLogical(e)); });
    root.addEventListener('pointerup', function () { game.pointerUp(); });
    root.addEventListener('pointercancel', function () { game.pointerUp(); });
    canvas.addEventListener('pointerleave', function () { game.pointerUp(); });
    root.addEventListener('keydown', function (e) { game.key(e.key, e.shiftKey); });
    var last = null;
    function frame(ts) {
      if (last == null) last = ts;
      game.update((ts - last) / 1000); last = ts;
      var v = game.view(); v.scale = scale;
      R.draw(ctx, v);
      root.requestAnimationFrame(frame);
    }
    root.requestAnimationFrame(frame);
  }

  BP.createGame = createGame;
  BP.momentOf = momentOf;
  BP.drawFights = drawFights;
  BP.boot = boot;
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createGame: createGame, momentOf: momentOf, drawFights: drawFights };
})(typeof window !== 'undefined' ? window : globalThis);
