/* BREAKPOINT - canvas renderer. Draws one frame from a plain view object; owns no game state.
 * Logical size 1920x1080; the page scales the canvas to fit. Layout helpers are shared with game.js
 * so hit areas always match what is drawn. Original IDE-style skin: gutter, diamonds, Run, Watches. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var sim = BP.sim || (typeof require === 'function' ? require('./sim.js') : null);

  var W = 1920, H = 1080;
  var C = {
    bg: '#17181b', panel: '#232529', panel2: '#2b2d31', line: '#3a3d42', text: '#eef0f3', muted: '#8d9199',
    blue: '#38b6ff', blueDark: '#0b5c8c', white: '#ffffff', red: '#ff4f5e', redDark: '#7a1c25',
    amber: '#ffc542', green: '#4fd67a', greenDark: '#1d6b39', heal: '#6dffa0', shield: '#9be7ff', blast: '#ff8a3d', hold: '#c58bff'
  };
  var MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
  var SANS = 'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, "DejaVu Sans", sans-serif';

  var S = 1.2;
  var L = {
    arena: { x: 40, y: 92, w: sim.WORLD.w * S, h: sim.WORLD.h * S },      // 1440 x 744
    watches: { x: 1504, y: 92, w: 376, h: 744 },
    gutter: { x: 200, y: 858, w: 1280, h: 92 },                         // diamonds live here
    track: { x: 200, y: 962, w: 1280, h: 44 },
    rewind: { x: 40, y: 870, w: 136, h: 150 },
    run: { x: 1504, y: 858, w: 376, h: 190 },
    span: 10.5                                                          // seconds shown on the timeline
  };
  function wx(x) { return L.arena.x + x * S; }
  function wy(y) { return L.arena.y + y * S; }
  function tx(t) { return L.track.x + Math.max(0, Math.min(1, t / L.span)) * L.track.w; }
  function tFromX(x) { return Math.max(0, Math.min(L.span, (x - L.track.x) / L.track.w * L.span)); }
  function diamondPos(d) { return { x: tx(d.at), y: L.gutter.y + 46 }; }
  // Option tiles live in a compact panel placed where it covers no unit at the breakpoint's moment:
  // a row of tiles, or a column when a row cannot fit anywhere clear.
  // Three layouts, tried in this order: a row of tall tiles, a strip of wide tiles, a column of wide tiles.
  var LAYOUTS = {
    row: { w: 214, h: 150, gap: 14, pad: 14, q: 52, dir: 'x' },
    strip: { w: 300, h: 82, gap: 12, pad: 14, q: 52, dir: 'x' },
    grid: { w: 300, h: 82, gap: 12, pad: 14, q: 52, dir: 'g' },   // 2 columns: four options in a compact block
    col: { w: 390, h: 92, gap: 12, pad: 14, q: 52, dir: 'y' }
  };
  var ORDER = ['row', 'strip', 'grid', 'col'];
  function panelSize(n, kind) {
    var t = LAYOUTS[kind];
    if (t.dir === 'g') { var rows = Math.ceil(n / 2); return { w: 2 * t.w + t.gap + 2 * t.pad, h: t.pad + t.q + rows * t.h + (rows - 1) * t.gap + t.pad }; }
    return t.dir === 'y' ? { w: t.w + 2 * t.pad, h: t.pad + t.q + n * t.h + (n - 1) * t.gap + t.pad }
      : { w: n * t.w + (n - 1) * t.gap + 2 * t.pad, h: t.pad + t.q + t.h + t.pad };
  }
  // Screen boxes of everything a panel must not hide: each live unit with its HP bar and focus ring.
  function unitBoxes(frame, units) {
    var out = [];
    frame.forEach(function (f, k) {
      if (!f.alive) return;
      var x = wx(f.x), y = wy(f.y), r = units[k].radius * S * 1.25;
      out.push({ k: k, x0: x - r - 18, y0: y - r - 36, x1: x + r + 18, y1: y + r + 18 });
    });
    return out;
  }
  // The floor labels saying who is who; tiles and tells must not hide them.
  var LABELS = [{ x0: L.arena.x + 22, y0: L.arena.y + L.arena.h - 70, x1: L.arena.x + 150, y1: L.arena.y + L.arena.h - 12 },
    { x0: L.arena.x + L.arena.w - 190, y0: L.arena.y + L.arena.h - 70, x1: L.arena.x + L.arena.w - 22, y1: L.arena.y + L.arena.h - 12 }];
  function tilePanel(frame, units, n, idx, important) {
    idx = idx || []; important = important || [];
    var a = L.arena, boxes = unitBoxes(frame, units), cx = 0, cy = 0;
    boxes.push({ k: -1, x0: a.x + 50, y0: a.y + 10, x1: a.x + 256, y1: a.y + 72 });   // the PAUSED chip
    LABELS.forEach(function (b) { boxes.push({ k: -2, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }); });   // YOU / ENEMY on the floor
    idx.forEach(function (k) { cx += wx(frame[k].x); cy += wy(frame[k].y); });
    if (idx.length) { cx /= idx.length; cy /= idx.length; } else { cx = a.x + a.w / 2; cy = a.y + a.h / 2; }
    var best = null;
    ORDER.forEach(function (kind, li) {
      var sz = panelSize(n, kind);
      for (var y = a.y + 8; y + sz.h <= a.y + a.h - 8; y += 12) {
        for (var x = a.x + 8; x + sz.w <= a.x + a.w - 8; x += 12) {
          var cost = 0;
          for (var b = 0; b < boxes.length; b++) {
            var q = boxes[b];
            if (q.x1 <= x || q.x0 >= x + sz.w || q.y1 <= y || q.y0 >= y + sz.h) continue;
            cost += idx.indexOf(q.k) >= 0 ? 20 : (important.indexOf(q.k) >= 0 ? 6 : 1);
          }
          var dx = x + sz.w / 2 - cx, dy = y + sz.h / 2 - cy;
          var score = cost * 1e8 + li * 1e7 + dx * dx + dy * dy;   // clear first, then the preferred layout, then close by
          if (!best || score < best.score) best = { x: x, y: y, w: sz.w, h: sz.h, kind: kind, cost: cost, score: score, n: n };
        }
      }
    });
    return best;
  }

  function tileRects(n, panel) {
    var out = [], t = LAYOUTS[panel.kind];
    for (var i = 0; i < n; i++) {
      if (t.dir === 'g') { out.push({ x: panel.x + t.pad + (i % 2) * (t.w + t.gap), y: panel.y + t.pad + t.q + Math.floor(i / 2) * (t.h + t.gap), w: t.w, h: t.h }); continue; }
      out.push(t.dir === 'y' ? { x: panel.x + t.pad, y: panel.y + t.pad + t.q + i * (t.h + t.gap), w: t.w, h: t.h }
        : { x: panel.x + t.pad + i * (t.w + t.gap), y: panel.y + t.pad + t.q, w: t.w, h: t.h });
    }
    return out;
  }

  function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  // ---------- timeline sampling ----------
  function frameAt(run, t) {
    var fl = run.frames, f = t / run.dt;
    var i = Math.max(0, Math.min(fl.length - 1, Math.floor(f)));
    var j = Math.min(fl.length - 1, i + 1), a = Math.max(0, Math.min(1, f - i));
    var A = fl[i], B = fl[j];
    return A.map(function (u, k) {
      var v = B[k];
      return { x: u[0] + (v[0] - u[0]) * a, y: u[1] + (v[1] - u[1]) * a, hp: u[2], shield: u[3], alive: !!u[4], target: u[5], act: u[6] };
    });
  }
  function eventsBetween(run, t0, t1) {
    var ev = run.events, out = [];
    for (var k = 0; k < ev.length; k++) { var e = ev[k]; if (e.t > t1) break; if (e.t >= t0) out.push(e); }
    return out;
  }

  // ---------- primitives ----------
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function text(ctx, s, x, y, size, color, align, font, weight) {
    ctx.font = (weight || '700') + ' ' + size + 'px ' + (font || SANS);
    ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  function diamond(ctx, x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  }

  // Role glyphs: original simple pictograms, drawn white on the unit disc.
  function glyph(ctx, role, x, y, r, color) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, r * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var s = r * 0.55;
    if (role === 'tank') {
      ctx.beginPath(); ctx.moveTo(-s, -s * 0.8); ctx.lineTo(s, -s * 0.8); ctx.lineTo(s, s * 0.1);
      ctx.quadraticCurveTo(s * 0.8, s * 0.8, 0, s * 1.05); ctx.quadraticCurveTo(-s * 0.8, s * 0.8, -s, s * 0.1); ctx.closePath(); ctx.fill();
    } else if (role === 'fighter') {
      ctx.lineWidth = Math.max(3, r * 0.2);
      ctx.beginPath(); ctx.moveTo(-s, -s); ctx.lineTo(s, s); ctx.moveTo(s, -s); ctx.lineTo(-s, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 1.05, -s * 0.45); ctx.lineTo(-s * 0.45, -s * 1.05); ctx.moveTo(s * 1.05, -s * 0.45); ctx.lineTo(s * 0.45, -s * 1.05); ctx.stroke();
    } else if (role === 'marksman') {
      ctx.beginPath(); ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -s * 1.15); ctx.lineTo(0, s * 1.15); ctx.moveTo(-s * 1.15, 0); ctx.lineTo(s * 1.15, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (role === 'mage') {
      ctx.beginPath();
      for (var k = 0; k < 8; k++) { var a = -Math.PI / 2 + k * Math.PI / 4, rad = k % 2 ? s * 0.38 : s * 1.1; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
      ctx.closePath(); ctx.fill();
    } else if (role === 'support') {
      var b = s * 0.36;
      ctx.beginPath(); ctx.rect(-b, -s, 2 * b, 2 * s); ctx.rect(-s, -b, 2 * s, 2 * b); ctx.fill();
    }
    ctx.restore();
  }

  function unitDisc(ctx, team, role, x, y, r, alpha, hollow) {
    ctx.save(); ctx.globalAlpha = alpha;
    var fill = team === 'blue' ? C.blue : C.red, edge = team === 'blue' ? C.white : '#ffd6da';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (hollow) { ctx.setLineDash([8, 7]); ctx.lineWidth = 3; ctx.strokeStyle = fill; ctx.stroke(); ctx.setLineDash([]); glyph(ctx, role, x, y, r, fill); }
    else {
      ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.stroke();
      glyph(ctx, role, x, y, r, team === 'blue' ? C.white : '#2a0d10');
    }
    ctx.restore();
  }

  // ---------- panels ----------
  function drawTopBar(ctx, v) {
    ctx.fillStyle = C.panel; ctx.fillRect(0, 0, W, 72);
    ctx.fillStyle = C.line; ctx.fillRect(0, 72, W, 2);
    ctx.fillStyle = C.amber; diamond(ctx, 52, 36, 16); ctx.fill();
    text(ctx, 'BREAKPOINT', 82, 37, 32, C.text, 'left', MONO, '800');
    if (v.fight) {
      rr(ctx, 400, 12, 330, 60, 10); ctx.fillStyle = C.panel2; ctx.fill();
      ctx.fillStyle = C.amber; ctx.fillRect(400, 66, 330, 6);
      text(ctx, v.fight.id.replace('-', '_') + '.js', 426, 42, 28, C.text, 'left', MONO, '600');
      for (var k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.arc(658 + k * 22, 42, 7, 0, Math.PI * 2);
        ctx.fillStyle = k < v.fight.tier ? C.amber : C.line; ctx.fill();
      }
    }
    if (v.session) {
      var secs = Math.floor(v.session.time);   // one clock at a time: the session clock only while paused
      if (v.session.clock) text(ctx, '⏱ ' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'), 1560, 37, 30, C.text, 'left', MONO, '700');
      text(ctx, '▶ ' + v.session.runs, 1770, 37, 30, C.green, 'left', MONO, '700');
      for (var f = 0; f < v.session.total; f++) {
        var x = 1100 + f * 56;
        diamond(ctx, x, 37, 16);
        ctx.fillStyle = f < v.session.fixed ? C.green : (f === v.session.index ? C.amber : C.line); ctx.fill();
      }
    }
  }

  // Original arena: a lit grid floor with two spawn pads, a soft vignette, no lanes, towers or minimap.
  function drawArenaFloor(ctx, v) {
    var a = L.arena;
    ctx.save(); rr(ctx, a.x, a.y, a.w, a.h, 14); ctx.clip();
    var bg = ctx.createLinearGradient(a.x, a.y, a.x, a.y + a.h);
    bg.addColorStop(0, '#1f2328'); bg.addColorStop(1, '#191c20');
    ctx.fillStyle = bg; ctx.fillRect(a.x, a.y, a.w, a.h);
    // floor grid: thin lines every 60 world px, a brighter line every 4th
    for (var gx = 0; gx <= sim.WORLD.w; gx += 60) {
      ctx.fillStyle = gx % 240 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.028)'; ctx.fillRect(wx(gx) - 1, a.y, 2, a.h);
    }
    for (var gy = 0; gy <= sim.WORLD.h; gy += 60) {
      ctx.fillStyle = gy % 240 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.028)'; ctx.fillRect(a.x, wy(gy) - 1, a.w, 2);
    }
    // spawn pads: rounded platforms with a team-coloured rim and chevrons pointing at the middle
    [['blue', 175, 1], ['red', 1025, -1]].forEach(function (p) {
      var col = p[0] === 'blue' ? '56,182,255' : '255,79,94', px = wx(p[1]), py = wy(310), w = 300, h = 560;
      var glow = ctx.createRadialGradient(px, py, 20, px, py, 360);
      glow.addColorStop(0, 'rgba(' + col + ',0.13)'); glow.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = glow; ctx.fillRect(px - 380, py - 380, 760, 760);
      rr(ctx, px - w / 2, py - h / 2, w, h, 40); ctx.fillStyle = 'rgba(' + col + ',0.05)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(' + col + ',0.35)'; ctx.stroke();
      ctx.strokeStyle = 'rgba(' + col + ',0.22)'; ctx.lineWidth = 6;
      for (var c = -1; c <= 1; c++) {
        var cx = px + p[2] * (w / 2 + 40), cy = py + c * 70;
        ctx.beginPath(); ctx.moveTo(cx - p[2] * 14, cy - 18); ctx.lineTo(cx + p[2] * 8, cy); ctx.lineTo(cx - p[2] * 14, cy + 18); ctx.stroke();
      }
    });
    // centre ring
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(wx(600), wy(310), 120, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx(600), wy(310), 10, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
    // who is who, in words (no team logos)
    ctx.globalAlpha = 0.5;
    text(ctx, 'YOU', a.x + 30, a.y + a.h - 40, 46, C.blue, 'left', MONO, '800');
    text(ctx, 'ENEMY', a.x + a.w - 30, a.y + a.h - 40, 46, C.red, 'right', MONO, '800');
    ctx.globalAlpha = 1;
    // light vignette
    var vg = ctx.createRadialGradient(a.x + a.w / 2, a.y + a.h / 2, a.h * 0.45, a.x + a.w / 2, a.y + a.h / 2, a.w * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(a.x, a.y, a.w, a.h);
    ctx.restore();
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; rr(ctx, a.x, a.y, a.w, a.h, 14); ctx.stroke();
  }

  function warnSign(ctx, x, y, size, now) {   // a pulsing ⚠ with a dark outline, readable on any floor
    var k = 1 + 0.06 * Math.sin(now * 8);
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.font = '900 ' + size + 'px ' + SANS; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.1; ctx.strokeStyle = '#140405'; ctx.strokeText('⚠', 0, 0);
    ctx.fillStyle = '#ff4f5e'; ctx.fillText('⚠', 0, 0); ctx.restore();
  }

  var ROLE_TAG = { tank: 'TANK', fighter: 'FIGHTER', marksman: 'MARKSMAN', mage: 'MAGE', support: 'HEALER' };
  function tag(ctx, s, x, y, color, now) {   // a pill label with a dark outline, for tells above units
    ctx.font = '900 30px ' + SANS; var w = ctx.measureText(s).width + 28, k = 1 + 0.06 * Math.sin(now * 8);
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    rr(ctx, -w / 2, -22, w, 44, 22); ctx.fillStyle = 'rgba(12,13,15,0.92)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.stroke();
    text(ctx, s, 0, 1, 30, color, 'center', SANS, '900'); ctx.restore();
  }

  // ---------- declutter: tells and numbers are placed so they never cover a unit ----------
  // Obstacles: every live unit's disc with its HP bar (screen space).
  function unitRects(fr, units) {
    var out = [];
    fr.forEach(function (u, k) {
      if (!u.alive) return;
      var r = units[k].radius * S * 1.25, x = wx(u.x), y = wy(u.y);
      out.push({ k: k, x0: x - r - 8, y0: y - r - 26, x1: x + r + 8, y1: y + r + 8 });
    });
    return out;
  }
  function overlap(a, b) {
    var w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return w > 0 && h > 0 ? w * h : 0;
  }
  // Place a box of size w x h near an anchor: try the candidate centres in order, keep the first that covers no
  // unit and no box placed before it, else the one that covers least. Returns the placed rect.
  function placeBox(cands, w, h, obstacles, placed) {
    var a = L.arena, best = null;
    cands.forEach(function (c, i) {
      var r = { x0: c[0] - w / 2, y0: c[1] - h / 2, x1: c[0] + w / 2, y1: c[1] + h / 2 };
      var cost = i;
      obstacles.forEach(function (o) { cost += overlap(r, o) * 50; });
      placed.forEach(function (o) { cost += overlap(r, o) * 50; });
      LABELS.forEach(function (o) { cost += overlap(r, o) * 20; });
      var out = Math.max(0, a.x + 6 - r.x0) + Math.max(0, r.x1 - (a.x + a.w - 6)) + Math.max(0, a.y + 6 - r.y0) + Math.max(0, r.y1 - (a.y + a.h - 6));
      cost += out * 400;
      if (!best || cost < best.cost) best = { cost: cost, r: r, cx: c[0], cy: c[1] };
    });
    placed.push(best.r);
    return best;
  }
  // Candidate centres around a unit (ring radius ar): straight above first, then higher, the sides, below.
  function aroundUnit(x, y, ar, w, h) {
    var up = y - ar - 34 - h / 2;
    return [[x, up], [x, up - 46], [x - w / 2 - 20, up + 10], [x + w / 2 + 20, up + 10], [x - ar - 24 - w / 2, y], [x + ar + 24 + w / 2, y],
      [x, y + ar + 22 + h / 2], [x, up - 92], [x - w / 2 - 20, up - 40], [x + w / 2 + 20, up - 40]];
  }
  var overlayRects = [];   // what the last fight frame placed (tags, ⚠), so the numbers can keep clear of them

  function drawFight(ctx, v) {
    var run = v.run, t = v.t, units = run.units;
    var fr = frameAt(run, t);
    var a = L.arena, pulse = 0.5 + 0.5 * Math.sin(v.now * 8), warns = [], tags = [];
    ctx.save(); rr(ctx, a.x, a.y, a.w, a.h, 14); ctx.clip();

    // telegraphed blasts: a thick pulsing warning ring with a big ⚠, filling up until it lands
    // a caster with a 'hold' tell (fight 4) draws its blast violet, so it never reads as fight 2's orange trap
    var holders = (v.fight && v.fight.tells || []).filter(function (tl) { return tl.type === 'hold' || tl.type === 'ready'; })
      .map(function (tl) { var j = -1; units.forEach(function (u, i) { if (u.id === tl.unit) j = i; }); return j; });
    run.events.forEach(function (e) {
      if (e.type === 'blast-warn' && t >= e.t && t < e.landT) {
        var p = (t - e.t) / (e.landT - e.t), held = holders.indexOf(e.from) >= 0, rgb = held ? '197,139,255' : '255,138,61';
        ctx.beginPath(); ctx.arc(wx(e.x), wy(e.y), e.r * S, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.14 + 0.2 * p + 0.08 * pulse) + ')'; ctx.fill();
        ctx.lineWidth = 8 + 5 * pulse; ctx.strokeStyle = held ? C.hold : C.blast; ctx.setLineDash(held ? [6, 10] : [22, 14]); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(wx(e.x), wy(e.y), e.r * S * p, 0, Math.PI * 2); ctx.fillStyle = 'rgba(' + rgb + ',0.35)'; ctx.fill();
        var R0 = e.r * S, cx0 = wx(e.x), cy0 = wy(e.y);
        warns.push({ x: cx0, y: cy0, cands: [[cx0, cy0], [cx0, cy0 - R0 * 0.55], [cx0 - R0 * 0.55, cy0], [cx0 + R0 * 0.55, cy0], [cx0, cy0 + R0 * 0.55],
          [cx0, cy0 - R0 - 50], [cx0 - R0 - 40, cy0], [cx0 + R0 + 40, cy0], [cx0, cy0 + R0 + 50]] });
      }
      if (e.type === 'blast' && t >= e.t && t < e.t + 0.4) {
        var q = (t - e.t) / 0.4;
        ctx.beginPath(); ctx.arc(wx(e.x), wy(e.y), e.r * S * (1 + q * 0.3), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,200,120,' + (0.7 * (1 - q)) + ')'; ctx.fill();
      }
    });

    // heal beams, attack tracers, shield pops (recent events only)
    eventsBetween(run, t - 0.3, t).forEach(function (e) {
      var age = (t - e.t) / 0.3;
      if (e.type === 'heal') {
        var s = fr[e.from], d = fr[e.to];
        ctx.strokeStyle = 'rgba(109,255,160,' + (0.9 * (1 - age)) + ')'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(wx(s.x), wy(s.y)); ctx.lineTo(wx(d.x), wy(d.y)); ctx.stroke();
      } else if (e.type === 'hit' && age < 0.6) {
        var p1 = fr[e.from], p2 = fr[e.to];
        var col = units[e.from].team === 'blue' ? '255,255,255' : '255,120,130';
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.8 * (1 - age / 0.6)) + ')'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(wx(p1.x), wy(p1.y)); ctx.lineTo(wx(p2.x), wy(p2.y)); ctx.stroke();
      } else if (e.type === 'shield') {
        var sd = fr[e.to];
        ctx.strokeStyle = 'rgba(155,231,255,' + (1 - age) + ')'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(wx(sd.x), wy(sd.y), 60 + age * 30, 0, Math.PI * 2); ctx.stroke();
      }
    });

    // tells: an enemy's aim line, e.g. a diver heading for our backline, with a big pulsing ⚠ on the victim
    (v.fight && v.fight.tells || []).forEach(function (tl) {
      var k = -1; units.forEach(function (u, i) { if (u.id === tl.unit) k = i; });
      if (k >= 0 && tl.type !== 'aim') { otherTell(tl, k); return; }
      if (tl.type !== 'aim') return;
      if (k < 0 || !fr[k].alive || fr[k].target < 0 || !fr[fr[k].target].alive) return;
      var s0 = fr[k], s1 = fr[s0.target];
      ctx.strokeStyle = 'rgba(255,79,94,' + (0.65 + 0.35 * pulse) + ')'; ctx.lineWidth = 10 + 4 * pulse; ctx.setLineDash([26, 16]);
      ctx.beginPath(); ctx.moveTo(wx(s0.x), wy(s0.y)); ctx.lineTo(wx(s1.x), wy(s1.y)); ctx.stroke(); ctx.setLineDash([]);
      // the ⚠ sits just past the victim, on the far side from the attacker
      var dx = s1.x - s0.x, dy = s1.y - s0.y, dl = Math.sqrt(dx * dx + dy * dy) || 1, vx = wx(s1.x), vy = wy(s1.y);
      var ar = units[s0.target].radius * S * 1.25;
      warns.push({ x: vx, y: vy, unit: s0.target, cands: [[vx + dx / dl * 110, vy + dy / dl * 110]].concat(aroundUnit(vx, vy, ar, 100, 100)) });
    });

    // ready: an enemy caster holding a big blast (until its first cast); alone: our unit far from every ally;
    // shield: where our healer's one shield went, then NO SHIELD over the healer for the rest of the fight
    function otherTell(tl, k) {
      var u = fr[k], info = units[k], r = info.radius * S * 1.25, x = wx(u.x), y = wy(u.y);
      if (tl.type === 'ready' || tl.type === 'hold') {
        // held until its first blast lands: a violet hexagon (not fight 2's orange circle) and a HOLDING tag
        var landed = run.events.filter(function (e) { return e.type === 'blast' && e.from === k; })[0];
        if (!u.alive || (landed && t >= landed.t)) return;
        var hr = r + 20 + 6 * pulse, rot = v.now * 0.8;
        ctx.beginPath();
        for (var hk = 0; hk <= 6; hk++) { var ha = rot + hk * Math.PI / 3; ctx.lineTo(x + Math.cos(ha) * hr, y + Math.sin(ha) * hr); }
        ctx.strokeStyle = 'rgba(197,139,255,' + (0.7 + 0.3 * pulse) + ')'; ctx.lineWidth = 8; ctx.stroke();
        tags.push(['HOLDING BLAST', k, C.hold]);
      } else if (tl.type === 'alone') {
        if (!u.alive) return;
        var near = Infinity;
        fr.forEach(function (o, j) { if (j !== k && o.alive && units[j].team === info.team) near = Math.min(near, Math.hypot(o.x - u.x, o.y - u.y)); });
        if (near < 260) return;
        ctx.beginPath(); ctx.arc(x, y, r + 24 + 8 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,79,94,' + (0.6 + 0.4 * pulse) + ')'; ctx.lineWidth = 7; ctx.setLineDash([18, 12]); ctx.stroke(); ctx.setLineDash([]);
        tags.push(['ALONE', k, '#ff6b78']);
      } else if (tl.type === 'shield') {
        var sh = run.events.filter(function (e) { return e.type === 'shield' && e.from === k && t >= e.t; })[0];
        if (!sh) return;
        var on = fr[sh.to];
        if (t < sh.t + 1.8 && on.alive) tags.push(['SHIELD → OUR ' + ROLE_TAG[units[sh.to].role], sh.to, C.shield]);
        else if (u.alive) tags.push(['NO SHIELD', k, '#9aa3ad']);
      }
    }

    // focus line for the highlighted unit(s)
    (v.highlight && v.highlight.length <= 2 ? v.highlight : []).forEach(function (k) {
      var u = fr[k]; if (!u.alive || u.target < 0) return;
      var tg = fr[u.target];
      ctx.strokeStyle = C.amber; ctx.lineWidth = 5; ctx.setLineDash([16, 12]);
      ctx.beginPath(); ctx.moveTo(wx(u.x), wy(u.y)); ctx.lineTo(wx(tg.x), wy(tg.y)); ctx.stroke(); ctx.setLineDash([]);
    });

    // soft shadows under live units
    fr.forEach(function (u, k) {
      if (!u.alive) return;
      var r = units[k].radius * S * 1.25;
      ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(wx(u.x) + 4, wy(u.y) + r * 0.85, r * 1.05, r * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
    // units: dead markers, then live discs with HP bars
    fr.forEach(function (u, k) {
      var info = units[k], r = info.radius * S * 1.25, x = wx(u.x), y = wy(u.y);
      if (!u.alive) {
        ctx.strokeStyle = info.team === 'blue' ? 'rgba(56,182,255,0.45)' : 'rgba(255,79,94,0.45)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(x - 18, y - 18); ctx.lineTo(x + 18, y + 18); ctx.moveTo(x + 18, y - 18); ctx.lineTo(x - 18, y + 18); ctx.stroke();
        return;
      }
      if ((v.highlight || []).indexOf(k) >= 0) {
        ctx.beginPath(); ctx.arc(x, y, r + 14 + pulse * 6, 0, Math.PI * 2); ctx.strokeStyle = C.amber; ctx.lineWidth = 6; ctx.stroke();
      }
      unitDisc(ctx, info.team, info.role, x, y, r, 1, false);
      if (u.shield > 0) { ctx.beginPath(); ctx.arc(x, y, r + 7, 0, Math.PI * 2); ctx.strokeStyle = C.shield; ctx.lineWidth = 6; ctx.stroke(); }
      var bw = r * 2 + 8, frac = Math.max(0, u.hp / info.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - bw / 2, y - r - 22, bw, 12);
      ctx.fillStyle = frac > 0.5 ? (info.team === 'blue' ? C.blue : C.red) : (frac > 0.25 ? C.amber : '#ff3b3b');
      ctx.fillRect(x - bw / 2 + 2, y - r - 20, (bw - 4) * frac, 8);
    });
    // tells: placed clear of every unit (and of each other); a tag keeps a short stem to its own unit
    var obstacles = unitRects(fr, units), placed = [];
    tags.forEach(function (g) {
      var k2 = g[1], u2 = fr[k2], ar = units[k2].radius * S * 1.25, ux = wx(u2.x), uy = wy(u2.y);
      ctx.font = '900 30px ' + SANS; var w = ctx.measureText(g[0]).width + 36, h = 50;
      var spot = placeBox(aroundUnit(ux, uy, ar, w, h), w, h, obstacles, placed);
      var sx = Math.max(spot.r.x0 + 20, Math.min(spot.r.x1 - 20, ux)), sy = spot.cy < uy ? spot.r.y1 - 4 : spot.r.y0 + 4;
      var dx = sx - ux, dy = sy - uy, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      ctx.strokeStyle = g[2]; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ux + dx / dl * (ar + 4), uy + dy / dl * (ar + 4)); ctx.stroke();
      tag(ctx, g[0], spot.cx, spot.cy, g[2], v.now);
    });
    warns.forEach(function (wn) {
      var spot = placeBox(wn.cands, 96, 92, obstacles, placed);
      warnSign(ctx, spot.cx, spot.cy, 96, v.now);
    });
    overlayRects = placed;
    ctx.restore();
  }

  // Floating combat numbers: drawn last over the arena, big, with a dark outline. Heals green, big hits
  // white on enemies and red on us. Small chip damage is left out so the numbers stay readable.
  function drawNumbers(ctx, v) {
    if (!v.run) return;
    var run = v.run, t = v.t, units = run.units, fr = frameAt(run, t), a = L.arena;
    ctx.save(); rr(ctx, a.x, a.y, a.w, a.h, 14); ctx.clip();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // damage first, heals on top (a busy healer is the clue in fight 1)
    var list = eventsBetween(run, t - 0.85, t).filter(function (e) { return e.type === 'heal' || ((e.type === 'hit' || e.type === 'blast-hit') && e.amt >= 200); });
    list.sort(function (p, q) { return (p.type === 'heal') - (q.type === 'heal'); });
    // each number takes the first spot (rising, then sideways) that covers no unit, tag, ⚠ or earlier number
    var obstacles = unitRects(fr, units).filter(function (o) { return fr[o.k].alive; }), placed = overlayRects.slice();
    list.forEach(function (e) {
      var heal = e.type === 'heal';
      var age = (t - e.t) / 0.85, d = fr[e.to], big = e.amt >= 150;
      var size = big ? 64 : 46, side = heal ? 72 : -72, hx = wx(d.x) + side, hy = Math.max(a.y + size * 0.6, wy(d.y) - 64 - age * 50);
      var col = heal ? C.heal : (units[e.to].team === 'blue' ? '#ff6b78' : C.white);
      var s = (heal ? '+' : '-') + e.amt;
      ctx.font = '900 ' + size + 'px ' + SANS; var w = ctx.measureText(s).width + 8, h = size * 0.82;
      var cands = [];
      [0, -1, 1, -2, 2, -3].forEach(function (n) { cands.push([hx, hy + n * (h + 4)]); });
      cands.push([hx + side * 1.4, hy], [hx - side * 2.4, hy], [hx + side * 1.4, hy - h - 4], [hx - side * 2.4, hy - h - 4]);
      var spot = placeBox(cands, w, h, obstacles, placed);
      ctx.globalAlpha = Math.min(1, (1 - age) * 1.6);
      ctx.lineWidth = size * 0.2; ctx.strokeStyle = '#08090b';
      ctx.strokeText(s, spot.cx, spot.cy); ctx.fillStyle = col; ctx.fillText(s, spot.cx, spot.cy);
    });
    ctx.restore();
  }

  function drawWatches(ctx, v) {
    var p = L.watches;
    rr(ctx, p.x, p.y, p.w, p.h, 14); ctx.fillStyle = C.panel; ctx.fill();
    text(ctx, 'HP', p.x + 24, p.y + 32, 24, C.muted, 'left', MONO, '800');
    text(ctx, 'YOU', p.x + p.w - 24, p.y + 32, 24, C.blue, 'right', MONO, '800');
    text(ctx, 'ENEMY', p.x + p.w - 24, p.y + 80 + 5 * 64 + 4, 24, C.red, 'right', MONO, '800');
    if (!v.run) return;
    var fr = frameAt(v.run, v.t), units = v.run.units;
    var order = units.map(function (u, k) { return k; });
    order.forEach(function (k, row) {
      var u = units[k], f = fr[k], y = p.y + 84 + row * 64 + (u.team === 'red' ? 40 : 0);
      unitDisc(ctx, u.team, u.role, p.x + 44, y, 22, f.alive ? 1 : 0.3, false);
      var bx = p.x + 82, bw = p.w - 110, frac = Math.max(0, f.hp / u.maxHp);
      ctx.fillStyle = '#15171a'; rr(ctx, bx, y - 13, bw, 26, 6); ctx.fill();
      if (f.alive) {
        ctx.fillStyle = u.team === 'blue' ? C.blue : C.red;
        rr(ctx, bx + 3, y - 10, Math.max(6, (bw - 6) * frac), 20, 5); ctx.fill();
        if (f.shield > 0) { ctx.fillStyle = C.shield; ctx.fillRect(bx + 3 + (bw - 6) * frac, y - 10, Math.min(bw * 0.3, f.shield / u.maxHp * (bw - 6)), 20); }
      } else {
        ctx.strokeStyle = '#5a5f66'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bx + 10, y); ctx.lineTo(bx + bw - 10, y); ctx.stroke();
      }
      if ((v.highlight || []).indexOf(k) >= 0) { ctx.strokeStyle = C.amber; ctx.lineWidth = 3; rr(ctx, p.x + 12, y - 28, p.w - 24, 56, 10); ctx.stroke(); }
    });
    ctx.fillStyle = C.line; ctx.fillRect(p.x + 20, p.y + 80 + 5 * 64 - 14, p.w - 40, 2);
    if (!v.run) return;
  }

  function drawTimeline(ctx, v) {
    ctx.fillStyle = C.panel; ctx.fillRect(0, 842, W, H - 842);
    ctx.fillStyle = C.line; ctx.fillRect(0, 842, W, 2);
    // rewind button
    var rw = L.rewind;
    rr(ctx, rw.x, rw.y, rw.w, rw.h, 16); ctx.fillStyle = v.canRewind ? C.panel2 : '#1f2124'; ctx.fill();
    ctx.save(); ctx.translate(rw.x + rw.w / 2, rw.y + rw.h / 2); ctx.fillStyle = v.canRewind ? C.text : '#4a4e55';
    for (var k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(-6 + k * 30 - 14, 0); ctx.lineTo(16 + k * 30 - 14, -24); ctx.lineTo(16 + k * 30 - 14, 24); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    // gutter strip with time ticks
    var g = L.gutter, tr = L.track;
    rr(ctx, g.x - 10, g.y, g.w + 20, g.h, 12); ctx.fillStyle = '#1b1d20'; ctx.fill();
    rr(ctx, tr.x, tr.y, tr.w, tr.h, 10); ctx.fillStyle = '#15171a'; ctx.fill();
    for (var s = 0; s <= 10; s++) {
      var x = tx(s);
      ctx.fillStyle = '#3d4147'; ctx.fillRect(x - 1, tr.y + tr.h + 4, 2, 10);
      if (s % 2 === 0) text(ctx, s + 's', x, tr.y + tr.h + 28, 20, C.muted, 'center', MONO, '600');
    }
    if (v.run) {
      // played part of the track, coloured by who is ahead
      var end = Math.min(v.t, v.run.endT);
      ctx.fillStyle = v.trackColor || C.blueDark; rr(ctx, tr.x + 3, tr.y + 6, Math.max(0, tx(end) - tr.x - 6), tr.h - 12, 6); ctx.fill();
      if (v.oldEnd) { // where the original timeline crashed
        var gx = tx(v.oldEnd);
        ctx.strokeStyle = C.red; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(gx - 12, tr.y + 10); ctx.lineTo(gx + 12, tr.y + tr.h - 10); ctx.moveTo(gx + 12, tr.y + 10); ctx.lineTo(gx - 12, tr.y + tr.h - 10); ctx.stroke();
      } else if (v.run.winner === 'red' && v.t >= v.run.endT) {
        var cx = tx(v.run.endT);
        ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(cx, tr.y + tr.h / 2, 14, 0, Math.PI * 2); ctx.fill();
      }
      // playhead
      var px = tx(v.t);
      ctx.fillStyle = C.white; ctx.fillRect(px - 3, g.y + 4, 6, tr.y + tr.h - g.y);
      ctx.beginPath(); ctx.moveTo(px - 14, tr.y + tr.h + 2); ctx.lineTo(px + 14, tr.y + tr.h + 2); ctx.lineTo(px, tr.y + tr.h - 14); ctx.closePath(); ctx.fill();
    }
    // breakpoints
    (v.breakpoints || []).forEach(function (bp) {
      var p = diamondPos(bp.decision), pulse = 0.5 + 0.5 * Math.sin(v.now * 5 + bp.index);
      // one highlight style for "look here" (guide, hint, open): a pulsing white halo
      var r = bp.glow ? 26 + pulse * 7 : 26;
      if (bp.glow) { ctx.globalAlpha = 0.35 + 0.35 * pulse; ctx.strokeStyle = C.white; ctx.lineWidth = 6; diamond(ctx, p.x, p.y, r + 14); ctx.stroke(); ctx.globalAlpha = 1; }
      // states: amber = untouched, white with a dot = changed but not run yet, green tick = BUILD PASSED,
      // red cross badge = a change here already failed (whole diamond red when nothing is left to try)
      var fill = bp.passed ? C.green : (bp.pending ? C.white : (bp.exhausted ? '#7a2b33' : C.amber));
      ctx.fillStyle = fill; diamond(ctx, p.x, p.y, r); ctx.fill();
      ctx.strokeStyle = '#1b1d20'; ctx.lineWidth = 4; diamond(ctx, p.x, p.y, r); ctx.stroke();
      if (bp.passed) { ctx.strokeStyle = '#0d3b1d'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(p.x - 11, p.y); ctx.lineTo(p.x - 3, p.y + 9); ctx.lineTo(p.x + 12, p.y - 9); ctx.stroke(); }
      else if (bp.pending) { ctx.fillStyle = C.blueDark; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill(); }
      if (bp.failed && !bp.passed) {
        var bx = p.x + r * 0.75, by = p.y - r * 0.75;
        ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C.white; ctx.lineWidth = 4; ctx.beginPath();
        ctx.moveTo(bx - 6, by - 6); ctx.lineTo(bx + 6, by + 6); ctx.moveTo(bx + 6, by - 6); ctx.lineTo(bx - 6, by + 6); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,197,66,0.35)'; ctx.fillRect(p.x - 1, p.y + r, 2, L.track.y - p.y - r);
    });
    // run button
    // RUN is dim until a change is picked, then glows and pulses as the obvious next action
    var rb = L.run, live = v.runReady, glow = live ? 0.5 + 0.5 * Math.sin(v.now * 6) : 0;
    if (live) {
      ctx.globalAlpha = 0.35 + 0.4 * glow; var gw = 8 + glow * 14;
      rr(ctx, rb.x - gw, rb.y - gw, rb.w + 2 * gw, rb.h + 2 * gw, 30); ctx.fillStyle = C.green; ctx.fill(); ctx.globalAlpha = 1;
    }
    rr(ctx, rb.x, rb.y, rb.w, rb.h, 20); ctx.fillStyle = live ? '#62f08f' : '#1f2722'; ctx.fill();
    if (live) { ctx.strokeStyle = C.white; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.fillStyle = live ? '#0c2a16' : '#34423a';
    ctx.beginPath(); ctx.moveTo(rb.x + 70, rb.y + 50); ctx.lineTo(rb.x + 140, rb.y + 95); ctx.lineTo(rb.x + 70, rb.y + 140); ctx.closePath(); ctx.fill();
    text(ctx, 'RUN', rb.x + 170, rb.y + rb.h / 2 + 4, 76, live ? '#0c2a16' : '#34423a', 'left', MONO, '800');
  }

  // ---------- option tiles ----------
  function arrow(ctx, x0, y0, x1, y1, col) {   // a short arrow with a filled head at (x1, y1)
    var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d, hl = Math.min(16, d * 0.6);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hl * 0.6, y1 - uy * hl * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hl - uy * hl * 0.6, y1 - uy * hl + ux * hl * 0.6);
    ctx.lineTo(x1 - ux * hl + uy * hl * 0.6, y1 - uy * hl - ux * hl * 0.6); ctx.closePath(); ctx.fill();
  }
  function icon(ctx, name, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function cross(cx, cy, r) {   // ticks stay inside r + 6, so the icon never spills past its tile
      ctx.strokeStyle = C.amber; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r - 6, cy); ctx.lineTo(cx - r + 10, cy); ctx.moveTo(cx + r - 10, cy); ctx.lineTo(cx + r + 6, cy);
      ctx.moveTo(cx, cy - r - 6); ctx.lineTo(cx, cy - r + 10); ctx.moveTo(cx, cy + r - 10); ctx.lineTo(cx, cy + r + 6); ctx.stroke();
    }
    if (name.indexOf('focus-') === 0) {
      unitDisc(ctx, 'red', name.slice(6) === 'support' ? 'support' : name.slice(6), 0, 0, s * 0.38, 1, false);
      cross(0, 0, s * 0.5);
    } else if (name === 'nearest') {
      unitDisc(ctx, 'red', 'tank', s * 0.25, 0, s * 0.32, 1, false);
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(-s * 0.6, 0, s * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.amber; ctx.lineWidth = 6; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(-s * 0.38, 0); ctx.lineTo(-s * 0.1, 0); ctx.stroke(); ctx.setLineDash([]);
    } else if (name === 'lowest') {
      ctx.fillStyle = '#15171a'; rr(ctx, -s * 0.7, -s * 0.15, s * 1.4, s * 0.3, 8); ctx.fill();
      ctx.fillStyle = '#ff3b3b'; rr(ctx, -s * 0.66, -s * 0.11, s * 0.3, s * 0.22, 6); ctx.fill();
      cross(-s * 0.5, 0, s * 0.3);
    } else if (name === 'back') {
      ctx.fillStyle = C.text;
      ctx.beginPath(); ctx.moveTo(-s * 0.7, 0); ctx.lineTo(-s * 0.1, -s * 0.5); ctx.lineTo(-s * 0.1, -s * 0.2); ctx.lineTo(s * 0.7, -s * 0.2);
      ctx.lineTo(s * 0.7, s * 0.2); ctx.lineTo(-s * 0.1, s * 0.2); ctx.lineTo(-s * 0.1, s * 0.5); ctx.closePath(); ctx.fill();
    } else if (name === 'go') {
      ctx.fillStyle = C.text;
      ctx.beginPath(); ctx.moveTo(s * 0.7, 0); ctx.lineTo(s * 0.1, -s * 0.5); ctx.lineTo(s * 0.1, -s * 0.2); ctx.lineTo(-s * 0.7, -s * 0.2);
      ctx.lineTo(-s * 0.7, s * 0.2); ctx.lineTo(s * 0.1, s * 0.2); ctx.lineTo(s * 0.1, s * 0.5); ctx.closePath(); ctx.fill();
    } else if (name === 'wait') {
      ctx.strokeStyle = C.text; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.38); ctx.moveTo(0, 0); ctx.lineTo(s * 0.28, s * 0.12); ctx.stroke();
    } else if (name === 'fight') {
      glyph(ctx, 'fighter', 0, 0, s * 0.75, C.text);
    } else if (name === 'group') {   // three of ours, each with an arrow pulling in to the tank in the middle
      glyph(ctx, 'tank', 0, s * 0.2, s * 0.5, C.text);
      [[-0.85, -0.45], [0.85, -0.45], [0, -0.8]].forEach(function (p) {   // all above the tank: clear of the label
        var px = p[0] * s, py = p[1] * s;
        ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(px, py, s * 0.15, 0, Math.PI * 2); ctx.fill();
        var ty = s * 0.2; arrow(ctx, px * 0.72, ty + (py - ty) * 0.72, px * 0.38, ty + (py - ty) * 0.38, C.green);
      });
    } else if (name === 'team-back') {   // three of ours, each with an arrow pointing back (left, toward our side)
      [-0.55, 0, 0.55].forEach(function (q) {
        ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(s * 0.55, q * s, s * 0.15, 0, Math.PI * 2); ctx.fill();
        arrow(ctx, s * 0.32, q * s, -s * 0.7, q * s, C.text);
      });
    } else if (name === 'bait') {    // our tank walks under a blast circle alone
      ctx.strokeStyle = C.blast; ctx.lineWidth = 6; ctx.setLineDash([10, 7]);
      ctx.beginPath(); ctx.arc(s * 0.1, -s * 0.05, s * 0.62, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      unitDisc(ctx, 'blue', 'tank', s * 0.1, -s * 0.05, s * 0.3, 1, false);
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(-s * 0.98, -s * 0.2, s * 0.13, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(-s * 0.98, s * 0.18, s * 0.13, 0, Math.PI * 2); ctx.fill();
    } else if (name.indexOf('shield') === 0) {   // shield, shield-mage, shield-marksman
      var who = name.slice(7) || 'tank';
      unitDisc(ctx, 'blue', who, 0, 0, s * 0.36, 1, false);
      ctx.strokeStyle = C.shield; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, s * 0.56, 0, Math.PI * 2); ctx.stroke();
      if (!name.slice(7)) { text(ctx, '?', s * 0.55, -s * 0.5, s * 0.5, C.shield, 'center', SANS, '900'); }
    } else if (name === 'guard') {
      unitDisc(ctx, 'blue', 'marksman', s * 0.25, s * 0.1, s * 0.3, 1, false);
      glyph(ctx, 'tank', -s * 0.25, -s * 0.05, s * 0.72, C.shield);
    }
    ctx.restore();
  }

  function drawTiles(ctx, v) {
    if (!v.tiles) return;
    var P = v.tiles.panel, rects = tileRects(v.tiles.options.length, P), t = LAYOUTS[P.kind];
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24;
    rr(ctx, P.x, P.y, P.w, P.h, 20); ctx.fillStyle = 'rgba(16,17,20,0.94)'; ctx.fill(); ctx.restore();
    rr(ctx, P.x, P.y, P.w, P.h, 20); ctx.strokeStyle = C.amber; ctx.lineWidth = 3; ctx.stroke();
    if (v.tiles.question) {
      var qs = 36; ctx.font = '800 ' + qs + 'px ' + SANS;
      while (qs > 22 && ctx.measureText(v.tiles.question).width > P.w - 2 * t.pad) { qs -= 2; ctx.font = '800 ' + qs + 'px ' + SANS; }
      text(ctx, v.tiles.question, P.x + P.w / 2, P.y + t.pad + t.q / 2 - 4, qs, C.amber, 'center', SANS, '800');
    }
    v.tiles.options.forEach(function (o, i) {
      var r = rects[i], isDefault = i === v.tiles.defaultIndex, chosen = i === v.tiles.chosen && !isDefault;
      var tried = v.tiles.tried && v.tiles.tried.indexOf(i) >= 0, wide = r.w > r.h * 2;
      ctx.save(); if (tried) ctx.globalAlpha = 0.45;
      rr(ctx, r.x, r.y, r.w, r.h, 16);
      ctx.fillStyle = chosen ? '#16402a' : C.panel2; ctx.fill();
      ctx.lineWidth = chosen ? 7 : 4; ctx.strokeStyle = chosen ? C.green : (isDefault ? '#9aa0a8' : (tried ? C.red : C.amber));
      if (isDefault) ctx.setLineDash([12, 9]);
      ctx.stroke(); ctx.setLineDash([]);
      // labels shrink to fit their tile (never under the icon, never past the edge); the CURRENT chip keeps its corner
      var room = wide ? r.w - 128 : r.w - 20, ls = wide ? (isDefault ? 32 : 36) : 32;   // a default label sits below its CURRENT chip
      ctx.font = '800 ' + ls + 'px ' + SANS;
      while (ls > 18 && ctx.measureText(o.label).width > room) { ls -= 2; ctx.font = '800 ' + ls + 'px ' + SANS; }
      if (wide) { icon(ctx, o.icon, r.x + 56, r.y + r.h / 2, 64); text(ctx, o.label, r.x + 112, r.y + r.h / 2 + (isDefault ? 14 : 2), ls, C.text, 'left', SANS, '800'); }
      else { icon(ctx, o.icon, r.x + r.w / 2, r.y + 60, 60); text(ctx, o.label, r.x + r.w / 2, r.y + r.h - 22, ls, C.text, 'center', SANS, '800'); }
      ctx.restore();
      if (isDefault) { // the call the team made: labelled, not greyed out (top-right on wide tiles)
        var tgx = wide ? r.x + r.w - 100 : r.x + 8;
        rr(ctx, tgx, r.y + 6, 92, 24, 7); ctx.fillStyle = '#3a3d42'; ctx.fill();
        text(ctx, 'CURRENT', tgx + 46, r.y + 19, 15, C.text, 'center', MONO, '800');
      }
      if (tried) {
        var bx = r.x + r.w - 22, by = r.y + 22;
        ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C.white; ctx.lineWidth = 5; ctx.beginPath();
        ctx.moveTo(bx - 7, by - 7); ctx.lineTo(bx + 7, by + 7); ctx.moveTo(bx + 7, by - 7); ctx.lineTo(bx - 7, by + 7); ctx.stroke();
      }
      if (v.tiles.hint === i) { ctx.strokeStyle = 'rgba(255,197,66,' + (0.5 + 0.5 * Math.sin(v.now * 6)) + ')'; ctx.lineWidth = 6; rr(ctx, r.x - 8, r.y - 8, r.w + 16, r.h + 16, 22); ctx.stroke(); }
    });
  }

  function drawPointer(ctx, p, now) {
    if (!p) return;
    var bob = Math.sin(now * 5) * 14;
    ctx.save(); ctx.translate(p.x, p.y - 70 + bob);
    ctx.fillStyle = C.white; ctx.strokeStyle = '#111'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 40); ctx.lineTo(-22, 0); ctx.lineTo(-8, 0); ctx.lineTo(-8, -34); ctx.lineTo(8, -34); ctx.lineTo(8, 0); ctx.lineTo(22, 0); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  function banner(ctx, msg, color, dark, sub, k, why) {
    var a = L.arena, h = why ? 250 : 170, y = a.y + a.h / 2 - h / 2;
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 4);
    ctx.fillStyle = dark; ctx.fillRect(a.x, y, a.w, h);
    ctx.fillStyle = color; ctx.fillRect(a.x, y, 14, h); ctx.fillRect(a.x, y, a.w, 6); ctx.fillRect(a.x, y + h - 6, a.w, 6);
    text(ctx, msg, a.x + a.w / 2, y + (sub || why ? 66 : h / 2), 76, C.white, 'center', MONO, '800');
    if (why) {   // the reason, as big as fits on one line
      var ws = 48; ctx.font = '700 ' + ws + 'px ' + SANS;
      while (ws > 28 && ctx.measureText(why).width > a.w - 80) { ws -= 2; ctx.font = '700 ' + ws + 'px ' + SANS; }
      ctx.globalAlpha = Math.min(1, Math.max(0, (k - 0.25) * 3)); text(ctx, why, a.x + a.w / 2, y + 150, ws, '#ffd9dc', 'center', SANS, '700'); ctx.globalAlpha = Math.min(1, k * 4);
    }
    if (sub) text(ctx, sub, a.x + a.w / 2, y + (why ? 206 : 128), 30, 'rgba(255,255,255,0.75)', 'center', MONO, '600');
    ctx.restore();
  }

  function drawOverlays(ctx, v) {
    var a = L.arena;
    if (v.paused) {
      rr(ctx, a.x + 56, a.y + 16, 190, 50, 10); ctx.fillStyle = 'rgba(255,197,66,0.18)'; ctx.fill();
      ctx.fillStyle = C.amber; ctx.fillRect(a.x + 76, a.y + 28, 9, 26); ctx.fillRect(a.x + 92, a.y + 28, 9, 26);
      text(ctx, 'PAUSED', a.x + 116, a.y + 42, 26, C.amber, 'left', MONO, '800');
    }
    if (v.instruction) {
      var it = v.instruction, iw = 900, ix = a.x + a.w / 2;
      var col = it.tone === 'go' ? C.green : (it.tone === 'hint' ? C.green : (it.tone === 'retry' ? '#ff8a94' : C.text));
      var iy = a.y + a.h - 90;   // bottom of the arena: keeps the top (where healers and divers sit) clear
      rr(ctx, ix - iw / 2, iy, iw, 70, 16); ctx.fillStyle = 'rgba(10,11,13,0.86)'; ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
      text(ctx, it.text, ix, iy + 36, 40, col, 'center', SANS, '800');
    }
    if (v.speedLabel) {
      rr(ctx, a.x + a.w - 250, a.y + 16, 230, 54, 10); ctx.fillStyle = v.slowmo ? 'rgba(255,197,66,0.9)' : 'rgba(56,182,255,0.25)'; ctx.fill();
      text(ctx, v.speedLabel, a.x + a.w - 135, a.y + 44, 30, v.slowmo ? '#1b1300' : C.text, 'center', MONO, '800');
    }
    if (v.banner) {
      var b = v.banner;
      if (b.kind === 'crash') banner(ctx, '✖ ' + b.text, C.red, 'rgba(90,14,22,0.94)', b.sub, b.k);
      if (b.kind === 'failed') banner(ctx, '✖ Tests failed', C.red, 'rgba(90,14,22,0.94)', b.sub, b.k, b.why);
    }
  }

  function draw(ctx, v) {
    var SC = BP.screens;
    ctx.setTransform(v.scale || 1, 0, 0, v.scale || 1, 0, 0);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    if (v.screen === 'results' || v.screen === 'board') { SC.drawResults(ctx, v); if (v.op) SC.drawOperator(ctx, v.op, v.now); return; }
    drawTopBar(ctx, v);
    drawArenaFloor(ctx, v);
    if (v.run) drawFight(ctx, v);
    drawNumbers(ctx, v);
    if (v.screen !== 'title') drawWatches(ctx, v);   // the title panel sits here in attract mode
    drawTimeline(ctx, v);
    drawTiles(ctx, v);
    drawOverlays(ctx, v);
    if (v.freeze) SC.drawFreeze(ctx, v);
    drawPointer(ctx, v.pointer, v.now);
    if (v.screen === 'title') SC.drawTitle(ctx, v);   // under the demo's big moments, so they still read
    if (v.call) SC.drawCall(ctx, v.call, v.now);
    if (v.card) SC.drawCard(ctx, v.card, v.now);
    if (v.op) SC.drawOperator(ctx, v.op, v.now);
  }

  var api = { W: W, H: H, C: C, L: L, draw: draw, frameAt: frameAt, tx: tx, tFromX: tFromX, diamondPos: diamondPos,
    tileRects: tileRects, tilePanel: tilePanel, unitBoxes: unitBoxes, panelSize: panelSize, inRect: inRect, rr: rr, text: text, diamond: diamond, unitDisc: unitDisc, glyph: glyph, wx: wx, wy: wy, MONO: MONO, SANS: SANS };
  BP.render = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
