/* BREAKPOINT - game flow: title -> fight plays -> crash banner -> debugger pause -> pick one change ->
 * Run (2x replay, slow-mo at the change, ghost of the old timeline) -> BUILD PASSED / Tests failed.
 * Three fights per session, then results. All time comes in through update(dtSeconds). */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim, solver = BP.solver, R = BP.render;

  var T = { crash: 1.9, passed: 3.4, failed: 2.8, rewind: 0.6, idleReset: 60, resultsReset: 40 };
  var MASH_TAPS = 8;   // taps without a Run before the next breakpoint lights up as a hint
  var REPLAY_SPEED = 2, SLOWMO_SPEED = 0.35, SLOWMO_BEFORE = 0.3, SLOWMO_AFTER = 1.6;

  function createGame(opts) {
    opts = opts || {};
    var fights = opts.fights || BP.fights || [];
    var audio = opts.audio || null;
    var g = {
      screen: 'title', state: 'title', now: 0, idle: 0,
      session: null, fc: null, tilesFor: -1, tilesTop: false, stateT: 0, dragging: false, menuRun: null, menuT: 0
    };

    function sfx(name) { if (audio) try { audio.play(name); } catch (e) { /* sound is optional */ } }

    function unitIndex(run, id) { for (var k = 0; k < run.units.length; k++) if (run.units[k].id === id) return k; return -1; }
    function highlightFor(fc, d) {
      if (!d) return [];
      if (d.units) return d.units.map(function (id) { return unitIndex(fc.base, id); }).filter(function (k) { return k >= 0; });
      if (d.unit === 'blue' || d.unit === 'red') return fc.base.units.filter(function (u) { return u.team === d.unit; }).map(function (u) { return u.i; });
      var k = unitIndex(fc.base, d.unit); return k >= 0 ? [k] : [];
    }

    function startSession() {
      g.session = { index: 0, runs: 0, time: 0, fixed: 0, perFight: [] };
      startFight(0); sfx('start');
    }

    function startFight(i) {
      var fight = fights[i];
      var base = sim.run(fight, {});
      g.fc = { fight: fight, base: base, sol: solver.solve(fight), edit: null, tried: {}, cur: null, t: 0,
        failedRuns: 0, runs: 0, tapped: false, rewindFrom: 0, lastEdit: null, lastFailed: -1, taps: 0, mashHint: false };
      g.session.index = i;
      g.tilesFor = -1;
      setState('intro');
    }

    function setState(s) { g.state = s; g.screen = s === 'title' || s === 'results' ? s : 'play'; g.stateT = 0; }

    function editKey(e) { return e.decision + ':' + e.option; }
    function triedOpt(fc, d, oi) { return !!fc.tried[d.id + ':' + oi]; }
    function untried(fc, di) {
      var d = fc.fight.decisions[di];
      return d.options.some(function (o, oi) { return oi !== (d.default || 0) && !triedOpt(fc, d, oi); });
    }
    // Where the guidance points: the hinted fix once hints are on, else the next breakpoint with untried changes.
    function hintDecision(fc) {
      return (fc.failedRuns >= 2 || fc.mashHint) && fc.sol.wins.length ? fc.sol.wins[0].decisionIndex : -1;
    }
    function guideDecision(fc) {
      var h = hintDecision(fc); if (h >= 0) return h;
      // stay on the breakpoint that just failed while it still has options left; only then move on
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
      g.tilesFor = -1;
      setState('replay'); sfx('run');
    }

    function rewind() {
      if (g.state !== 'debug') return;
      g.fc.cur = null; g.fc.t = 0; g.tilesFor = -1; setState('intro'); g.fc.replayingBase = true; sfx('pick');
    }

    function finishFight(passed) {
      var fc = g.fc;
      g.session.perFight.push({ id: fc.fight.id, runs: fc.runs, fixed: passed, edit: fc.edit ? editKey(fc.edit) : null });
      if (passed) g.session.fixed++;
      if (g.session.index + 1 < fights.length) startFight(g.session.index + 1);
      else setState('results');
    }

    function speedNow(fc) {
      if (g.state !== 'replay' || !fc.edit) return 1;
      var at = fc.edit.at;
      return fc.t >= at - SLOWMO_BEFORE && fc.t <= at + SLOWMO_AFTER ? SLOWMO_SPEED : REPLAY_SPEED;
    }

    function update(dt) {
      dt = Math.min(dt, 0.1);
      g.now += dt; g.stateT += dt; g.idle += dt;
      var fc = g.fc;
      if (g.state === 'title') { // attract: the first fight plays quietly behind the title
        if (!g.menuRun && fights[0]) g.menuRun = sim.run(fights[0], {});
        if (g.menuRun) { g.menuT += dt; if (g.menuT > g.menuRun.endT + 1.5) g.menuT = 0; }
        return;
      }
      if (g.state === 'results') { if (g.idle > T.resultsReset) reset(); return; }
      if (g.state === 'debug' || g.state === 'crash') g.session.time += dt;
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
        if (g.idle > T.idleReset) reset();
      } else if (g.state === 'replay') {
        fc.t += dt * speedNow(fc);
        if (fc.t >= fc.cur.endT + 0.35) {
          fc.t = fc.cur.endT;
          if (fc.cur.winner === 'blue') { setState('passed'); sfx('pass'); }
          else { // a failed change is spent: clear it so Run cannot replay it, and guide to the next breakpoint
            fc.failedRuns++; fc.rewindFrom = fc.t; fc.lastFailed = fc.edit.decisionIndex; fc.edit = null; fc.tapped = false;
            setState('failed'); sfx('fail');
          }
        }
      } else if (g.state === 'passed') {
        if (g.stateT >= T.passed) finishFight(true);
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

    function pointerDown(p) {
      g.idle = 0;
      if (audio && audio.unlock) audio.unlock();
      if (g.state === 'title') { startSession(); return; }   // any tap starts: booth players do not aim
      if (g.state === 'results') { if (R.inRect(p, R.againBtn)) reset(); return; }
      var fc = g.fc;
      if (g.state === 'crash') { enterDebug(); return; }
      if (g.state !== 'debug') return;
      if (++fc.taps >= MASH_TAPS && !fc.mashHint) { fc.mashHint = true; fc.tapped = false; }
      if (g.tilesFor >= 0) {
        var d = fc.fight.decisions[g.tilesFor], rects = R.tileRects(d.options.length, g.tilesTop);
        for (var i = 0; i < rects.length; i++) if (R.inRect(p, rects[i])) { chooseOption(g.tilesFor, i); return; }
      }
      var di = hitDiamond(p);
      if (di >= 0) {
        g.tilesFor = di; fc.tapped = true; fc.t = fc.fight.decisions[di].at; sfx('tap');
        var fr = R.frameAt(fc.base, fc.t), told = [];
        (fc.fight.tells || []).forEach(function (tl) {
          var k = unitIndex(fc.base, tl.unit); if (k < 0) return;
          told.push(k); if (fr[k].target >= 0) told.push(fr[k].target);
        });
        g.tilesTop = R.tilesTopFor(fr, highlightFor(fc, fc.fight.decisions[di]), fc.base.units, told);
        return;
      }
      if (R.inRect(p, R.L.run)) { run(); return; }
      if (R.inRect(p, R.L.rewind)) { rewind(); return; }
      var tr = R.L.track;
      if (p.y >= R.L.gutter.y && p.y <= tr.y + tr.h + 40 && p.x >= tr.x - 20 && p.x <= tr.x + tr.w + 20) {
        g.dragging = true; g.tilesFor = -1; fc.t = Math.min(fc.base.endT, R.tFromX(p.x)); return;
      }
      g.tilesFor = -1;
    }
    function pointerMove(p) { if (g.dragging && g.state === 'debug') { g.idle = 0; g.fc.t = Math.min(g.fc.base.endT, R.tFromX(p.x)); } }
    function pointerUp() { g.dragging = false; }

    function reset() { g.session = null; g.fc = null; g.tilesFor = -1; g.menuT = 0; g.idle = 0; g.dragging = false; setState('title'); }

    // Build the plain view object the renderer draws.
    function view() {
      var v = { now: g.now, screen: g.screen };
      if (g.state === 'title') {
        v.fight = fights[0]; v.run = g.menuRun; v.t = g.menuT; return v;
      }
      if (g.state === 'results') {
        var s = g.session;
        v.results = { fixed: s.fixed, total: fights.length, runs: s.runs, time: s.time };
        return v;
      }
      var fc = g.fc, d = fc.fight.decisions;
      v.fight = fc.fight;
      v.session = { time: g.session.time, runs: g.session.runs, fixed: g.session.fixed, total: fights.length, index: g.session.index };
      v.run = fc.cur || fc.base; v.t = fc.t;
      var debugging = g.state === 'debug';
      var hint = hintDecision(fc), guide = guideDecision(fc);
      var passedNow = g.state === 'passed';
      v.breakpoints = d.map(function (dd, i) {
        var failed = 0;
        dd.options.forEach(function (o, oi) { if (oi !== (dd.default || 0) && triedOpt(fc, dd, oi) && !(passedNow && fc.edit && fc.edit.decision === dd.id && fc.edit.option === oi)) failed++; });
        var mine = !!(fc.edit && fc.edit.decision === dd.id);
        return { decision: dd, index: i, pulse: debugging && !fc.edit && guide === i, selected: g.tilesFor === i,
          pending: mine && !passedNow, passed: mine && passedNow, failed: failed, exhausted: !untried(fc, i), hint: hint === i };
      });
      if (g.state === 'replay' || g.state === 'passed' || g.state === 'failed') {
        v.ghost = fc.base;
        v.trackColor = g.state === 'passed' ? R.C.greenDark : '#1f4f6e';
        var slow = g.state === 'replay' && speedNow(fc) === SLOWMO_SPEED;
        v.speedLabel = g.state === 'replay' ? (slow ? 'SLOW-MO' : '▶▶ 2x') : null; v.slowmo = slow;
        if (slow) v.highlight = highlightFor(fc, d[fc.edit ? fc.edit.decisionIndex : fc.lastEdit.decisionIndex]);
      }
      if (debugging) {
        v.paused = true;
        v.canRewind = true;
        v.runReady = !!fc.edit;
        if (g.tilesFor >= 0) {
          var dd = d[g.tilesFor];
          var tried = [];
          dd.options.forEach(function (o, oi) { if (fc.tried[dd.id + ':' + oi]) tried.push(oi); });
          var hintOpt = -1;
          if (fc.failedRuns >= 4) fc.sol.wins.forEach(function (w) { if (w.decisionIndex === g.tilesFor && hintOpt < 0) hintOpt = w.option; });
          v.tiles = { top: g.tilesTop, question: dd.label, options: dd.options, defaultIndex: dd.default || 0, tried: tried, hint: hintOpt,
            chosen: fc.edit && fc.edit.decision === dd.id ? fc.edit.option : (dd.default || 0) };
          v.highlight = highlightFor(fc, dd);
        }
        // the animated finger: first to the guided diamond, then to Run
        if (!fc.tapped) v.pointer = R.diamondPos(d[guide]);
        else if (fc.edit && g.tilesFor < 0) v.pointer = { x: R.L.run.x + R.L.run.w / 2, y: R.L.run.y + 20 };
        if (g.tilesFor < 0) {
          if (fc.edit) v.instruction = { text: 'Now press RUN  ▶', tone: 'go' };
          else if (hint >= 0) v.instruction = { text: 'Hint: try the glowing ◆', tone: 'hint' };
          else if (fc.failedRuns) v.instruction = { text: 'Not that one. Tap another ◆', tone: 'retry' };
          else v.instruction = { text: 'Tap a ◆ to change a call, then RUN', tone: 'start' };
        }
      }
      if (g.state === 'crash' || (g.state === 'intro' && fc.t >= fc.base.endT)) {
        v.banner = { kind: 'crash', text: fc.base.reason + ' at 0:' + String(Math.round(fc.base.endT)).padStart(2, '0'), k: g.stateT, sub: null };
      }
      if (g.state === 'passed') {
        var won = d[fc.edit.decisionIndex].options[fc.edit.option];
        v.banner = { kind: 'passed', k: g.stateT, why: won.why || null, sub: (fc.runs === 1 ? 'first try' : fc.runs + ' runs') };
      }
      if (g.state === 'failed' && g.stateT < T.failed) {
        var lost = fc.lastEdit && d[fc.lastEdit.decisionIndex].options[fc.lastEdit.option];
        v.banner = { kind: 'failed', k: g.stateT, why: lost && lost.failWhy || null };
      }
      return v;
    }

    g.update = update; g.view = view; g.pointerDown = pointerDown; g.pointerMove = pointerMove; g.pointerUp = pointerUp;
    g.reset = reset; g.startSession = startSession; g.run = run; g.chooseOption = chooseOption; g.rewind = rewind;
    g.tapBreakpoint = function (i) { var p = R.diamondPos(g.fc.fight.decisions[i]); pointerDown(p); };
    g.tapTile = function (i) { var r = R.tileRects(g.fc.fight.decisions[g.tilesFor].options.length, g.tilesTop)[i]; pointerDown({ x: r.x + r.w / 2, y: r.y + r.h / 2 }); };
    g.tapRun = function () { pointerDown({ x: R.L.run.x + 50, y: R.L.run.y + 50 }); };
    return g;
  }

  // Tiny synthesized sounds. Optional: silently does nothing where Web Audio is missing.
  function createAudio() {
    var ctx = null;
    function unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      ctx = new AC();
    }
    function tone(f, start, dur, type, vol) {
      var o = ctx.createOscillator(), gn = ctx.createGain(), t0 = ctx.currentTime + start;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t0);
      gn.gain.setValueAtTime(vol || 0.06, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    }
    function play(name) {
      if (!ctx) return;
      if (name === 'tap') tone(880, 0, 0.08, 'square', 0.05);
      else if (name === 'pick') tone(660, 0, 0.07, 'triangle', 0.08);
      else if (name === 'run') { tone(440, 0, 0.1, 'square'); tone(660, 0.08, 0.12, 'square'); }
      else if (name === 'start') { tone(523, 0, 0.1, 'triangle', 0.1); tone(784, 0.1, 0.15, 'triangle', 0.1); }
      else if (name === 'crash') { tone(160, 0, 0.35, 'sawtooth', 0.08); tone(110, 0.15, 0.4, 'sawtooth', 0.08); }
      else if (name === 'fail') { tone(220, 0, 0.18, 'sawtooth', 0.07); tone(150, 0.16, 0.3, 'sawtooth', 0.07); }
      else if (name === 'pass') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.09, 0.2, 'triangle', 0.1); }); }
    }
    return { unlock: unlock, play: play };
  }

  // Browser boot: fit the 1920x1080 canvas to the window, wire mouse + touch, run the loop.
  function boot() {
    var canvas = root.document.getElementById('game');
    if (!canvas || BP.game) return;   // idempotent: a harness may boot before DOMContentLoaded
    var ctx = canvas.getContext('2d');
    var game = createGame({ audio: createAudio() });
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
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') game.reset(); });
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
  BP.createAudio = createAudio;
  BP.boot = boot;
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createGame: createGame };
})(typeof window !== 'undefined' ? window : globalThis);
