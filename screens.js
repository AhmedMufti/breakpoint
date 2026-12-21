/* BREAKPOINT - big moments and booth screens, drawn over the arena: THE CALL flash, the freeze caption,
 * the result card with confetti, the attract title, results + initials, leaderboard, operator panel.
 * Layout helpers (buttons) are shared with game.js so hit areas always match what is drawn. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var R = BP.render, C = R.C, W = R.W, H = R.H, L = R.L, rr = R.rr, text = R.text, MONO = R.MONO, SANS = R.SANS;
  var SKY = ['#38b6ff', '#8fd8ff', '#ffffff', '#cdeeff'];

  function fitFont(ctx, s, max, min, width, weight, font) {
    var size = max; ctx.font = (weight || '800') + ' ' + size + 'px ' + (font || SANS);
    while (size > min && ctx.measureText(s).width > width) { size -= 4; ctx.font = (weight || '800') + ' ' + size + 'px ' + (font || SANS); }
    return size;
  }
  function outlined(ctx, s, x, y, size, fill, weight, font, align) {
    ctx.font = (weight || '900') + ' ' + size + 'px ' + (font || SANS); ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(6, size * 0.14); ctx.strokeStyle = '#07080a'; ctx.strokeText(s, x, y);
    ctx.fillStyle = fill; ctx.fillText(s, x, y);
  }
  function button(ctx, b, fill, color, size) {
    rr(ctx, b.x, b.y, b.w, b.h, 20); ctx.fillStyle = fill; ctx.fill();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 3, size || 48, color, 'center', MONO, '800');
  }
  function clock(secs) { secs = Math.round(secs); return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'); }

  // ---------- the fix as a code diff: file:line, a red - line, a green + line ----------
  function drawDiff(ctx, d, x, y, w, size) {
    if (!d || !d.after) return 0;
    var lh = Math.round(size * 1.45), h = 40 + 2 * lh + 16;
    rr(ctx, x, y, w, h, 14); ctx.fillStyle = '#0d0f12'; ctx.fill(); ctx.strokeStyle = '#2f3339'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, d.file + ':' + d.line, x + 22, y + 22, 22, C.muted, 'left', MONO, '700');
    [['-', d.before, 'rgba(255,79,94,0.16)', '#ff8a94'], ['+', d.after, 'rgba(79,214,122,0.18)', '#7dffa6']].forEach(function (row, i) {
      var ry = y + 40 + i * lh;
      ctx.fillStyle = row[2]; ctx.fillRect(x + 8, ry, w - 16, lh - 4);
      var fs = fitFont(ctx, row[0] + ' ' + row[1], size, 20, w - 70, '700', MONO);
      text(ctx, row[0], x + 26, ry + lh / 2 - 1, fs, row[3], 'left', MONO, '800');
      text(ctx, row[1], x + 58, ry + lh / 2 - 1, fs, row[3], 'left', MONO, '700');
    });
    return h;
  }

  // ---------- THE CALL: the chosen change flashes across the arena before the replay ----------
  function drawCall(ctx, c, now) {
    var k = c.k, inK = Math.min(1, k / 0.16), out = Math.max(0, Math.min(1, (c.dur - k) / 0.22));
    if (k < 0.12) { ctx.save(); ctx.globalAlpha = 0.5 * (1 - k / 0.12); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    ctx.save(); ctx.globalAlpha = out;
    ctx.fillStyle = 'rgba(6,8,12,0.86)'; ctx.fillRect(0, 330, W, 400);
    ctx.fillStyle = C.amber; ctx.fillRect(0, 330, W, 8); ctx.fillRect(0, 722, W, 8);
    text(ctx, '◆ THE CALL', W / 2, 400, 52, C.amber, 'center', MONO, '800');
    var size = fitFont(ctx, c.text, 150, 60, W - 140, '900');
    var sc = 1.35 - 0.35 * inK;
    ctx.save(); ctx.translate(W / 2, 545); ctx.scale(sc, sc);
    outlined(ctx, c.text, 0, 0, size, C.white, '900');
    ctx.restore();
    if (c.diff && c.diff.after) {   // the same change as code, on one line
      var line = c.diff.file + ':' + c.diff.line + '   - ' + c.diff.before + '   + ' + c.diff.after;
      var ds = fitFont(ctx, line, 34, 20, W - 200, '700', MONO); ctx.font = '700 ' + ds + 'px ' + MONO;
      var x0 = W / 2 - ctx.measureText(line).width / 2, head = c.diff.file + ':' + c.diff.line + '   ', minus = '- ' + c.diff.before + '   ';
      text(ctx, head, x0, 672, ds, C.muted, 'left', MONO, '700'); x0 += ctx.measureText(head).width;
      text(ctx, minus, x0, 672, ds, '#ff8a94', 'left', MONO, '700'); x0 += ctx.measureText(minus).width;
      text(ctx, '+ ' + c.diff.after, x0, 672, ds, '#7dffa6', 'left', MONO, '700');
    }
    ctx.restore();
  }

  // ---------- freeze: the moment the change paid off, held still with a caption ----------
  function drawFreeze(ctx, v) {
    var f = v.freeze, a = L.arena, pulse = 0.5 + 0.5 * Math.sin(v.now * 10);
    ctx.save(); rr(ctx, a.x, a.y, a.w, a.h, 14); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.18 * Math.max(0, 1 - f.k / 0.15)) + ')'; ctx.fillRect(a.x, a.y, a.w, a.h);
    var cx, cy, r;
    if (f.area) { cx = R.wx(f.area.x); cy = R.wy(f.area.y); r = f.area.r * 1.2 + 10; }
    else if (f.unit >= 0) { var fr = R.frameAt(v.run, v.t)[f.unit]; cx = R.wx(fr.x); cy = R.wy(fr.y); r = v.run.units[f.unit].radius * 1.5 + 34; }
    if (cx != null) {
      ctx.strokeStyle = C.amber; ctx.lineWidth = 10 + 4 * pulse;
      ctx.beginPath(); ctx.arc(cx, cy, r + 8 * pulse, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    var size = fitFont(ctx, f.caption, 64, 36, a.w - 200, '900'), w = Math.min(a.w - 60, ctx.measureText(f.caption).width + 160);
    var top = cy == null || cy > a.y + a.h * 0.45;   // caption away from the thing it points at
    var x = a.x + a.w / 2 - w / 2, y = top ? a.y + 22 : a.y + a.h - 122;
    rr(ctx, x, y, w, 100, 18); ctx.fillStyle = 'rgba(8,9,12,0.92)'; ctx.fill(); ctx.strokeStyle = C.amber; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = C.amber; ctx.fillRect(x + 34, y + 30, 12, 40); ctx.fillRect(x + 54, y + 30, 12, 40);
    text(ctx, f.caption, x + w / 2 + 30, y + 52, size, C.white, 'center', SANS, '900');
  }

  // ---------- result card: BEFORE x/5 -> NOW y/5, the why, booth stat, coach badge, confetti ----------
  function confetti(ctx, k) {
    for (var i = 0; i < 150; i++) {
      var h1 = (i * 2654435761 >>> 0) / 4294967296, h2 = ((i + 7) * 40503 % 1000) / 1000, h3 = ((i * 97 + 13) % 89) / 89;
      var start = h3 * 0.5, tt = k - start; if (tt < 0) continue;
      var x = h1 * W + Math.sin(tt * (2 + h2 * 3) + i) * 40, y = -30 + tt * (300 + h2 * 380);
      if (y > H + 30) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(tt * (3 + h1 * 6) + i);
      ctx.fillStyle = SKY[i % SKY.length]; ctx.globalAlpha = 0.95;
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, 7 + h2 * 5, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-9 - h2 * 6, -5, 18 + h2 * 12, 10);
      ctx.restore();
    }
  }
  function drawCard(ctx, c, now) {
    var k = c.k, inK = Math.min(1, k / 0.25);
    ctx.save(); ctx.fillStyle = 'rgba(4,10,8,' + (0.7 * inK) + ')'; ctx.fillRect(0, 0, W, H); ctx.restore();
    confetti(ctx, k);   // behind the card, so the numbers stay clean from 3 m
    if (k < 0.2) { ctx.save(); ctx.globalAlpha = 0.45 * (1 - k / 0.2); ctx.fillStyle = C.green; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    // the card itself is opaque from its first frame (it scales in, it does not fade), so any frame is readable
    var cw = 1380, ch = 820, cx = W / 2 - cw / 2, cy = 120, s = 0.92 + 0.08 * inK;
    ctx.save();
    ctx.translate(W / 2, cy + ch / 2); ctx.scale(s, s); ctx.translate(-W / 2, -(cy + ch / 2));
    rr(ctx, cx, cy, cw, ch, 30); ctx.fillStyle = '#10261a'; ctx.fill(); ctx.strokeStyle = C.green; ctx.lineWidth = 8; ctx.stroke();
    rr(ctx, cx, cy, cw, 150, 30); ctx.fillStyle = '#1a6e3a'; ctx.fill(); ctx.fillRect(cx, cy + 120, cw, 30);
    outlined(ctx, '✔ BUILD PASSED', W / 2, cy + 78, 96, C.white, '900', MONO);
    // BEFORE -> NOW, the payoff in two numbers
    var row = cy + 290, pop = Math.min(1, Math.max(0, (k - 0.12) / 0.18));
    text(ctx, 'BEFORE', W / 2 - 360, row - 100, 40, '#ffb3ba', 'center', MONO, '800');
    outlined(ctx, c.before + '/5', W / 2 - 360, row, 150, C.red, '900', MONO);
    text(ctx, 'alive', W / 2 - 360, row + 96, 36, '#ffb3ba', 'center', SANS, '700');
    outlined(ctx, '→', W / 2, row, 130, C.white, '900');
    text(ctx, 'NOW', W / 2 + 360, row - 100, 40, '#b8ffd0', 'center', MONO, '800');
    ctx.save(); ctx.translate(W / 2 + 360, row); var ps = 0.6 + 0.4 * pop + 0.12 * Math.sin(pop * Math.PI); ctx.scale(ps, ps);
    outlined(ctx, c.now + '/5', 0, 0, 150, C.green, '900', MONO); ctx.restore();
    text(ctx, 'alive', W / 2 + 360, row + 96, 36, '#b8ffd0', 'center', SANS, '700');
    drawDiff(ctx, c.diff, W / 2 - 520, cy + 410, 1040, 40);
    if (c.why) { var ws = fitFont(ctx, c.why, 44, 28, cw - 100, '700'); text(ctx, c.why, W / 2, cy + 628, ws, C.white, 'center', SANS, '700'); }
    // booth proof and the coach's call (only when the fight has 2+ fixes, so the coach's pick means something)
    var fy = cy + 700;
    if (c.coach && c.coach.matched) {
      var label = '★ Matched the coach\'s call', bw = 640;
      rr(ctx, W / 2 - bw / 2, fy - 36, bw, 72, 36); ctx.fillStyle = C.amber; ctx.fill();
      text(ctx, label, W / 2, fy + 2, 40, '#2a1d00', 'center', SANS, '900');
    } else if (c.coach) {
      text(ctx, 'Coach\'s call: ' + c.coach.call, W / 2, fy, 34, '#ffe29a', 'center', SANS, '800');
    }
    // booth proof needs a few players before a percentage means anything
    var runs = c.runs === 1 ? 'FIRST RUN!' : c.runs + ' runs';
    var proof = !c.stat ? '' : (c.stat.plays >= 3 ? c.stat.pct + '% of the booth found this fix on the first run'
      : 'You are player #' + c.stat.plays + ' to fix this one here');
    text(ctx, runs + (proof ? '  ·  ' + proof : ''), W / 2, cy + 768, 34, c.runs === 1 ? C.amber : '#cfe9d8', 'center', SANS, '800');
    ctx.restore();
    if (c.skip) text(ctx, 'tap to continue', W / 2, cy + ch + 50, 30, 'rgba(255,255,255,0.7)', 'center', SANS, '700');
  }

  // ---------- attract title: the bot's fight plays underneath, title and best runs on the right ----------
  function drawTitle(ctx, v) {
    var p = L.watches, pulse = 0.5 + 0.5 * Math.sin(v.now * 4);
    if (!v.attract) { ctx.fillStyle = 'rgba(16,17,19,0.85)'; ctx.fillRect(0, 0, W, H); }
    rr(ctx, p.x - 8, p.y - 8, p.w + 16, p.h + 220, 20); ctx.fillStyle = '#0e0f12'; ctx.fill();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = C.amber; R.diamond(ctx, p.x + p.w / 2, p.y + 60, 34); ctx.fill();
    text(ctx, 'BREAKPOINT', p.x + p.w / 2, p.y + 140, 58, C.text, 'center', MONO, '800');
    text(ctx, 'Debug the throw', p.x + p.w / 2, p.y + 196, 36, C.blue, 'center', SANS, '700');
    var y = p.y + 262;
    text(ctx, '✖', p.x + 90, y, 50, C.red, 'center', SANS, '900');
    text(ctx, '→', p.x + 140, y, 40, C.muted, 'center', SANS, '700');
    ctx.fillStyle = C.amber; R.diamond(ctx, p.x + p.w / 2, y, 24); ctx.fill();
    text(ctx, '→', p.x + p.w - 140, y, 40, C.muted, 'center', SANS, '700');
    text(ctx, '✔', p.x + p.w - 90, y, 50, C.green, 'center', SANS, '900');
    text(ctx, 'Fix a lost fight by', p.x + p.w / 2, y + 60, 28, C.muted, 'center', SANS, '700');
    text(ctx, 'changing ONE call.', p.x + p.w / 2, y + 96, 28, C.muted, 'center', SANS, '700');
    text(ctx, 'FEWEST RUNS', p.x + p.w / 2, y + 160, 30, C.amber, 'center', MONO, '800');
    var top = v.top || [];
    if (!top.length) text(ctx, 'be the first', p.x + p.w / 2, y + 210, 30, C.muted, 'center', SANS, '700');
    if (top.length < 5 && v.dayStats) {   // fill the empty rows with today's booth totals
      var sy = y + 206 + Math.max(1, top.length) * 46 + 16;
      statLines(v.dayStats).slice(0, 4 - Math.max(0, top.length - 1)).forEach(function (ln, i) {
        var fs = fitFont(ctx, ln, 26, 16, p.w - 40, '700');
        text(ctx, ln, p.x + p.w / 2, sy + i * 38, fs, i === 0 ? C.text : C.muted, 'center', SANS, '700');
      });
    }
    top.forEach(function (s, i) {
      var ry = y + 206 + i * 46;
      text(ctx, (i + 1) + '. ' + s.initials, p.x + 34, ry, 32, C.text, 'left', MONO, '800');
      text(ctx, '▶' + s.runs + '  ' + clock(s.time), p.x + p.w - 30, ry, 28, C.muted, 'right', MONO, '700');
    });
    var b = { x: p.x, y: 868, w: p.w, h: 172 };
    ctx.save(); ctx.globalAlpha = 0.4 + 0.4 * pulse; rr(ctx, b.x - 10, b.y - 10, b.w + 20, b.h + 20, 30); ctx.fillStyle = C.green; ctx.fill(); ctx.restore();
    rr(ctx, b.x, b.y, b.w, b.h, 24); ctx.fillStyle = '#62f08f'; ctx.fill();
    text(ctx, '▶ PLAY', b.x + b.w / 2, b.y + 64, 72, '#0c2a16', 'center', MONO, '800');
    text(ctx, 'tap anywhere', b.x + b.w / 2, b.y + 128, 30, '#0c2a16', 'center', SANS, '700');
    if (v.attract) {   // in the top bar, so it never covers the fight or the tiles
      rr(ctx, 1250, 14, 230, 46, 23); ctx.fillStyle = C.blue; ctx.fill();
      text(ctx, '▶ DEMO', 1365, 38, 28, '#04121c', 'center', MONO, '800');
    }
  }

  // ---------- results, initials, leaderboard ----------
  var boardBtn = { x: W / 2 - 540, y: 900, w: 520, h: 120, label: 'LEADERBOARD' };
  var againBtn = { x: W / 2 + 20, y: 900, w: 520, h: 120, label: '↺  AGAIN' };
  var boardAgainBtn = { x: W / 2 - 260, y: 920, w: 520, h: 120, label: '↺  AGAIN' };
  function initialsButtons() {
    var out = [];
    for (var i = 0; i < 3; i++) {
      var cx = W / 2 + (i - 1) * 210;
      out.push({ id: 'up', slot: i, x: cx - 85, y: 520, w: 170, h: 80 });
      out.push({ id: 'down', slot: i, x: cx - 85, y: 800, w: 170, h: 80 });
    }
    out.push({ id: 'done', x: W / 2 - 220, y: 920, w: 440, h: 120, label: 'DONE ✔' });
    return out;
  }
  function triangle(ctx, b, up) {
    ctx.fillStyle = C.panel2; rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
    var mx = b.x + b.w / 2, my = b.y + b.h / 2, d = up ? -1 : 1;
    ctx.fillStyle = C.text; ctx.beginPath(); ctx.moveTo(mx - 30, my - d * 16); ctx.lineTo(mx + 30, my - d * 16); ctx.lineTo(mx, my + d * 18); ctx.closePath(); ctx.fill();
  }
  function drawResults(ctx, v) {
    var r = v.results;
    ctx.fillStyle = '#121316'; ctx.fillRect(0, 0, W, H);
    if (v.board) { drawBoard(ctx, v); return; }
    text(ctx, r.fixed === r.total ? '✔ ALL TESTS PASS' : r.fixed + ' / ' + r.total + ' FIXED', W / 2, 120, 100, r.fixed === r.total ? C.green : C.amber, 'center', MONO, '800');
    var cols = [['⏱', clock(r.time)], ['▶ runs', String(r.runs)], ['◆ fights', r.fixed + '/' + r.total]];
    cols.forEach(function (c, i) {
      var x = W / 2 + (i - 1) * 420;
      rr(ctx, x - 180, 210, 360, 220, 24); ctx.fillStyle = C.panel2; ctx.fill();
      text(ctx, c[0], x, 262, 44, i === 1 ? C.green : (i === 2 ? C.amber : C.text), 'center', SANS, '800');
      text(ctx, c[1], x, 360, 96, C.text, 'center', MONO, '800');
    });
    if (r.entry) {
      text(ctx, 'TOP 10 TODAY! You are #' + r.entry.rank + '. Enter your initials', W / 2, 475, 44, C.amber, 'center', SANS, '800');
      initialsButtons().forEach(function (b) {
        if (b.id === 'done') { button(ctx, { x: b.x, y: b.y, w: b.w, h: b.h, label: b.label }, C.green, '#0c2a16', 56); return; }
        triangle(ctx, b, b.id === 'up');
        if (b.id === 'up') {
          var lx = b.x - 5, ly = 610, on = r.entry.slot === b.slot;
          rr(ctx, lx, ly, 180, 180, 20); ctx.fillStyle = '#1c1f24'; ctx.fill();
          ctx.strokeStyle = on ? C.amber : C.line; ctx.lineWidth = on ? 6 : 3; ctx.stroke();
          text(ctx, r.entry.text[b.slot], lx + 90, ly + 96, 130, C.text, 'center', MONO, '800');
        }
      });
    } else {
      text(ctx, 'Not in today\'s top 10 this time. Fewer runs wins.', W / 2, 560, 44, C.muted, 'center', SANS, '700');
      button(ctx, boardBtn, C.panel2, C.text, 52);
      button(ctx, againBtn, C.green, '#0c2a16', 56);
    }
  }
  // Today's booth totals in plain words (shown where the leaderboard still has empty rows).
  function statLines(st) {
    if (!st) return [];
    var out = ['TODAY AT THE BOOTH', st.players + (st.players === 1 ? ' player' : ' players') + ' today'];
    if (st.fights) out.push(st.firstRunPct + '% fixed it on the first run');
    out.push(st.topCall ? 'Most-found fix: ' + st.topCall : 'Most-found fix: nobody yet');
    return out;
  }
  // Two boards side by side: TODAY (resets at midnight, what the booth plays for) and ALL-TIME.
  function drawBoard(ctx, v) {
    var b = v.board;
    text(ctx, 'LEADERBOARD', W / 2, 92, 92, C.amber, 'center', MONO, '800');
    text(ctx, 'fewest runs, then fastest · ' + b.fights + '-fight sessions', W / 2, 160, 32, C.muted, 'center', SANS, '700');
    [['TODAY', b.today, W / 2 - 900], ['ALL-TIME', b.all, W / 2 + 30]].forEach(function (col) {
      var x0 = col[2], list = col[1] || [];
      text(ctx, col[0], x0 + 435, 218, 42, col[0] === 'TODAY' ? C.green : C.blue, 'center', MONO, '800');
      if (!list.length) text(ctx, 'No scores yet', x0 + 435, 300, 40, C.muted, 'center', SANS, '700');
      if (col[0] === 'TODAY' && list.length < 5 && b.stats) {   // fill the empty rows with today's booth totals
        var by = 250 + Math.max(1, list.length) * 62 + 20, lines = statLines(b.stats);
        rr(ctx, x0, by, 870, 70 + (lines.length - 1) * 58, 16); ctx.fillStyle = '#16231b'; ctx.fill(); ctx.strokeStyle = C.greenDark; ctx.lineWidth = 3; ctx.stroke();
        lines.forEach(function (ln, i) {
          var fs = fitFont(ctx, ln, i ? 34 : 30, 20, 820, '800');
          text(ctx, ln, x0 + 435, by + 38 + i * 58, fs, i ? C.text : C.green, 'center', i ? SANS : MONO, '800');
        });
      }
      list.forEach(function (s, i) {
        var y = 250 + i * 62, me = s.id === b.highlight;
        rr(ctx, x0, y, 870, 54, 12); ctx.fillStyle = me ? 'rgba(255,197,66,0.25)' : (i % 2 ? '#191b1f' : '#1e2025'); ctx.fill();
        if (me) { ctx.strokeStyle = C.amber; ctx.lineWidth = 4; ctx.stroke(); }
        text(ctx, '#' + (i + 1), x0 + 24, y + 29, 34, i < 3 ? C.amber : C.muted, 'left', MONO, '800');
        text(ctx, s.initials, x0 + 150, y + 29, 38, C.text, 'left', MONO, '800');
        text(ctx, '▶ ' + s.runs + (s.runs === 1 ? ' run' : ' runs'), x0 + 380, y + 29, 34, C.green, 'left', MONO, '700');
        text(ctx, '⏱ ' + clock(s.time), x0 + 846, y + 29, 34, C.text, 'right', MONO, '700');
      });
    });
    button(ctx, boardAgainBtn, C.green, '#0c2a16', 56);
  }

  // ---------- operator panel ----------
  var OP = { x: 160, y: 30, w: 1600, h: 1000 };
  function opButtons(op) {
    if (!op) return [];
    var out = [{ id: 'close', x: OP.x + OP.w - 220, y: OP.y + 24, w: 190, h: 80, label: 'CLOSE' }];
    if (op.stage === 'pin') {
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'ok'];
      keys.forEach(function (kk, i) {
        var col = i % 3, row = Math.floor(i / 3);
        out.push({ id: /^\d$/.test(kk) ? 'k' + kk : kk, x: W / 2 - 255 + col * 175, y: 380 + row * 135, w: 160, h: 120,
          label: kk === 'clr' ? 'CLR' : (kk === 'ok' ? 'OK' : kk) });
      });
      return out;
    }
    [1, 2, 3].forEach(function (n) {
      out.push({ id: 'n' + n, x: OP.x + 520 + (n - 1) * 150, y: OP.y + 140, w: 130, h: 80, label: String(n), on: op.sessionFights === n });
    });
    op.fights.forEach(function (f, fi) {   // one row per fight: name, then None and each fix (up to 3)
      var y = OP.y + 290 + fi * 98, bw = f.wins.length > 2 ? 330 : 500;
      out.push({ id: 'coach|' + f.id + '|none', x: OP.x + 400, y: y, w: 130, h: 80, label: 'None', on: !f.pick });
      f.wins.forEach(function (w, wi) {
        out.push({ id: 'coach|' + f.id + '|' + w.key, x: OP.x + 550 + wi * (bw + 20), y: y, w: bw, h: 80, label: w.call, on: f.pick === w.key });
      });
    });
    out.push({ id: 'boards', x: OP.x + 40, y: OP.y + OP.h - 110, w: 440, h: 86, label: 'Show boards' });
    out.push({ id: 'clearBoard', x: OP.x + 500, y: OP.y + OP.h - 110, w: 440, h: 86, label: 'Clear leaderboards' });
    out.push({ id: 'clearStats', x: OP.x + 960, y: OP.y + OP.h - 110, w: 300, h: 86, label: 'Clear stats' });
    return out;
  }
  function drawOperator(ctx, op, now) {
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, W, H);
    rr(ctx, OP.x, OP.y, OP.w, OP.h, 24); ctx.fillStyle = '#1b1d21'; ctx.fill(); ctx.strokeStyle = C.amber; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, 'OPERATOR', OP.x + 40, OP.y + 64, 56, C.amber, 'left', MONO, '800');
    if (op.stage === 'pin') {
      text(ctx, op.bad ? 'Wrong PIN, try again' : 'Enter PIN', W / 2, 230, 48, op.bad ? C.red : C.text, 'center', SANS, '800');
      text(ctx, op.entry ? op.entry.replace(/./g, '● ') : '_ _ _ _', W / 2, 310, 56, C.text, 'center', MONO, '800');
    } else {
      text(ctx, 'Fights per session', OP.x + 40, OP.y + 180, 38, C.text, 'left', SANS, '800');
      text(ctx, 'COACH\'S CALL per fight (the badge shows when a player\'s fix matches)', OP.x + 40, OP.y + 260, 30, C.muted, 'left', SANS, '700');
      op.fights.forEach(function (f, fi) {
        text(ctx, f.name, OP.x + 40, OP.y + 316 + fi * 98, 32, C.text, 'left', SANS, '800');
        text(ctx, 'tier ' + f.tier, OP.x + 300, OP.y + 316 + fi * 98, 26, C.muted, 'left', MONO, '700');
      });
      if (op.today) text(ctx, 'Today\'s fights: ' + op.today, OP.x + OP.w - 40, OP.y + 180, 30, C.muted, 'right', SANS, '700');
      if (op.note) text(ctx, op.note, OP.x + OP.w - 40, OP.y + OP.h - 67, 30, C.amber, 'right', SANS, '800');
    }
    opButtons(op).forEach(function (b) {
      rr(ctx, b.x, b.y, b.w, b.h, 14);
      ctx.fillStyle = b.on ? C.amber : (b.id === 'close' ? '#3a3d42' : C.panel2); ctx.fill();
      var size = b.label.length > 18 ? 28 : (b.h >= 110 ? 52 : 34);
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 2, size, b.on ? '#241a00' : C.text, 'center', b.label.length > 18 ? SANS : MONO, '800');
    });
    text(ctx, 'Opens with Shift+O, or 5 quick taps on the logo.', OP.x + OP.w / 2, OP.y + OP.h + 36, 26, C.muted, 'center', SANS, '700');
  }

  var api = { drawCall: drawCall, drawFreeze: drawFreeze, drawCard: drawCard, drawTitle: drawTitle, drawResults: drawResults,
    drawOperator: drawOperator, initialsButtons: initialsButtons, opButtons: opButtons, boardBtn: boardBtn, againBtn: againBtn,
    boardAgainBtn: boardAgainBtn };
  BP.screens = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
