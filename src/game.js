/* Drawn to Fly - the booth game: draw, read, fly, land, join the sky. */
(function (root) {
  'use strict';
  var A = root.DTF.aero, SKY = root.DTF.sky, AU = root.DTF.audio;
  var W = 1920, H = 1080;              // logical canvas
  var PAD = { x: 1010, y: 210, w: 780, h: 600 };
  var FLY_BTN = { x: 1010, y: 850, w: 520, h: 130 }, CLEAR_BTN = { x: 1570, y: 850, w: 220, h: 130 };
  var AGAIN_BTN = { x: 760, y: 820, w: 400, h: 120 };
  var PX = 18;                         // pixels per metre in flight
  var GLIDER_SCALE = 9;                // a 1 m drawing is drawn 5 m wide so you can see it
  var INK = '#13284a', PAPER = '#fffaf0', GOLD = '#ffc94d';
  var FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

  function Game(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.state = 'draw'; this.t = 0; this.stateT = 0;
    this.strokes = []; this.cur = null; this.msg = null; this.msgT = 0;
    this.sky = SKY.load();
    this.ambient = this.makeAmbient();
    this.seed = (this.sky.count + 1) * 7919;
    this.flight = null; this.body = null; this.holding = false;
    this.lastInput = 0; this.pops = [];
    this.bind();
    this.resize();
  }
  var G = Game.prototype;

  // ---------- input ----------
  G.bind = function () {
    var self = this, c = this.c;
    function pos(e) { var r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
    c.addEventListener('pointerdown', function (e) { AU.on(); try { c.setPointerCapture && c.setPointerCapture(e.pointerId); } catch (_) {} self.pointerDown(pos(e)); e.preventDefault && e.preventDefault(); });
    c.addEventListener('pointermove', function (e) { self.pointerMove(pos(e)); });
    c.addEventListener('pointerup', function (e) { self.pointerUp(pos(e)); });
    c.addEventListener('pointercancel', function (e) { self.pointerUp(pos(e)); });
    root.addEventListener('keydown', function (e) { if (e.key === ' ') { self.holding = self.state === 'fly'; } if (e.key === 'Enter' && self.state === 'draw') self.launch(); });
    root.addEventListener('keyup', function (e) { if (e.key === ' ') self.holding = false; });
    root.addEventListener('resize', function () { self.resize(); });
  };
  function inside(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
  G.pointerDown = function (p) {
    this.lastInput = this.t;
    if (this.state === 'draw') {
      if (inside(p, PAD)) { this.cur = [{ x: p.x, y: p.y }]; this.strokes.push(this.cur); return; }
      if (this.hasInk() && inside(p, FLY_BTN)) return this.launch();
      if (inside(p, CLEAR_BTN)) { this.strokes = []; return; }
    } else if (this.state === 'fly') {
      this.holding = true;
    } else if (this.state === 'land' && this.stateT > 1.2) {
      if (inside(p, AGAIN_BTN) || this.stateT > 2) this.reset();
    }
  };
  G.pointerMove = function (p) {
    if (this.state === 'draw' && this.cur) {
      var q = { x: Math.max(PAD.x, Math.min(PAD.x + PAD.w, p.x)), y: Math.max(PAD.y, Math.min(PAD.y + PAD.h, p.y)) };
      var l = this.cur[this.cur.length - 1];
      if (Math.hypot(q.x - l.x, q.y - l.y) > 4) { this.cur.push(q); if (this.cur.length % 6 === 0) AU.pen(); }
      this.lastInput = this.t;
    }
  };
  G.pointerUp = function () { this.cur = null; this.holding = false; };
  G.hasInk = function () { return this.strokes.some(function (s) { return s.length > 2; }); };

  // ---------- flow ----------
  G.setState = function (s) { this.state = s; this.stateT = 0; };
  G.launch = function () {
    if (!this.hasInk()) return;
    var body = A.makeBody(this.strokes, { minSize: 70 });
    if (!body || body.error) {
      AU.refuse();
      this.msg = !body || body.error === 'tiny' ? 'Draw it bigger!' : "That's a stick. Give it some shape!";
      this.msgT = 2.4;
      return;
    }
    this.body = body; this.seed = (this.sky.count + 1) * 7919 + this.strokes.length;
    this.readCaption = caption(body.stats, body);
    this.setState('read');
  };
  G.startFlight = function () {
    var self = this;
    this.holdLog = [];
    // fly step by step in real time so the player's holds steer it; record holds for replay
    this.sim = A.createFlight(this.body, { seed: this.seed });
    this.cloudShown = 1; this.trail = []; this.warmShown = false;
    AU.launch();
    this.setState('fly');
  };
  G.finish = function () {
    var f = this.sim.result();
    this.flight = f;
    var name = this.name || '';
    this.justRose = SKY.add(this.sky, { outline: this.body.outline, cloud: f.cloud, distance: f.distance, name: name });
    this.ambient = this.makeAmbient();
    AU.land(); setTimeout(function () { AU.result(f.cloud); }, 400);
    this.setState('land');
  };
  G.reset = function () { this.strokes = []; this.body = null; this.sim = null; this.flight = null; this.setState('draw'); };

  // ---------- update ----------
  G.update = function (dt) {
    this.t += dt; this.stateT += dt; if (this.msgT > 0) this.msgT -= dt;
    this.ambient.forEach(function (g) { g.x -= g.v * dt; if (g.x < -120) g.x = W + 120; });
    if (this.state === 'read' && this.stateT > 2.2) this.startFlight();
    if (this.state === 'fly') {
      var steps = Math.round(dt / A.P.dt), st;
      for (var i = 0; i < steps && !this.sim.done; i++) st = this.sim.step(this.holding);
      st = this.sim.st;
      if (this.stateT % 0.05 < dt) this.trail.push({ x: st.x, y: st.y });
      if (this.trail.length > 200) this.trail.shift();
      var c = A.cloudFor(st.x);
      if (c > this.cloudShown) { this.cloudShown = c; AU.cloud(c); this.pops.push({ text: 'CLOUD ' + c + '!', t: 0 }); }
      if (A.thermalAt(st.x, st.y, this.seed) > 1 && !this.inWarm) { this.inWarm = true; AU.warm(); }
      else if (A.thermalAt(st.x, st.y, this.seed) <= 1) this.inWarm = false;
      if (this.sim.done) this.finish();
    }
    this.pops.forEach(function (p) { p.t += dt; });
    this.pops = this.pops.filter(function (p) { return p.t < 1.4; });
    if (this.state === 'land' && this.stateT > 14) this.reset();
    if (this.state === 'draw' && this.hasInk() && this.t - this.lastInput > 45) this.strokes = [];
  };

  function caption(s, body) {
    if (body.slim > 0.75 && s.drag < 0.35) return 'Long and slim: a real wing!';
    if (s.drag > 0.6) return 'Lots of edges: it will brake hard.';
    if (body.slim < 0.25) return 'Round and puffy: it will float down.';
    if (s.lift > 0.6) return 'Nice wing! Watch it glide.';
    return 'A wobbly flyer. Hold to pull up!';
  }

  // ---------- render ----------
  G.resize = function () {
    var dpr = root.devicePixelRatio || 1, w = root.innerWidth || W, h = root.innerHeight || H;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.scale = Math.min(this.c.width / W, this.c.height / H);
    this.ox = (this.c.width - W * this.scale) / 2; this.oy = (this.c.height - H * this.scale) / 2;
  };
  G.render = function () {
    var x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#0b2a5c'; x.fillRect(0, 0, this.c.width, this.c.height);
    x.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
    if (this.state === 'draw') this.drawScreen(x);
    else this.flightScreen(x);
    x.restore();
  };

  function skyGradient(x, warm) {
    var g = x.createLinearGradient(0, 0, 0, H);
    if (warm) { g.addColorStop(0, '#2a3f8f'); g.addColorStop(0.55, '#f59e7a'); g.addColorStop(1, '#ffe3a3'); }
    else { g.addColorStop(0, '#0d3b8c'); g.addColorStop(0.5, '#2c9be0'); g.addColorStop(1, '#bfe8ff'); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  // paper-cut cloud: stacked puffs with a soft offset shadow (looks like layered card)
  function puff(x, cx, cy, r, color, shadow) {
    var bumps = [[-1.1, 0.25, 0.65], [-0.45, -0.15, 0.85], [0.35, -0.3, 1], [1.05, 0.1, 0.7], [0, 0.35, 0.9]];
    if (shadow !== false) {
      x.fillStyle = 'rgba(10,40,90,0.16)';
      x.beginPath(); bumps.forEach(function (b) { x.moveTo(cx + b[0] * r + 10 + b[2] * r, cy + b[1] * r + 12); x.arc(cx + b[0] * r + 10, cy + b[1] * r + 12, b[2] * r, 0, Math.PI * 2); }); x.fill();
    }
    x.fillStyle = color;
    x.beginPath(); bumps.forEach(function (b) { x.moveTo(cx + b[0] * r + b[2] * r, cy + b[1] * r); x.arc(cx + b[0] * r, cy + b[1] * r, b[2] * r, 0, Math.PI * 2); }); x.fill();
  }
  function seaOfClouds(x, offset, y, color, r, gap) {
    for (var i = -1; i < W / gap + 2; i++) {
      var cx = i * gap - (offset % gap);
      puff(x, cx, y + Math.sin((i + Math.floor(offset / gap)) * 1.7) * 14, r, color, true);
    }
    x.fillStyle = color; x.fillRect(0, y + r * 0.4, W, H);
  }
  function text(x, s, px, py, size, color, align, weight) {
    x.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
    x.textAlign = align || 'left'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(s, px, py);
  }
  function roundRect(x, b, r) {
    x.beginPath(); x.moveTo(b.x + r, b.y); x.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r); x.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
    x.arcTo(b.x, b.y + b.h, b.x, b.y, r); x.arcTo(b.x, b.y, b.x + b.w, b.y, r); x.closePath();
  }
  function card(x, b, fill, shadow) {
    x.fillStyle = 'rgba(8,30,70,0.25)'; roundRect(x, { x: b.x + 8, y: b.y + 12, w: b.w, h: b.h }, 28); x.fill();
    x.fillStyle = fill; roundRect(x, b, 28); x.fill();
  }
  // a glider from its outline (body coordinates, metres around centre of mass)
  function drawGlider(x, outline, cx, cy, ang, size, opts) {
    opts = opts || {};
    x.save(); x.translate(cx, cy); x.rotate(-ang);
    x.lineJoin = 'round'; x.lineCap = 'round';
    outline.forEach(function (l) {
      var pts = l.map(function (p) { return Array.isArray(p) ? { x: p[0], y: p[1] } : p; });
      x.beginPath();
      pts.forEach(function (p, i) { var px = p.x * size, py = -p.y * size; if (i) x.lineTo(px, py); else x.moveTo(px, py); });
      var a = pts[0], b = pts[pts.length - 1], closed = Math.hypot(a.x - b.x, a.y - b.y) < 0.18;
      if (closed) { x.closePath(); if (opts.fill !== false) { x.fillStyle = opts.fill || PAPER; x.fill(); } }
      x.strokeStyle = opts.ink || INK; x.lineWidth = opts.width || Math.max(2, size * 0.05); x.stroke();
    });
    x.restore();
  }

  G.makeAmbient = function () {
    var fl = this.sky.flights.slice(-24), out = [];
    var rng = root.DTF.rng.createRng('ambient' + this.sky.count);
    fl.forEach(function (f, i) { out.push({ o: f.o, c: f.c, name: f.name, x: rng.range(0, W), y: rng.range(40, 160), v: rng.range(14, 40), s: rng.range(60, 90), a: rng.range(-0.15, 0.15) }); });
    return out;
  };
  G.drawAmbient = function (x, alpha, labels) {
    var self = this;
    x.save(); x.globalAlpha = alpha;
    this.ambient.forEach(function (g) {
      drawGlider(x, g.o, g.x, g.y + Math.sin(self.t * 0.8 + g.x * 0.01) * 10, g.a, g.s, { fill: 'rgba(255,255,255,0.85)', ink: 'rgba(19,40,74,0.6)', width: 2.5 });
      if (labels) text(x, 'Cloud ' + g.c, g.x, g.y + g.s * 0.6, 22, 'rgba(255,255,255,0.95)', 'center');
    });
    x.restore();
  };

  G.drawScreen = function (x) {
    skyGradient(x, this.sky.sunrise);
    seaOfClouds(x, this.t * 20, 1040, '#e8f6ff', 80, 220);
    this.drawAmbient(x, 0.85, true);
    // title block
    text(x, 'DRAWN', 110, 230, 150, '#ffffff', 'left', '900');
    text(x, 'TO FLY', 110, 380, 150, GOLD, 'left', '900');
    text(x, 'Draw anything.', 116, 530, 58, '#ffffff', 'left');
    text(x, 'It flies as far as', 116, 605, 50, 'rgba(255,255,255,0.9)', 'left', '600');
    text(x, 'its shape lets it.', 116, 665, 50, 'rgba(255,255,255,0.9)', 'left', '600');
    this.drawClimb(x, 116, 740);
    // pad
    card(x, PAD, PAPER);
    x.fillStyle = 'rgba(19,40,74,0.08)';
    for (var gx = PAD.x + 40; gx < PAD.x + PAD.w; gx += 40) for (var gy = PAD.y + 40; gy < PAD.y + PAD.h; gy += 40) { x.beginPath(); x.arc(gx, gy, 2.5, 0, Math.PI * 2); x.fill(); }
    if (!this.hasInk()) {
      var bob = Math.sin(this.t * 3) * 10;
      text(x, 'Draw here', PAD.x + PAD.w / 2, PAD.y + PAD.h / 2 - 30 + bob, 64, 'rgba(19,40,74,0.35)', 'center');
      text(x, 'a potato? a cat? your name?', PAD.x + PAD.w / 2, PAD.y + PAD.h / 2 + 50, 34, 'rgba(19,40,74,0.3)', 'center', '600');
      // demo finger path
      var k = (this.t % 3) / 3, px = PAD.x + 220 + Math.cos(k * 6.28) * 160, py = PAD.y + 470 + Math.sin(k * 6.28) * 50;
      x.fillStyle = 'rgba(19,40,74,0.25)'; x.beginPath(); x.arc(px, py, 16, 0, 6.28); x.fill();
    }
    x.lineJoin = 'round'; x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = 9;
    this.strokes.forEach(function (s) { x.beginPath(); s.forEach(function (p, i) { if (i) x.lineTo(p.x, p.y); else x.moveTo(p.x, p.y); }); x.stroke(); });
    // buttons
    var ready = this.hasInk();
    card(x, FLY_BTN, ready ? GOLD : 'rgba(255,255,255,0.35)');
    text(x, ready ? 'FLY!' : 'draw first', FLY_BTN.x + FLY_BTN.w / 2, FLY_BTN.y + FLY_BTN.h / 2, ready ? 76 : 44, ready ? INK : 'rgba(19,40,74,0.5)', 'center', '900');
    if (ready) { card(x, CLEAR_BTN, 'rgba(255,255,255,0.85)'); text(x, 'Clear', CLEAR_BTN.x + CLEAR_BTN.w / 2, CLEAR_BTN.y + CLEAR_BTN.h / 2, 44, INK, 'center'); }
    if (this.msgT > 0) {
      var mb = { x: PAD.x + 90, y: PAD.y + PAD.h / 2 - 70, w: PAD.w - 180, h: 140 };
      card(x, mb, '#ff6b5e'); text(x, this.msg, mb.x + mb.w / 2, mb.y + mb.h / 2, 46, '#ffffff', 'center');
    }
  };
  G.drawClimb = function (x, px, py) {
    var s = this.sky, k = Math.min(1, s.climb / SKY.SUNRISE);
    text(x, s.sunrise ? 'Today the booth broke through to the sunrise!' : "Today's sky: " + s.count + (s.count === 1 ? ' flight' : ' flights'), px, py, 34, '#ffffff', 'left', '600');
    var b = { x: px, y: py + 34, w: 760, h: 34 };
    x.fillStyle = 'rgba(255,255,255,0.25)'; roundRect(x, b, 17); x.fill();
    x.fillStyle = GOLD; roundRect(x, { x: b.x, y: b.y, w: Math.max(34, b.w * k), h: b.h }, 17); x.fill();
    text(x, s.sunrise ? 'Sunrise reached' : 'Together to the sunrise above Cloud 9: ' + Math.round(k * 100) + '%', px, py + 108, 28, 'rgba(255,255,255,0.85)', 'left', '600');
  };

  G.camera = function () {
    var st = this.sim ? this.sim.st : { x: 0, y: A.P.cliffHeight };
    var gx = this.state === 'read' ? 0 : st.x, gy = this.state === 'read' ? A.P.cliffHeight : st.y;
    var cy = Math.max(22, Math.min(gy, 70));
    return { x: gx - (W * 0.36) / PX, y: cy + (H * 0.5) / PX };   // world coords of the screen's top-left
  };
  G.flightScreen = function (x) {
    var self = this, cam = this.camera();
    function sx(wx) { return (wx - cam.x) * PX; }
    function sy(wy) { return (cam.y - wy) * PX; }
    skyGradient(x, this.sky.sunrise);
    // far parallax clouds
    for (var i = 0; i < 9; i++) { var fx = ((i * 330 - cam.x * PX * 0.15) % (W + 400) + W + 400) % (W + 400) - 200; puff(x, fx, 160 + (i % 3) * 90, 40 + (i % 2) * 20, 'rgba(255,255,255,0.45)', false); }
    if (this.state !== 'read') this.drawAmbient(x, 0.22, false);
    // cloud milestones: a tall cloud gate with its number
    if (this.state !== 'read') A.LAYERS.forEach(function (d, i) {
      if (i === 0) return;
      var gx = sx(d); if (gx < -300 || gx > W + 300) return;
      var passed = self.sim && self.sim.st.x >= d;
      x.fillStyle = passed ? 'rgba(255,201,77,0.18)' : 'rgba(255,255,255,0.12)'; x.fillRect(gx - 6, 0, 12, H);
      puff(x, gx, 300, 62, passed ? '#ffe39a' : '#ffffff');
      text(x, String(i + 1), gx, 292, 84, passed ? '#b8860b' : '#2c6fb7', 'center', '900');
    });
    // warm bubbles
    var st = this.sim ? this.sim.st : { x: 0, y: A.P.cliffHeight };
    A.bubblesNear(st.x + 40, this.seed).concat(A.bubblesNear(st.x, this.seed)).forEach(function (b) {
      var bx = sx(b.x), by = sy(b.y), r = b.r * PX;
      if (bx < -r || bx > W + r) return;
      var g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, 'rgba(255,214,102,0.55)'); g.addColorStop(1, 'rgba(255,214,102,0)');
      x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, 6.28); x.fill();
      x.strokeStyle = 'rgba(255,240,200,0.7)'; x.lineWidth = 3;
      for (var k = 0; k < 5; k++) { var yy = by + r * 0.6 - ((self.t * 60 + k * 37) % (r * 1.2)); var xx = bx + (k - 2) * r * 0.25; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, yy - 22); x.stroke(); }
    });
    // the cliff
    var cliffX = sx(0), top = sy(A.P.cliffHeight);
    x.fillStyle = '#eef8ff'; x.fillRect(cliffX - 2000, top + 40, 1930, H);
    for (var cy2 = top + 40; cy2 < H + 80; cy2 += 120) puff(x, cliffX - 90, cy2, 64, cy2 === top + 40 ? '#ffffff' : '#eef8ff', false);
    puff(x, cliffX - 120, top + 10, 70, '#ffffff'); puff(x, cliffX - 330, top + 30, 80, '#ffffff');
    // trail
    if (this.trail && this.trail.length > 1) {
      x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 5; x.setLineDash([14, 14]); x.beginPath();
      this.trail.forEach(function (p, i) { if (i) x.lineTo(sx(p.x), sy(p.y)); else x.moveTo(sx(p.x), sy(p.y)); });
      x.stroke(); x.setLineDash([]);
    }
    // glider
    var gxw = this.state === 'read' ? 0 : st.x, gyw = this.state === 'read' ? A.P.cliffHeight + 1.5 : st.y, ang = this.state === 'read' ? 0 : st.a;
    var gsx = sx(gxw), gsy = sy(gyw);
    x.save(); x.globalAlpha = 0.25; drawGlider(x, this.body.outline, gsx + 12, gsy + 18, ang, GLIDER_SCALE * PX, { fill: '#0b2a5c', ink: '#0b2a5c' }); x.restore();
    drawGlider(x, this.body.outline, gsx, gsy, ang, GLIDER_SCALE * PX);
    if (this.holding && this.state === 'fly') { x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 4; for (var w = 0; w < 3; w++) { x.beginPath(); x.moveTo(gsx - 80 - w * 18, gsy + 30 + w * 14); x.lineTo(gsx - 140 - w * 18, gsy + 40 + w * 14); x.stroke(); } }
    // cloud sea (the ground)
    seaOfClouds(x, cam.x * PX, sy(0) - 30, '#ffffff', 80, 200);
    this.hud(x, st);
    if (this.state === 'land') this.resultCard(x);
  };
  G.hud = function (x, st) {
    if (this.state === 'read') {
      var s = this.body.stats, b = { x: 760, y: 90, w: 800, h: 330 };
      card(x, b, 'rgba(255,250,240,0.96)');
      text(x, this.readCaption, b.x + b.w / 2, b.y + 60, 46, INK, 'center');
      [['LIFT', s.lift, '#2fb36b'], ['DRAG', s.drag, '#ff6b5e'], ['BALANCE', s.balance, '#2c9be0']].forEach(function (r, i) {
        var y = b.y + 135 + i * 62, k = Math.min(1, 0.15 + 0.85 * r[1]);
        text(x, r[0], b.x + 60, y, 34, INK, 'left');
        x.fillStyle = 'rgba(19,40,74,0.12)'; roundRect(x, { x: b.x + 280, y: y - 16, w: 460, h: 32 }, 16); x.fill();
        x.fillStyle = r[2]; roundRect(x, { x: b.x + 280, y: y - 16, w: 460 * k * Math.min(1, this.stateT / 0.8), h: 32 }, 16); x.fill();
      }, this);
      text(x, 'Hold anywhere to pull up', W / 2, 1010, 44, '#ffffff', 'center');
      return;
    }
    var c = A.cloudFor(st.x);
    card(x, { x: 40, y: 36, w: 400, h: 150 }, 'rgba(255,250,240,0.95)');
    text(x, 'CLOUD ' + c, 80, 100, 78, '#2c6fb7', 'left', '900');
    text(x, Math.round(st.x) + ' m', 82, 158, 34, INK, 'left', '600');
    if (this.state === 'fly') {
      var nb = A.nextBubble(st.x, this.seed);
      if (this.stateT < 3.5) text(x, 'Hold anywhere to pull up', W / 2, 1010, 44, '#ffffff', 'center');
      else if (nb && nb.x - st.x < 30 && nb.x > st.x) text(x, 'Warm air ahead! Fly through it to climb', W / 2, 1010, 42, GOLD, 'center');
    }
    this.pops.forEach(function (p) {
      var k = p.t / 1.4, s = 1 + 0.4 * Math.sin(Math.min(1, k * 3) * Math.PI);
      x.save(); x.globalAlpha = 1 - k * k; x.translate(W / 2, 330 - k * 60); x.scale(s, s);
      text(x, p.text, 0, 0, 110, GOLD, 'center', '900'); x.restore();
    });
  };
  G.resultCard = function (x) {
    if (this.stateT < 0.6) return;
    var f = this.flight, b = { x: 460, y: 150, w: 1000, h: 820 };
    x.fillStyle = 'rgba(8,30,70,' + Math.min(0.45, (this.stateT - 0.6)) + ')'; x.fillRect(0, 0, W, H);
    card(x, b, PAPER);
    text(x, 'Your drawing flew to', b.x + b.w / 2, b.y + 80, 48, INK, 'center', '600');
    text(x, 'CLOUD ' + f.cloud, b.x + b.w / 2, b.y + 200, 170, '#2c6fb7', 'center', '900');
    drawGlider(x, this.body.outline, b.x + b.w / 2, b.y + 410, 0, 200);
    text(x, Math.round(f.distance) + ' m in ' + f.time.toFixed(1) + ' s', b.x + b.w / 2, b.y + 560, 44, INK, 'center', '600');
    text(x, 'It now flies in today\'s sky with ' + (this.sky.count - 1) + ' others.', b.x + b.w / 2, b.y + 625, 34, 'rgba(19,40,74,0.75)', 'center', '600');
    card(x, AGAIN_BTN, GOLD); text(x, 'Draw again', AGAIN_BTN.x + AGAIN_BTN.w / 2, AGAIN_BTN.y + AGAIN_BTN.h / 2, 56, INK, 'center', '900');
    if (this.justRose) text(x, 'Your flight broke the booth through to the sunrise!', W / 2, 110, 46, GOLD, 'center', '900');
  };

  // ---------- loop ----------
  G.frame = function (now) {
    var dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.update(dt); this.render();
  };

  function boot() {
    var c = document.getElementById('game');
    var g = new Game(c);
    root.DTF.game = g;
    (function loop(now) { g.frame(now); root.requestAnimationFrame(loop); })(root.performance.now());
    return g;
  }
  root.DTF.boot = boot; root.DTF.Game = Game;
})(window);
