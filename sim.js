/* BREAKPOINT - deterministic 5v5 team-fight simulation.
 * Pure: no clock, no Math.random. A fight is data (see fights/*.js); a run is
 * run(fight, edits) where edits maps a decision id to the chosen option index.
 * Fixed timestep, so the same fight + seed + edits always gives the same timeline. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var rngApi = BP.rng || (typeof require === 'function' ? require('./rng.js') : null);

  var DT = 1 / 30;
  var MAX_T = 12;
  var WORLD = { w: 1200, h: 620 };

  // Abstract roles: plain shapes with a glyph. Numbers are per role; fights may override any of them.
  var ROLES = {
    tank:     { hp: 800, dmg: 75, range: 55,  atkCd: 1.0, speed: 120,  radius: 32, shieldAmt: 170, shieldCd: 5, shieldRange: 260 },
    fighter:  { hp: 520, dmg: 135, range: 55,  atkCd: 0.8, speed: 160, radius: 27 },
    marksman: { hp: 340,  dmg: 160, range: 330, atkCd: 0.8, speed: 125, radius: 24 },
    mage:     { hp: 320,  dmg: 90, range: 280, atkCd: 1.2, speed: 120,  radius: 24, blastDmg: 170, blastR: 95, blastCd: 4.5, blastDelay: 0.6 },
    support:  { hp: 360,  dmg: 45, range: 260, atkCd: 1.2, speed: 125, radius: 24, healAmt: 60, healCd: 1.0, healRange: 320 }
  };
  var STAT_KEYS = ['hp', 'dmg', 'range', 'atkCd', 'speed', 'radius', 'shieldAmt', 'shieldCd', 'shieldRange',
    'blastDmg', 'blastR', 'blastCd', 'blastDelay', 'healAmt', 'healCd', 'healRange'];

  function tickOf(t) { return Math.round(t / DT); }

  // Collect every order that applies for this set of edits, sorted by tick (stable on author order).
  function collectOrders(fight, edits) {
    var list = [];
    (fight.script || []).forEach(function (o) { list.push(o); });
    (fight.decisions || []).forEach(function (d) {
      var pick = edits && edits[d.id] != null ? edits[d.id] : (d.default || 0);
      var opt = d.options[pick];
      if (!opt) throw new Error('fight ' + fight.id + ': decision ' + d.id + ' has no option ' + pick);
      (opt.orders || []).forEach(function (o) { list.push(o); });
    });
    return list.map(function (o, i) { return { tick: tickOf(o.at), seq: i, o: o }; })
      .sort(function (a, b) { return a.tick - b.tick || a.seq - b.seq; });
  }

  function makeUnits(fight, rng) {
    return fight.units.map(function (def, i) {
      var base = ROLES[def.role];
      if (!base) throw new Error('unknown role ' + def.role);
      var u = { i: i, id: def.id, team: def.team, role: def.role, x: def.x, y: def.y, homeX: def.x, homeY: def.y,
        alive: true, mode: 'hold', target: 'nearest', targetIdx: -1, shield: 0, shieldT: 0, deathT: -1,
        retreatUntil: -1, protect: null, atkT: 0, healT: 0, shieldReady: 0, blastReady: 0, act: '' };
      STAT_KEYS.forEach(function (k) { u[k] = def[k] != null ? def[k] : base[k]; });
      u.maxHp = u.hp;
      // small seeded offsets so the two sides never trade blows in perfect lockstep
      u.atkT = rng.range(0, u.atkCd * 0.5);
      u.healT = u.healCd ? rng.range(0, u.healCd * 0.3) : 0;
      u.blastReady = u.blastCd ? (1.2 + rng.range(0, 0.4)) / (fight.paced || 1) : 0;
      return u;
    });
  }

  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  function enemiesOf(units, u) { return units.filter(function (v) { return v.alive && v.team !== u.team; }); }
  function alliesOf(units, u) { return units.filter(function (v) { return v.alive && v.team === u.team; }); }

  function nearest(list, p) {
    var best = null, bd = Infinity;
    for (var k = 0; k < list.length; k++) { var d = dist(list[k], p); if (d < bd - 1e-9) { bd = d; best = list[k]; } }
    return best;
  }

  function byId(units, id) { for (var k = 0; k < units.length; k++) if (units[k].id === id) return units[k]; return null; }

  // Targeting rules: nearest | lowest | role:<role> | unit:<id> | guard:<allyId>
  function pickTarget(units, u) {
    var foes = enemiesOf(units, u);
    if (!foes.length) return null;
    var rule = u.target || 'nearest';
    if (rule === 'lowest') {
      var best = null;
      foes.forEach(function (f) { if (!best || f.hp + f.shield < best.hp + best.shield - 1e-9) best = f; });
      return best;
    }
    if (rule.indexOf('role:') === 0) {
      var role = rule.slice(5);
      var ofRole = foes.filter(function (f) { return f.role === role; });
      if (ofRole.length) return nearest(ofRole, u);
    }
    if (rule.indexOf('unit:') === 0) {
      var t = byId(units, rule.slice(5));
      if (t && t.alive && t.team !== u.team) return t;
    }
    if (rule.indexOf('guard:') === 0) {
      var ally = byId(units, rule.slice(6));
      if (ally && ally.alive) {
        var near = nearest(foes, ally);
        if (near && dist(near, ally) < 300) return near;
        return null; // nobody threatening: stay with the ally
      }
    }
    return nearest(foes, u);
  }

  function damage(target, amt, t, events, from, kind) {
    if (!target.alive) return;
    var absorbed = Math.min(target.shield, amt);
    target.shield -= absorbed;
    target.hp -= (amt - absorbed);
    events.push({ t: t, type: kind || 'hit', from: from, to: target.i, amt: amt });
    if (target.hp <= 0) {
      target.hp = 0; target.alive = false; target.deathT = t; target.shield = 0;
      events.push({ t: t, type: 'death', to: target.i, from: from });
    }
  }

  function moveToward(u, x, y, step) {
    var dx = x - u.x, dy = y - u.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return;
    var s = Math.min(step, d);
    u.x += dx / d * s; u.y += dy / d * s;
  }

  function applyOrder(units, o, t, blasts, events) {
    var targets = o.unit === 'blue' || o.unit === 'red'
      ? units.filter(function (v) { return v.team === o.unit; })
      : [byId(units, o.unit)];
    targets.forEach(function (u) {
      if (!u || !u.alive) return;
      var s = o.set || {};
      if (s.mode) u.mode = s.mode;
      if (s.mode === 'retreat') u.retreatUntil = t + (s.for || 1.5);
      if (s.target) u.target = s.target;
      if (s.protect !== undefined) u.protect = s.protect;   // shield only this ally (null: back to auto)
      if (s.cast && u.blastR) {
        blasts.push({ x: s.cast.x, y: s.cast.y, r: u.blastR, dmg: u.blastDmg, team: u.team, from: u.i, landT: t + u.blastDelay });
        events.push({ t: t, type: 'blast-warn', from: u.i, x: s.cast.x, y: s.cast.y, r: u.blastR, landT: t + u.blastDelay });
        u.blastReady = t + u.blastCd;
      }
    });
  }

  function snapshot(units) {
    var f = new Array(units.length);
    for (var k = 0; k < units.length; k++) {
      var u = units[k];
      f[k] = [Math.round(u.x * 10) / 10, Math.round(u.y * 10) / 10, Math.round(u.hp), Math.round(u.shield), u.alive ? 1 : 0, u.targetIdx, u.act];
    }
    return f;
  }

  function run(fight, edits, opts) {
    opts = opts || {};
    var rng = rngApi.createRng(fight.seed || fight.id);
    var units = makeUnits(fight, rng);
    var orders = collectOrders(fight, edits);
    var oi = 0, events = [], frames = [], blasts = [];
    var maxTicks = tickOf(fight.maxT || MAX_T);
    var winner = null, reason = 'TimeoutError', endTick = maxTicks;
    frames.push(snapshot(units));
    for (var tick = 0; tick < maxTicks; tick++) {
      var t = tick * DT;
      while (oi < orders.length && orders[oi].tick <= tick) { applyOrder(units, orders[oi].o, t, blasts, events); oi++; }
      units.forEach(function (u) { u.act = ''; });

      // delayed blasts land
      for (var b = blasts.length - 1; b >= 0; b--) {
        var bl = blasts[b];
        if (t + 1e-9 >= bl.landT) {
          events.push({ t: t, type: 'blast', from: bl.from, x: bl.x, y: bl.y, r: bl.r });
          units.forEach(function (v) {
            if (v.alive && v.team !== bl.team && dist(v, bl) <= bl.r + v.radius * 0.5) damage(v, bl.dmg, t, events, bl.from, 'blast-hit');
          });
          blasts.splice(b, 1);
        }
      }

      for (var k = 0; k < units.length; k++) {
        var u = units[k];
        if (!u.alive) continue;
        if (u.mode === 'retreat' && t >= u.retreatUntil) u.mode = 'engage';

        // role actions first (they do not depend on movement)
        if (u.healAmt && t >= u.healT) {
          var hurt = alliesOf(units, u).filter(function (a) { return a !== u && a.hp < a.maxHp - 1 && dist(a, u) <= u.healRange; });
          if (hurt.length) {
            hurt.sort(function (a, c) { return a.hp / a.maxHp - c.hp / c.maxHp || a.i - c.i; });
            var h = hurt[0];
            h.hp = Math.min(h.maxHp, h.hp + u.healAmt);
            events.push({ t: t, type: 'heal', from: u.i, to: h.i, amt: u.healAmt });
            u.healT = t + u.healCd; u.act = 'heal';
          }
        }
        if (u.shieldAmt && t >= u.shieldReady && u.mode !== 'hold') {
          var low = alliesOf(units, u).filter(function (a) {
            return (!u.protect || a.id === u.protect) && a.hp / a.maxHp < 0.6 && dist(a, u) <= u.shieldRange;
          });
          if (low.length) {
            low.sort(function (a, c) { return a.hp / a.maxHp - c.hp / c.maxHp || a.i - c.i; });
            low[0].shield += u.shieldAmt; low[0].shieldT = t;
            events.push({ t: t, type: 'shield', from: u.i, to: low[0].i, amt: u.shieldAmt });
            u.shieldReady = t + u.shieldCd; u.act = 'shield';
          }
        }

        var tgt = pickTarget(units, u);
        u.targetIdx = tgt ? tgt.i : -1;
        var step = u.speed * DT;

        if (u.mode === 'retreat') {
          var backX = u.team === 'blue' ? Math.max(40, u.homeX - 120) : Math.min(WORLD.w - 40, u.homeX + 120);
          moveToward(u, backX, u.homeY, step);
          u.targetIdx = -1;
          continue;
        }

        if (u.blastR && tgt && t >= u.blastReady && u.mode !== 'hold' && dist(u, tgt) <= u.range + 40) {
          blasts.push({ x: tgt.x, y: tgt.y, r: u.blastR, dmg: u.blastDmg, team: u.team, from: u.i, landT: t + u.blastDelay });
          events.push({ t: t, type: 'blast-warn', from: u.i, x: tgt.x, y: tgt.y, r: u.blastR, landT: t + u.blastDelay });
          u.blastReady = t + u.blastCd; u.act = 'cast';
        }

        if (!tgt) {
          if (u.target.indexOf('guard:') === 0) {
            var ally = byId(units, u.target.slice(6));
            if (ally && dist(u, ally) > 70) moveToward(u, ally.x, ally.y, step);
          }
          continue;
        }
        var gap = dist(u, tgt) - tgt.radius;
        if (gap > u.range) {
          if (u.mode === 'engage') moveToward(u, tgt.x, tgt.y, step);
        } else if (t >= u.atkT) {
          damage(tgt, u.dmg, t, events, u.i, 'hit');
          u.atkT = t + u.atkCd;
          if (!u.act) u.act = 'attack';
        }
      }

      // keep bodies apart (deterministic pair order) and inside the arena
      for (var a = 0; a < units.length; a++) {
        if (!units[a].alive) continue;
        for (var c = a + 1; c < units.length; c++) {
          var p = units[a], q = units[c];
          if (!q.alive) continue;
          var dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy), min = p.radius + q.radius;
          if (d < min) {
            if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
            var push = (min - d) / 2;
            p.x -= dx / d * push; p.y -= dy / d * push;
            q.x += dx / d * push; q.y += dy / d * push;
          }
        }
      }
      units.forEach(function (u) {
        u.x = Math.max(u.radius, Math.min(WORLD.w - u.radius, u.x));
        u.y = Math.max(u.radius, Math.min(WORLD.h - u.radius, u.y));
      });
      frames.push(snapshot(units));

      var blueUp = units.some(function (u) { return u.alive && u.team === 'blue'; });
      var redUp = units.some(function (u) { return u.alive && u.team === 'red'; });
      if (!blueUp || !redUp) {
        winner = blueUp ? 'blue' : 'red';
        reason = blueUp ? 'BuildPassed' : 'TeamwipeError';
        endTick = tick + 1;
        break;
      }
    }
    if (!winner) winner = 'red'; // a stall is still a failed build
    var sum = function (team, key) { return units.filter(function (u) { return u.team === team; }).reduce(function (s, u) { return s + u[key]; }, 0); };
    var alive = function (team) { return units.filter(function (u) { return u.alive && u.team === team; }).length; };
    var margin = {
      blueAlive: alive('blue'), redAlive: alive('red'),
      blueHp: sum('blue', 'hp') / sum('blue', 'maxHp'), redHp: sum('red', 'hp') / sum('red', 'maxHp')
    };
    return {
      fightId: fight.id, winner: winner, reason: reason, endT: endTick * DT, dt: DT, frames: frames, events: events,
      units: units.map(function (u) { return { i: u.i, id: u.id, team: u.team, role: u.role, maxHp: u.maxHp, radius: u.radius, deathT: u.deathT }; }),
      margin: margin
    };
  }

  // Pace: play a fight k times faster without changing how it plays out. Units move k times faster, every
  // cooldown and delay is k times shorter, and every scripted time, breakpoint and order lands k times earlier.
  // Authors keep writing fights in "slow" seconds and set pace; the file calls pace(fight) once at load.
  var TIME_STATS = ['atkCd', 'healCd', 'shieldCd', 'blastCd', 'blastDelay'];
  function pace(fight) {
    var k = fight.pace;
    if (!k || k === 1 || fight.paced) return fight;
    var at = function (t) { return Math.round(t / k / DT) * DT; };
    fight.units.forEach(function (u) {
      var base = ROLES[u.role];
      u.speed = (u.speed != null ? u.speed : base.speed) * k;
      TIME_STATS.forEach(function (s) { var v = u[s] != null ? u[s] : base[s]; if (v != null) u[s] = v / k; });
    });
    var order = function (o) {
      o.at = at(o.at);
      if (o.set && o.set.for) o.set = Object.assign({}, o.set, { for: o.set.for / k });
    };
    (fight.script || []).forEach(order);
    var seen = [];
    (fight.decisions || []).forEach(function (d) {
      d.at = at(d.at);
      d.options.forEach(function (o) { (o.orders || []).forEach(function (x) { if (seen.indexOf(x) < 0) { seen.push(x); order(x); } }); });
    });
    fight.paced = k;
    return fight;
  }

  // A short fingerprint of a run, used by the determinism tests.
  function fingerprint(res) {
    var s = res.winner + '|' + res.endT.toFixed(4) + '|' + res.events.length + '|' + JSON.stringify(res.frames[res.frames.length - 1]);
    return rngApi.hashString(s).toString(16);
  }

  var api = { DT: DT, MAX_T: MAX_T, WORLD: WORLD, ROLES: ROLES, run: run, pace: pace, fingerprint: fingerprint, tickOf: tickOf };
  BP.sim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
