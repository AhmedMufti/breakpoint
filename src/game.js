/* Drawn to Fly - the booth game: draw, read the wing, fly, land, join today's sky. */
(function (root) {
  'use strict';
  var A = root.DTF.aero, SKY = root.DTF.sky, AU = root.DTF.audio;
  var W = 1920, H = 1080;                       // logical canvas
  var PAD = { x: 1010, y: 190, w: 780, h: 600 };
  var FLY_BTN = { x: 1010, y: 830, w: 520, h: 130 }, CLEAR_BTN = { x: 1570, y: 830, w: 220, h: 130 };
  var AGAIN_BTN = { x: 760, y: 840, w: 400, h: 110 };
  var PX = 18;                                  // pixels per metre in flight
  var GLIDER_SCALE = 9;                         // a 1 m drawing is drawn 9 m wide so you can see it
  var INK = '#13284a', PAPER = '#fffaf0', GOLD = '#ffc94d', BLUE = '#1f6fc4';
  var FILLS = ['#ffd166', '#ff9fb8', '#8be3c3', '#c3b5ff', '#9fd8ff', '#ffb38a'];
  var FONT = 'Fredoka, "Trebuchet MS", system-ui, sans-serif';
  var IDLE_DEMO = 18;                           // seconds on an empty pad before a fan's flight replays

  function Game(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.state = 'draw'; this.t = 0; this.stateT = 0;
    this.strokes = []; this.cur = null; this.msg = null; this.msgT = 0;
    this.sky = SKY.load();
    this.ambient = this.makeAmbient();
    this.seed = 1; this.flight = null; this.body = null; this.holding = false;
    this.lastInput = 0; this.pops = []; this.trail = []; this.demo = false;
    this.bind(); this.resize();
  }
  var G = Game.prototype;

  // ---------- input ----------
  G.bind = function () {
    var self = this, c = this.c;
    function pos(e) { var r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
    c.addEventListener('pointerdown', function (e) { AU.on(); try { c.setPointerCapture && c.setPointerCapture(e.pointerId); } catch (_) {} self.pointerDown(pos(e)); });
    c.addEventListener('pointermove', function (e) { self.pointerMove(pos(e)); });
    c.addEventListener('pointerup', function (e) { self.pointerUp(pos(e)); });
    c.addEventListener('pointercancel', function (e) { self.pointerUp(pos(e)); });
    root.addEventListener('keydown', function (e) { if (e.key === ' ') self.holding = self.state === 'fly'; if (e.key === 'Enter' && self.state === 'draw') self.launch(); });
    root.addEventListener('keyup', function (e) { if (e.key === ' ') self.holding = false; });
    root.addEventListener('resize', function () { self.resize(); });
  };
  function inside(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
  G.pointerDown = function (p) {
    this.lastInput = this.t;
    if (this.demo) { this.reset(); return; }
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
    this.demo = false;
    this.body = body; this.seed = (this.sky.count + 1) * 7919 + this.strokes.length;
    this.fill = FILLS[(this.sky.count) % FILLS.length];
    this.readCaption = caption(body);
    this.setState('read');
  };
  G.startDemo = function () {
    var fl = this.sky.flights, pick = fl[Math.floor(this.t * 7) % fl.length];
    var strokes = pick.o.map(function (l) { return l.map(function (p) { return { x: p[0] * 300, y: -p[1] * 300 }; }); });
    var body = A.makeBody(strokes, { minSize: 10 });
    if (!body || body.error) return;
    this.demo = true; this.demoCloud = pick.c;
    this.body = body; this.seed = 4242 + fl.indexOf(pick); this.fill = FILLS[fl.indexOf(pick) % FILLS.length];
    this.startFlight();
  };
  G.startFlight = function () {
    this.sim = A.createFlight(this.body, { seed: this.seed });
    this.ghost = null;
    var best = null;
    this.sky.flights.forEach(function (f) { if (!best || f.d > best.d) best = f; });
    if (best && !this.demo) {
      var gs = best.o.map(function (l) { return l.map(function (p) { return { x: p[0] * 300, y: -p[1] * 300 }; }); });
      var gb = A.makeBody(gs, { minSize: 10 });
      if (gb && !gb.error) this.ghost = { body: gb, sim: A.createFlight(gb, { seed: this.seed }), cloud: best.c };
    }
    this.cloudShown = 1; this.trail = []; this.inWarm = false; this.pops = [];
    if (!this.demo) AU.launch();
    this.setState('fly');
  };
  G.finish = function () {
    var f = this.sim.result();
    this.flight = f;
    if (this.demo) { this.reset(); return; }
    var better = this.sky.flights.filter(function (o) { return o.d < f.distance; }).length;
    this.rank = this.sky.flights.length ? Math.round(better / this.sky.flights.length * 100) : 100;
    this.justRose = SKY.add(this.sky, { outline: this.body.outline, cloud: f.cloud, distance: f.distance });
    this.tip = tipFor(this.body, f);
    this.ambient = this.makeAmbient();
    AU.land(); var n = f.cloud; setTimeout(function () { AU.result(n); }, 400);
    this.setState('land');
  };
  G.reset = function () { this.strokes = []; this.body = null; this.sim = null; this.flight = null; this.demo = false; this.lastInput = this.t; this.setState('draw'); };

  // what the read says: tied to the player's own drawing
  function caption(body) {
    var s = body.stats;
    if (body.ink > 4.5) return 'Lots of edges: it will brake hard.';
    if (body.slim > 0.72) return 'Long and slim: a real wing!';
    if (body.slim < 0.3) return 'Round and puffy: it will float down.';
    if (s.lift > 0.6) return 'Nice wing! Watch it glide.';
    return 'Chunky but brave!';
  }
  function tipFor(body, f) {
    if (body.ink > 4.5) return 'Tip: fewer spikes and squiggles = less drag.';
    if (body.slim < 0.5) return 'Tip: draw it longer and slimmer to glide further.';
    if (f.cloud < 7) return 'Tip: hold to pull up and fly through the golden warm air.';
    return 'Great wing! Can you beat Cloud ' + f.cloud + '?';
  }

  // ---------- update ----------
  G.update = function (dt) {
    this.t += dt; this.stateT += dt; if (this.msgT > 0) this.msgT -= dt;
    this.ambient.forEach(function (g) { g.x -= g.v * dt; if (g.x < -140) g.x = W + 140; });
    if (this.state === 'read' && this.stateT > 2.4) this.startFlight();
    if (this.state === 'fly') {
      var steps = Math.round(dt / A.P.dt), hold = this.demo ? this.demoHold() : this.holding;
      for (var i = 0; i < steps && !this.sim.done; i++) { this.sim.step(hold); if (this.ghost && !this.ghost.sim.done) this.ghost.sim.step(false); }
      var st = this.sim.st;
      if (this.stateT % 0.05 < dt) this.trail.push({ x: st.x, y: st.y });
      if (this.trail.length > 220) this.trail.shift();
      var c = A.cloudFor(st.x);
      if (c > this.cloudShown) { this.cloudShown = c; if (!this.demo) AU.cloud(c); this.pops.push({ text: 'CLOUD ' + c + '!', t: 0 }); }
      var up = A.thermalAt(st.x, st.y, this.seed);
      if (up > 1 && !this.inWarm) { this.inWarm = true; if (!this.demo) AU.warm(); } else if (up <= 1) this.inWarm = false;
      if (this.sim.done) this.finish();
    }
    this.pops.forEach(function (p) { p.t += dt; });
    this.pops = this.pops.filter(function (p) { return p.t < 1.3; });
    if (this.state === 'land' && this.stateT > 14) this.reset();
    if (this.state === 'draw') {
      if (this.hasInk() && this.t - this.lastInput > 45) this.strokes = [];
      if (!this.hasInk() && this.t - this.lastInput > IDLE_DEMO && this.sky.flights.length) this.startDemo();
    }
  };
  G.demoHold = function () { var st = this.sim.st, b = A.nextBubble(st.x, this.seed); return !!(b && b.y > st.y + 1 && b.x - st.x < 30 && b.x - st.x > -3); };

  // ---------- drawing helpers ----------
  G.resize = function () {
    var dpr = root.devicePixelRatio || 1, w = root.innerWidth || W, h = root.innerHeight || H;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.scale = Math.min(this.c.width / W, this.c.height / H);
    this.ox = (this.c.width - W * this.scale) / 2; this.oy = (this.c.height - H * this.scale) / 2;
  };
  function text(x, s, px, py, size, color, align, weight, maxW) {
    x.font = (weight === '600' ? '600' : '700') + ' ' + size + 'px ' + FONT;
    x.textAlign = align || 'left'; x.textBaseline = 'middle'; x.fillStyle = color;
    if (maxW) x.fillText(s, px, py, maxW); else x.fillText(s, px, py);
  }
  function roundRect(x, b, r) {
    x.beginPath(); x.moveTo(b.x + r, b.y); x.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r); x.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
    x.arcTo(b.x, b.y + b.h, b.x, b.y, r); x.arcTo(b.x, b.y, b.x + b.w, b.y, r); x.closePath();
  }
  function card(x, b, fill, r) {
    r = r || 28;
    x.fillStyle = 'rgba(8,30,70,0.22)'; roundRect(x, { x: b.x + 6, y: b.y + 10, w: b.w, h: b.h }, r); x.fill();
    x.fillStyle = fill; roundRect(x, b, r); x.fill();
  }
  function pill(x, s, cx, cy, size, fg, bg) {
    x.font = '700 ' + size + 'px ' + FONT; var w = x.measureText(s).width + size * 1.4;
    card(x, { x: cx - w / 2, y: cy - size * 0.85, w: w, h: size * 1.7 }, bg, size * 0.85);
    text(x, s, cx, cy + 2, size, fg, 'center');
  }
  function mix(a, b, k) {
    var pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
    var pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
    return 'rgb(' + pa.map(function (v, i) { return Math.round(v + (pb[i] - v) * k); }).join(',') + ')';
  }
  // the sky warms toward sunrise as the booth climbs
  function sky(x, k) {
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, mix('#0a2e6e', '#2b2f7a', k)); g.addColorStop(0.45, mix('#1f7fd6', '#7d6fd0', k));
    g.addColorStop(0.8, mix('#8fd3ff', '#ffb08a', k)); g.addColorStop(1, mix('#d8f1ff', '#ffe3a3', k));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  function puffs(x, cx, cy, r, color, shadow) {
    var bumps = [[-1.1, 0.25, 0.65], [-0.45, -0.15, 0.85], [0.35, -0.3, 1], [1.05, 0.1, 0.7], [0, 0.35, 0.9]];
    function path(dx, dy) { x.beginPath(); bumps.forEach(function (b) { var px = cx + b[0] * r + dx, py = cy + b[1] * r + dy; x.moveTo(px + b[2] * r, py); x.arc(px, py, b[2] * r, 0, Math.PI * 2); }); }
    if (shadow) { x.fillStyle = shadow; path(8, 12); x.fill(); }
    x.fillStyle = color; path(0, 0); x.fill();
  }
  // paper-cut layer of clouds across the screen
  function cloudLayer(x, offset, y, color, shadow, r, gap, seed, noFill) {
    var start = Math.floor(offset / gap) - 1;
    for (var i = start; i < start + W / gap + 3; i++) {
      var cx = i * gap - offset, j = Math.sin(i * 12.9898 + seed) * 43758.5453; j -= Math.floor(j);
      puffs(x, cx, y + (j - 0.5) * 36, r * (0.8 + j * 0.4), color, shadow);
    }
    if (!noFill) { x.fillStyle = color; x.fillRect(0, y + r * 0.55, W, H); }
  }
  // Cloud 9: the summit on the horizon, rimmed with gold
  function summit(x, cx, cy, s, k) {
    var glow = x.createRadialGradient(cx, cy - 40 * s, 10, cx, cy - 40 * s, 360 * s);
    glow.addColorStop(0, 'rgba(255,214,120,' + (0.55 + 0.4 * k) + ')'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    x.fillStyle = glow; x.fillRect(cx - 400 * s, cy - 420 * s, 800 * s, 600 * s);
    var parts = [[0, -150, 120], [-120, -70, 110], [120, -80, 105], [-230, 10, 90], [230, 0, 95], [0, -40, 140]];
    x.fillStyle = '#ffe7a8';
    x.beginPath(); parts.forEach(function (p) { x.moveTo(cx + p[0] * s + p[2] * s + 6, cy + p[1] * s - 6); x.arc(cx + p[0] * s, cy + p[1] * s - 6, p[2] * s + 6, 0, 6.29); }); x.fill();
    x.fillStyle = '#ffffff';
    x.beginPath(); parts.forEach(function (p) { x.moveTo(cx + p[0] * s + p[2] * s, cy + p[1] * s); x.arc(cx + p[0] * s, cy + p[1] * s, p[2] * s, 0, 6.29); }); x.fill();
    // badge
    x.fillStyle = GOLD; x.beginPath(); x.arc(cx, cy - 175 * s, 62 * s, 0, 6.29); x.fill();
    text(x, '9', cx, cy - 170 * s, 84 * s, INK, 'center');
  }
  // a glider from its outline (body coordinates, metres around the centre of mass), with a face
  function glider(x, outline, cx, cy, ang, size, o) {
    o = o || {};
    x.save(); x.translate(cx, cy); x.rotate(-ang);
    x.lineJoin = 'round'; x.lineCap = 'round';
    var maxx = -1e9, sumy = 0, n = 0;
    outline.forEach(function (l) {
      var pts = l.map(function (p) { return Array.isArray(p) ? { x: p[0], y: p[1] } : p; });
      pts.forEach(function (p) { if (p.x > maxx) maxx = p.x; sumy += p.y; n++; });
      x.beginPath();
      pts.forEach(function (p, i) { var px = p.x * size, py = -p.y * size; if (i) x.lineTo(px, py); else x.moveTo(px, py); });
      var a = pts[0], b = pts[pts.length - 1], closed = Math.hypot(a.x - b.x, a.y - b.y) < 0.18;
      if (closed) { x.closePath(); if (o.fill !== false) { x.fillStyle = o.fill || PAPER; x.fill(); } }
      x.strokeStyle = o.ink || INK; x.lineWidth = o.width || Math.max(3, size * 0.06); x.stroke();
    });
    if (o.face) {
      var ex = (maxx - 0.2) * size, ey = -(sumy / n) * size - size * 0.04, r = Math.max(6, size * 0.075);
      var blink = o.blink ? 0.15 : 1;
      [[-r * 1.25, 0], [r * 1.25, 0]].forEach(function (e) {
        x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(ex + e[0], ey, r, r * blink, 0, 0, 6.29); x.fill();
        x.strokeStyle = INK; x.lineWidth = Math.max(2, r * 0.3); x.stroke();
        if (blink > 0.5) { x.fillStyle = INK; x.beginPath(); x.arc(ex + e[0] + r * 0.35, ey + (o.look || 0) * r * 0.3, r * 0.5, 0, 6.29); x.fill(); }
      });
    }
    x.restore();
  }

  G.makeAmbient = function () {
    var fl = this.sky.flights.slice(-20), out = [], rng = root.DTF.rng.createRng('ambient' + this.sky.count);
    fl.forEach(function (f, i) { out.push({ o: f.o, c: f.c, x: rng.range(0, W), y: rng.range(36, 96), v: rng.range(14, 36), s: rng.range(60, 84), a: rng.range(-0.15, 0.15), fill: FILLS[i % FILLS.length] }); });
    return out;
  };
  G.drawAmbient = function (x, alpha, labels) {
    var self = this;
    x.save(); x.globalAlpha = alpha;
    this.ambient.forEach(function (g) {
      var gy = g.y + Math.sin(self.t * 0.8 + g.x * 0.01) * 10;
      glider(x, g.o, g.x, gy, g.a, g.s, { fill: g.fill, width: 3, face: labels });
      if (labels) { x.fillStyle = 'rgba(255,255,255,0.92)'; roundRect(x, { x: g.x - 26, y: gy + g.s * 0.42, w: 52, h: 30 }, 15); x.fill(); text(x, 'C' + g.c, g.x, gy + g.s * 0.42 + 16, 22, BLUE, 'center'); }
    });
    x.restore();
  };

  // ---------- screens ----------
  G.render = function () {
    var x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#0b2a5c'; x.fillRect(0, 0, this.c.width, this.c.height);
    x.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
    if (this.state === 'draw') this.drawScreen(x); else this.flightScreen(x);
    x.restore();
  };
  G.climbK = function () { return this.sky.sunrise ? 1 : Math.min(1, this.sky.climb / SKY.SUNRISE); };

  G.drawScreen = function (x) {
    var k = this.climbK();
    sky(x, k * 0.6);
    summit(x, 960, 1000, 0.62, k);
    cloudLayer(x, this.t * 8, 900, '#cfe9ff', 'rgba(20,70,140,0.18)', 70, 190, 1);
    cloudLayer(x, this.t * 18, 990, '#eef8ff', 'rgba(20,70,140,0.15)', 80, 230, 2);
    this.drawAmbient(x, 1, true);
    if (this.sky.count) pill(x, 'Today\'s sky: ' + this.sky.count + (this.sky.count === 1 ? " fan's glider" : " fans' gliders"), 1400, 160, 30, INK, 'rgba(255,250,240,1)');
    // title
    x.save(); x.shadowColor = 'rgba(8,30,70,0.35)'; x.shadowOffsetY = 8; x.shadowBlur = 0;
    text(x, 'DRAWN', 104, 290, 168, '#ffffff', 'left');
    text(x, 'TO FLY', 104, 450, 168, GOLD, 'left');
    x.restore();
    text(x, 'Draw anything.', 112, 590, 62, '#ffffff', 'left');
    text(x, 'It flies as far as its shape lets it.', 112, 662, 42, 'rgba(255,255,255,0.92)', 'left', '600', 820);
    this.drawClimb(x, { x: 104, y: 750, w: 820, h: 190 });
    // pad
    card(x, PAD, PAPER);
    x.fillStyle = 'rgba(19,40,74,0.07)';
    for (var gx = PAD.x + 40; gx < PAD.x + PAD.w; gx += 40) for (var gy = PAD.y + 40; gy < PAD.y + PAD.h; gy += 40) { x.beginPath(); x.arc(gx, gy, 2.5, 0, Math.PI * 2); x.fill(); }
    if (!this.hasInk()) {
      var bob = Math.sin(this.t * 3) * 8;
      text(x, 'Draw here', PAD.x + PAD.w / 2, PAD.y + 250 + bob, 76, 'rgba(19,40,74,0.32)', 'center');
      text(x, 'a potato? a cat? your name?', PAD.x + PAD.w / 2, PAD.y + 340, 36, 'rgba(19,40,74,0.3)', 'center', '600');
      // a ghost finger tracing a little wing
      var k2 = (this.t % 2.5) / 2.5, px = PAD.x + PAD.w / 2 + Math.cos(k2 * 6.28) * 170, py = PAD.y + 480 + Math.sin(k2 * 6.28) * 45;
      x.strokeStyle = 'rgba(19,40,74,0.15)'; x.lineWidth = 8; x.beginPath(); x.ellipse(PAD.x + PAD.w / 2, PAD.y + 480, 170, 45, 0, 0, 6.28 * k2); x.stroke();
      x.fillStyle = 'rgba(19,40,74,0.3)'; x.beginPath(); x.arc(px, py, 18, 0, 6.29); x.fill();
    }
    x.lineJoin = 'round'; x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = 10;
    this.strokes.forEach(function (s) { x.beginPath(); s.forEach(function (p, i) { if (i) x.lineTo(p.x, p.y); else x.moveTo(p.x, p.y); }); x.stroke(); });
    // buttons appear once there's ink
    if (this.hasInk()) {
      var pulse = 1 + Math.sin(this.t * 6) * 0.02;
      x.save(); x.translate(FLY_BTN.x + FLY_BTN.w / 2, FLY_BTN.y + FLY_BTN.h / 2); x.scale(pulse, pulse);
      card(x, { x: -FLY_BTN.w / 2, y: -FLY_BTN.h / 2, w: FLY_BTN.w, h: FLY_BTN.h }, GOLD);
      text(x, 'FLY!', 0, 4, 84, INK, 'center'); x.restore();
      card(x, CLEAR_BTN, 'rgba(255,255,255,0.92)'); text(x, 'Clear', CLEAR_BTN.x + CLEAR_BTN.w / 2, CLEAR_BTN.y + CLEAR_BTN.h / 2 + 3, 46, INK, 'center');
    }
    if (this.msgT > 0) {
      var mb = { x: PAD.x + 90, y: PAD.y + PAD.h / 2 - 70, w: PAD.w - 180, h: 140 };
      card(x, mb, '#ff6b5e'); text(x, this.msg, mb.x + mb.w / 2, mb.y + mb.h / 2 + 3, 46, '#ffffff', 'center', '700', mb.w - 40);
    }
  };
  G.drawClimb = function (x, b) {
    var s = this.sky, k = this.climbK();
    card(x, b, PAPER, 26);
    text(x, s.sunrise ? 'The booth reached the sunrise!' : 'Together to the sunrise', b.x + 36, b.y + 48, 42, INK, 'left');
    // the sun, rising as the bar fills
    var sunX = b.x + b.w - 80, sunY = b.y + 60 + (1 - k) * 22;
    x.save(); x.beginPath(); x.rect(sunX - 60, b.y + 10, 120, 74); x.clip();
    x.fillStyle = GOLD; x.beginPath(); x.arc(sunX, sunY + 20, 34, 0, 6.29); x.fill();
    x.strokeStyle = GOLD; x.lineWidth = 6; x.lineCap = 'round';
    for (var r = 0; r < 7; r++) { var an = Math.PI + r * Math.PI / 6; x.beginPath(); x.moveTo(sunX + Math.cos(an) * 46, sunY + 20 + Math.sin(an) * 46); x.lineTo(sunX + Math.cos(an) * 60, sunY + 20 + Math.sin(an) * 60); x.stroke(); }
    x.restore();
    var bar = { x: b.x + 36, y: b.y + 86, w: b.w - 72, h: 36 };
    x.fillStyle = 'rgba(19,40,74,0.1)'; roundRect(x, bar, 18); x.fill();
    var g = x.createLinearGradient(bar.x, 0, bar.x + bar.w, 0); g.addColorStop(0, '#ff9f68'); g.addColorStop(1, GOLD);
    x.fillStyle = g; roundRect(x, { x: bar.x, y: bar.y, w: Math.max(36, bar.w * k), h: bar.h }, 18); x.fill();
    text(x, s.sunrise ? 'Every glider today rode the sunrise.' : 'Every flight adds its clouds: ' + Math.min(s.climb, SKY.SUNRISE) + ' of ' + SKY.SUNRISE + ' climbed', b.x + 36, b.y + 155, 32, 'rgba(19,40,74,0.7)', 'left', '600', b.w - 72);
  };

  G.camera = function () {
    var reading = this.state === 'read', st = this.sim ? this.sim.st : null;
    var gx = reading || !st ? 0 : st.x, gy = reading || !st ? A.P.cliffHeight : st.y;
    var cy = Math.max(24, Math.min(gy, 70));
    return { x: gx - (W * 0.36) / PX, y: cy + (H * 0.5) / PX };
  };
  function gateY(d) { return Math.max(9, Math.min(48, A.P.cliffHeight - d * 0.3 + 8)); }
  G.flightScreen = function (x) {
    var self = this, cam = this.camera(), k = this.climbK();
    function sx(wx) { return (wx - cam.x) * PX; }
    function sy(wy) { return (cam.y - wy) * PX; }
    var reading = this.state === 'read', st = this.sim && !reading ? this.sim.st : { x: 0, y: A.P.cliffHeight + 1.6, a: 0 };
    sky(x, k * 0.6);
    // the Cloud 9 summit drifts closer the further you fly
    x.save(); x.globalAlpha = 0.85; summit(x, W - 250 - Math.min(250, cam.x * 0.6), Math.min(H - 40, sy(0) + 20), 0.55, k); x.restore();
    cloudLayer(x, cam.x * PX * 0.12, 260, 'rgba(255,255,255,0.35)', null, 50, 380, 3, true);
    if (!reading) this.drawAmbient(x, 0.22);
    // numbered signposts standing out of the cloud sea
    if (!reading) A.LAYERS.forEach(function (d, i) {
      if (i === 0) return;
      var gx = sx(d); if (gx < -120 || gx > W + 120) return;
      var passed = st.x >= d, top = sy(gateY(d));
      x.fillStyle = passed ? '#e0a92e' : 'rgba(255,255,255,0.85)'; x.fillRect(gx - 5, top, 10, H);
      x.fillStyle = 'rgba(8,30,70,0.2)'; x.beginPath(); x.arc(gx + 6, top + 8, 54, 0, 6.29); x.fill();
      x.fillStyle = passed ? GOLD : '#ffffff'; x.beginPath(); x.arc(gx, top, 54, 0, 6.29); x.fill();
      x.strokeStyle = passed ? '#e0a92e' : BLUE; x.lineWidth = 6; x.stroke();
      text(x, String(i + 1), gx, top + 4, 66, passed ? INK : BLUE, 'center');
    });
    // warm air: pulsing golden rings with rising chevrons
    A.bubblesNear(st.x + 40, this.seed).concat(A.bubblesNear(st.x, this.seed)).forEach(function (b) {
      var bx = sx(b.x), by = sy(b.y), r = b.r * PX;
      if (bx < -r || bx > W + r) return;
      var p = 1 + 0.05 * Math.sin(self.t * 5 + b.x);
      var g = x.createRadialGradient(bx, by, r * 0.2, bx, by, r * p);
      g.addColorStop(0, 'rgba(255,214,102,0.5)'); g.addColorStop(1, 'rgba(255,214,102,0.12)');
      x.fillStyle = g; x.beginPath(); x.arc(bx, by, r * p, 0, 6.29); x.fill();
      x.strokeStyle = 'rgba(255,201,77,0.95)'; x.lineWidth = 5; x.setLineDash([18, 12]); x.lineDashOffset = -self.t * 40;
      x.beginPath(); x.arc(bx, by, r * p, 0, 6.29); x.stroke(); x.setLineDash([]);
      x.strokeStyle = '#ffffff'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
      for (var c = 0; c < 3; c++) {
        var yy = by + r * 0.5 - ((self.t * 70 + c * r * 0.45) % (r * 1.1));
        x.beginPath(); x.moveTo(bx - 24, yy + 16); x.lineTo(bx, yy - 6); x.lineTo(bx + 24, yy + 16); x.stroke();
      }
    });
    // the launch tower: one sculpted cloud with a lit top
    var cliffX = sx(0), top = sy(A.P.cliffHeight);
    var cg = x.createLinearGradient(0, top, 0, H); cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#cfe6fb');
    x.fillStyle = cg; x.beginPath(); x.moveTo(cliffX - 1200, H); x.lineTo(cliffX - 1200, top + 10);
    for (var i = 0; i < 9; i++) { var px = cliffX - 1200 + i * 150; x.quadraticCurveTo(px + 75, top - 40 - (i % 2) * 20, px + 150, top + 10); }
    for (var j = 0; j < 8; j++) { var py = top + 10 + j * 130; x.quadraticCurveTo(cliffX + 40 + (j % 2) * 26, py + 65, cliffX - 10, py + 130); }
    x.lineTo(cliffX - 10, H); x.closePath(); x.fill();
    // trail
    if (this.trail.length > 1) {
      x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 6; x.setLineDash([16, 14]); x.lineCap = 'round'; x.beginPath();
      this.trail.forEach(function (p, i) { if (i) x.lineTo(sx(p.x), sy(p.y)); else x.moveTo(sx(p.x), sy(p.y)); });
      x.stroke(); x.setLineDash([]);
    }
    // glider
    var gsx = sx(st.x), gsy = sy(st.y), ang = st.a || 0, size = GLIDER_SCALE * PX * (reading ? Math.min(1, 0.6 + this.stateT) : 1);
    if (!reading) {
      var v = Math.hypot(this.sim.st.vx, this.sim.st.vy), dir = Math.atan2(this.sim.st.vy, this.sim.st.vx);
      x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 4; x.lineCap = 'round';
      for (var w = -1; w <= 1; w++) { var len = 40 + v * 3, ox = -Math.cos(dir) * 90, oy = Math.sin(dir) * 90 + w * 26;
        x.beginPath(); x.moveTo(gsx + ox, gsy + oy); x.lineTo(gsx + ox - Math.cos(dir) * len, gsy + oy + Math.sin(dir) * len); x.stroke(); }
    }
    if (this.ghost && !reading) {
      var gst = this.ghost.sim.st;
      x.save(); x.globalAlpha = 0.45; glider(x, this.ghost.body.outline, sx(gst.x), sy(gst.y), gst.a, GLIDER_SCALE * PX * 0.8, { fill: GOLD, ink: '#b8860b' }); x.restore();
      if (Math.abs(sx(gst.x) - gsx) > 160 && sx(gst.x) > 0 && sx(gst.x) < W) text(x, "Today's best", sx(gst.x), sy(gst.y) - 110, 28, '#ffe39a', 'center');
    }
    if (!reading) { x.save(); x.globalAlpha = 0.22; glider(x, this.body.outline, gsx + 14, gsy + 22, ang, size, { fill: '#0b2a5c', ink: '#0b2a5c' }); x.restore(); }
    glider(x, this.body.outline, gsx, gsy, ang, size, { fill: this.fill, face: true, blink: (this.t % 3.2) < 0.12, look: this.holding ? -1 : 1 });
    // cloud sea (the ground)
    cloudLayer(x, cam.x * PX, sy(0) - 20, '#ffffff', 'rgba(20,70,140,0.18)', 80, 210, 5);
    this.hud(x, st, reading);
    if (this.state === 'land') this.resultCard(x);
  };
  G.hud = function (x, st, reading) {
    if (reading) {
      var s = this.body.stats, b = { x: 660, y: 70, w: 900, h: 340 };
      card(x, b, PAPER);
      text(x, this.readCaption, b.x + b.w / 2, b.y + 62, 48, INK, 'center', '700', b.w - 60);
      var rows = [['LIFT', s.lift, '#2fb36b', 'more = further', s.lift], ['DRAG', s.drag, '#ff6b5e', 'less = further', 1 - s.drag], ['BALANCE', s.balance, '#2c9be0', 'more = steadier', s.balance]];
      var worst = rows.reduce(function (m, r, i) { return r[4] < rows[m][4] ? i : m; }, 0);
      rows.forEach(function (r, i) {
        var y = b.y + 145 + i * 64, kk = Math.min(1, 0.15 + 0.85 * r[1]) * Math.min(1, this.stateT / 0.8);
        var pulse = i === worst && this.stateT > 1 ? 0.5 + 0.5 * Math.sin(this.t * 10) : 0;
        text(x, r[0], b.x + 50, y + 2, 38, INK, 'left');
        x.fillStyle = 'rgba(19,40,74,0.1)'; roundRect(x, { x: b.x + 270, y: y - 17, w: 380, h: 34 }, 17); x.fill();
        x.fillStyle = r[2]; roundRect(x, { x: b.x + 270, y: y - 17, w: Math.max(34, 380 * kk), h: 34 }, 17); x.fill();
        if (pulse) { x.strokeStyle = 'rgba(255,107,94,' + pulse + ')'; x.lineWidth = 5; roundRect(x, { x: b.x + 264, y: y - 23, w: 392, h: 46 }, 23); x.stroke(); }
        text(x, r[3], b.x + 670, y + 2, 28, 'rgba(19,40,74,0.6)', 'left', '600');
      }, this);
      pill(x, 'Hold anywhere to pull up', W / 2, 900, 42, '#ffffff', 'rgba(8,30,70,0.55)');
      return;
    }
    if (this.state === 'land') return;
    var c = A.cloudFor(st.x);
    card(x, { x: 40, y: 36, w: 420, h: 150 }, PAPER);
    text(x, 'CLOUD ' + c, 72, 88, 64, BLUE, 'left', '700', 250);
    text(x, Math.round(st.x) + ' m', 440, 90, 34, INK, 'right', '600');
    for (var d = 1; d <= 9; d++) { x.fillStyle = d <= c ? GOLD : 'rgba(19,40,74,0.15)'; x.beginPath(); x.arc(72 + (d - 1) * 42, 148, d === 9 ? 15 : 12, 0, 6.29); x.fill(); }
    text(x, '9', 72 + 8 * 42, 150, 18, INK, 'center');
    if (this.demo) pill(x, "Replay: a fan's glider. Tap to draw your own!", W / 2, 900, 42, INK, GOLD);
    else if (this.state === 'fly') {
      var nb = A.nextBubble(st.x, this.seed);
      if (this.stateT < 3.5) pill(x, 'Hold anywhere to pull up', W / 2, 900, 42, '#ffffff', 'rgba(8,30,70,0.55)');
      else if (nb && nb.x - st.x < 30 && nb.x > st.x) pill(x, 'Warm air ahead! Fly through it to climb', W / 2, 900, 42, INK, GOLD);
    }
    this.pops.forEach(function (p) {
      var kk = p.t / 1.3, s = 1 + 0.25 * Math.sin(Math.min(1, kk * 3) * Math.PI);
      x.save(); x.globalAlpha = 1 - kk * kk; x.translate(W / 2 + 200, 110); x.scale(s, s);
      pill(x, p.text, 0, 0, 64, INK, GOLD); x.restore();
    });
  };
  G.resultCard = function (x) {
    if (this.stateT < 0.6) return;
    var f = this.flight, b = { x: 440, y: 120, w: 1040, h: 870 };
    x.fillStyle = 'rgba(8,30,70,' + Math.min(0.3, (this.stateT - 0.6) * 0.6) + ')'; x.fillRect(0, 0, W, H);
    card(x, b, PAPER);
    text(x, 'Your drawing flew to', b.x + b.w / 2, b.y + 70, 48, INK, 'center', '600');
    text(x, 'CLOUD ' + f.cloud, b.x + b.w / 2, b.y + 180, 170, BLUE, 'center');
    glider(x, this.body.outline, b.x + b.w / 2, b.y + 390, 0, 210, { fill: this.fill, face: true, blink: (this.t % 3.2) < 0.12 });
    text(x, Math.round(f.distance) + ' m in ' + f.time.toFixed(1) + ' s' + (this.sky.count > 1 ? ' · further than ' + this.rank + '% of today' : ''), b.x + b.w / 2, b.y + 560, 42, INK, 'center', '600', b.w - 80);
    text(x, this.tip, b.x + b.w / 2, b.y + 628, 36, '#c06a00', 'center', '600', b.w - 80);
    text(x, "It now flies in today's sky.", b.x + b.w / 2, b.y + 684, 32, 'rgba(19,40,74,0.6)', 'center', '600');
    card(x, AGAIN_BTN, GOLD); text(x, 'Draw again', AGAIN_BTN.x + AGAIN_BTN.w / 2, AGAIN_BTN.y + AGAIN_BTN.h / 2 + 3, 56, INK, 'center');
    if (this.justRose) pill(x, 'Your flight broke the booth through to the sunrise!', W / 2, 70, 44, INK, GOLD);
  };

  // ---------- loop ----------
  G.frame = function (now) {
    var dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.update(dt); this.render();
  };
  function boot() {
    var c = document.getElementById('game'), g = new Game(c);
    root.DTF.game = g;
    (function loop(now) { g.frame(now); root.requestAnimationFrame(loop); })(root.performance.now());
    return g;
  }
  root.DTF.boot = boot; root.DTF.Game = Game;
})(window);
