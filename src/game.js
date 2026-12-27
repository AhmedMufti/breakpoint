/* Drawn to Fly - the booth game: draw, read the wing, fly, land, join today's sky. */
(function (root) {
  'use strict';
  var A = root.DTF.aero, SKY = root.DTF.sky, AU = root.DTF.audio, PC = root.DTF.postcard;
  var W = 1920, H = 1080;                       // logical canvas
  var PAD = { x: 1010, y: 190, w: 780, h: 600 };
  var FLY_BTN = { x: 1010, y: 830, w: 520, h: 130 }, CLEAR_BTN = { x: 1570, y: 830, w: 220, h: 130 };
  var AGAIN_BTN = { x: 760, y: 870, w: 400, h: 110 };
  var RETRY_BTN = { x: 540, y: 870, w: 400, h: 110 }, DRAW2_BTN = { x: 980, y: 870, w: 400, h: 110 };
  var PX = 18;                                  // pixels per metre in flight
  var GLIDER_SCALE = 9;                         // a 1 m drawing is drawn 9 m wide so you can see it
  var INK = '#13284a', PAPER = '#fffaf0', GOLD = '#ffc94d', BLUE = '#1f6fc4';
  var FILLS = ['#ffd166', '#ff9fb8', '#8be3c3', '#c3b5ff', '#9fd8ff', '#ffb38a'];
  var GLIDER_FILLS = ['#8be3c3', '#9fd8ff', '#b9f0a8'];      // gliders: cool greens and blues
  var BOUNCER_FILLS = ['#c3b5ff', '#ff9fb8', '#e0a8ff'];     // bouncers: purples and pinks
  var FONT = 'Fredoka, "Trebuchet MS", system-ui, sans-serif';
  var PLAY_SPEED = A.P.playSpeed;                         // flights play a little faster than real time: snappier at a booth
  var IDLE_DEMO = 9;
  var GUIDE_KEY = 'dtf.guide.v1';
  var HELP_BTN = { x: 1806, y: 78, w: 88, h: 88 };                            // seconds on an empty pad before a fan's flight replays

  function Game(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.state = 'draw'; this.t = 0; this.stateT = 0;
    this.strokes = []; this.cur = null; this.msg = null; this.msgT = 0;
    this.sky = SKY.load();
    this.ambient = this.makeAmbient();
    this.seed = 1; this.flight = null; this.body = null; this.holding = false;
    this.lastInput = 0; this.pops = []; this.trail = []; this.demo = false;
    // mouse or touch: every hint speaks the way this device is played (click/hold the mouse vs drag/hold a finger)
    this.touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
    var seen = null; try { seen = root.localStorage.getItem(GUIDE_KEY); } catch (e) { seen = null; }
    this.guide = !seen;
    this.bind(); this.resize();
  }
  var G = Game.prototype;

  // ---------- input ----------
  G.bind = function () {
    var self = this, c = this.c;
    function pos(e) { var r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
    c.addEventListener('pointerdown', function (e) { if (e.pointerType) self.touch = e.pointerType !== 'mouse'; AU.on(); try { c.setPointerCapture && c.setPointerCapture(e.pointerId); } catch (_) {} self.pointerDown(pos(e)); });
    c.addEventListener('pointermove', function (e) { self.pointerMove(pos(e), e.pointerType); });
    c.addEventListener('pointerup', function (e) { self.pointerUp(pos(e)); });
    c.addEventListener('pointercancel', function (e) { self.pointerUp(pos(e)); });
    root.addEventListener('keydown', function (e) { if (e.key === ' ') self.holding = self.state === 'fly'; if (e.key === 'Enter' && self.state === 'draw') self.launch(); if ((e.key === 'S' || e.key === 's') && e.shiftKey && self.state === 'draw' && self.sky.flights.length) self.startSunrise(); });
    // booth staff keys on the draw screen: H takes down the last drawing, D shows today's numbers
    root.addEventListener('keydown', function (e) { if (self.state !== 'draw') return; if (e.key === 'h' || e.key === 'H') self.hideLast(); if (e.key === 'd' || e.key === 'D') self.showStats = !self.showStats; if ((e.key === 'C' || e.key === 'c') && e.shiftKey) self.clearSky(); if ((e.key === 'P' || e.key === 'p') && e.shiftKey) self.askPro(); if (e.key === '?') self.guide = true; });
    root.addEventListener('keyup', function (e) { if (e.key === ' ') self.holding = false; if (/^(ArrowUp|ArrowDown|w|W|s|S)$/.test(e.key)) self.keyU = 0; });
    // keyboard steering too: up/W climbs, down/S dives
    root.addEventListener('keydown', function (e) { if (self.state !== 'fly') return; if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') self.keyU = 1; if (e.key === 'ArrowDown' || ((e.key === 's' || e.key === 'S') && !e.shiftKey)) self.keyU = -1; });
    root.addEventListener('resize', function () { self.resize(); });
  };
  function inside(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
  G.pointerDown = function (p) {
    this.lastInput = this.t;
    if (this.demo) { this.reset(); return; }
    if (this.state === 'draw' && this.guide) { this.closeGuide(); if (!inside(p, PAD)) return; }
    if (this.state === 'draw' && !this.guide && inside(p, HELP_BTN)) { this.guide = true; return; }
    if (this.state === 'draw') {
      if (inside(p, PAD)) { this.cur = [{ x: p.x, y: p.y }]; this.strokes.push(this.cur); return; }
      if (this.hasInk() && inside(p, FLY_BTN)) return this.launch();
      if (inside(p, CLEAR_BTN)) { this.strokes = []; return; }
    } else if (this.state === 'aim') {
      this.pull = { sx: p.x, sy: p.y, x: p.x, y: p.y };
    } else if (this.state === 'fly') {
      // a finger steers by its height while it's down; a mouse button is a hard dive (the mouse steers by moving)
      this.steerY = p.y; this.steerX = p.x; if (this.touch) this.fingerDown = true;
    } else if (this.state === 'land' && this.stateT > 1.2) {
      if (!this.justRose && inside(p, RETRY_BTN)) return this.flyAgain();
      if (inside(p, DRAW2_BTN) || this.stateT > 2) this.afterResult();
    } else if (this.state === 'postcard') {
      if (inside(p, AGAIN_BTN)) { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) { /* fine */ } this.reset(); }
    } else if (this.state === 'sunrise' && this.stateT > 3) {
      this.reset();
    }
  };
  G.pointerMove = function (p, type) {
    if (this.state === 'fly' && !this.demo) { if (!this.touch || this.fingerDown) { this.steerY = p.y; this.steerX = p.x; } return; }
    if (this.state === 'aim' && this.pull) {
      this.pull.x = p.x; this.pull.y = p.y;
      var k = this.power();
      if (Math.abs(k - (this.lastCreak || 0)) > 0.08) { this.lastCreak = k; AU.creak(k); }
      return;
    }
    if (this.state === 'draw' && this.cur) {
      var q = { x: Math.max(PAD.x, Math.min(PAD.x + PAD.w, p.x)), y: Math.max(PAD.y, Math.min(PAD.y + PAD.h, p.y)) };
      var l = this.cur[this.cur.length - 1];
      if (Math.hypot(q.x - l.x, q.y - l.y) > 4) { this.cur.push(q); if (this.cur.length % 6 === 0) AU.pen(); }
      this.lastInput = this.t;
    }
  };
  G.pointerUp = function () {
    this.cur = null; this.holding = false; this.fingerDown = false; if (this.touch) this.steerY = null;
    if (this.state === 'aim' && this.pull) { var k = this.power(); this.pull = null; this.startFlight(k < 0.12 ? 0.7 : k); }
  };
  // how hard the slingshot is pulled: drag back (left) and/or down, up to 340 px
  G.power = function () { if (!this.pull) return 0; var dx = this.pull.sx - this.pull.x, dy = this.pull.y - this.pull.sy; return Math.min(1, Math.hypot(Math.max(0, dx), Math.max(0, dy)) / 340); };
  // the steer value for this tick: -1 nose down (dive) .. +1 nose up (climb), from the pointer's height on screen
  G.steerU = function () {
    if (this.holding) return -1;
    if (this.keyU) return this.keyU;
    if (this.steerY == null) return 0;
    var u = ((this.gsy == null ? H / 2 : this.gsy) - this.steerY) / 280;   // above your drawing climbs, below it dives
    if (Math.abs(u) < 0.06) return 0;
    return Math.max(-1, Math.min(1, u));
  };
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
    this.fill = kindOf(body) === 'bouncer' ? BOUNCER_FILLS[this.sky.count % BOUNCER_FILLS.length] : GLIDER_FILLS[this.sky.count % GLIDER_FILLS.length];
    this.readCaption = caption(body); this.kind = kindOf(body);
    this.profile = profileOf(body);
    this.lastStrokes = this.strokes.map(function (s) { return s.slice(); });
    this.setState('read');
  };
  G.startDemo = function () {
    var fl = this.sky.flights, pick = fl[Math.floor(this.t * 7) % fl.length];
    var strokes = pick.o.map(function (l) { return l.map(function (p) { return { x: p[0] * 300, y: -p[1] * 300 }; }); });
    var body = A.makeBody(strokes, { minSize: 10 });
    if (!body || body.error) return;
    this.demo = true; this.demoCloud = pick.c;
    this.body = body; this.seed = 4242 + fl.indexOf(pick); this.fill = FILLS[fl.indexOf(pick) % FILLS.length];
    this.startFlight(1);
  };
  G.startFlight = function (power) {
    this.launchPower = power == null ? 1 : power;
    var flown = true; try { flown = !!root.localStorage.getItem('dtf.flown'); } catch (e) { flown = true; }
    this.sim = A.createFlight(this.body, { seed: this.seed, launch: this.launchPower, save: !flown && !this.demo });
    this.fx = { shake: 0, pause: 0, boost: 0, slow: 0, sun: 0, parts: [], eventsSeen: 0, passedGhost: false };
    this.cam = { x: 0, y: A.P.cliffHeight, z: 1.15 };
    this.ghost = null; this.steerY = null; this.keyU = 0; this.fingerDown = false;
    var kind = kindOf(this.body); this.kind = kind;
    var pro = !this.proNext && this.sky.pros && this.sky.pros[kind], best = pro || (this.sky.runs && this.sky.runs[kind]);
    if (!best) best = crewBest(kind);   // first of its kind today: race the pace run
    if (best && !this.demo) {
      var gs = best.o.map(function (l) { return l.map(function (p) { return { x: p[0] * 300, y: -p[1] * 300 }; }); });
      var gb = A.makeBody(gs, { minSize: 10 });
      if (gb && !gb.error) this.ghost = { body: gb, path: best.p, cloud: best.c, d: best.d, fin: !!best.fin, time: best.time, kind: kind, crew: !!best.crew, pro: best.name || null, i: 0, st: { x: 0, y: A.P.cliffHeight, a: 0 } };
    }
    this.cloudShown = 1; this.trail = []; this.inWarm = false; this.pops = [];
    if (!this.demo) { AU.launch(); AU.windStart(); }
    this.fx.shake = 8; this.fx.pause = 0.08; this.fx.squash = 0.12;
    this.setState('fly');
  };
  G.finish = function () {
    var f = this.sim.result();
    this.flight = f;
    AU.windStop();
    if (this.demo) { this.reset(); return; }
    var kd = this.kind, same = this.sky.flights.filter(function (o) { return (o.k || 'glider') === kd; });
    var better = same.filter(function (o) { return o.d < f.distance; }).length;
    this.rank = same.length ? Math.round(better / same.length * 100) : 100;
    this.rankOf = same.length + 1; this.rankN = same.length + 1 - better;
    var run = []; f.path.forEach(function (q, i) { if (i % 3 === 0 || i === f.path.length - 1) run.push([Math.round(q.t * 100) / 100, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.a * 100) / 100]); });
    this.beat = this.ghost ? (f.finished && this.ghost.fin ? (f.time < this.ghost.time ? 'faster' : 'slower') : f.distance > this.ghost.d ? 'farther' : 'shorter') : 'first';
    this.justRose = SKY.add(this.sky, { outline: this.body.outline, cloud: f.cloud, distance: f.distance, fill: this.fill, kind: kd, run: run, finished: f.finished, time: f.time, pro: this.proNext || null });
    if (this.proNext) { this.proSaved = this.proNext; this.proNext = null; } else this.proSaved = null;
    try { root.localStorage.setItem('dtf.flown', '1'); } catch (e) { /* fine */ }
    // say why the flight ended, in one line, with what to try next
    this.tip = f.end === 'finish' ? 'You made Cloud 9! Now race it faster: dive early to build speed.'
      : f.end === 'stall' ? 'Nose too high: you lost speed and dropped. Keep it level, climb only when fast.'
      : f.end === 'dive' ? 'You dove into the clouds. Level out sooner to keep your height.'
      : f.end === 'time' ? "Time's up! Dive more to go faster, then climb when you're quick."
      : tipFor(this.body, f);
    // a postcard link for the fan's phone (QR on the result card); nothing leaves the booth unless they scan it
    this.cardUrl = PC ? PC.link({ outline: this.body.outline, cloud: f.cloud, kind: kd, distance: f.distance, fill: Math.max(0, FILLS.indexOf(this.fill)) }) : null;
    this.qr = null;
    if (this.cardUrl && root.qrcode) { try { var qr = root.qrcode(0, 'M'); qr.addData(this.cardUrl); qr.make(); this.qr = qr; } catch (e) { this.qr = null; } }
    this.ambient = this.makeAmbient();
    AU.poof(); AU.boing(); var n = f.cloud; setTimeout(function () { AU.thud(); AU.result(n); }, 1150);
    this.landAt = { x: this.sim.st.x, y: f.end === 'time' || f.end === 'finish' ? Math.max(0, this.sim.st.y) : 0 };
    for (var i = 0; i < 22; i++) { var an = Math.PI * (i / 21); this.fx.parts.push({ x: this.landAt.x, y: this.landAt.y + 0.5, vx: Math.cos(an) * (5 + (i % 3) * 4), vy: Math.sin(an) * (7 + (i % 4) * 3), life: 1.3, r: 2.4 + (i % 3) * 1.2 }); }
    this.fx.shake = 10; this.fx.pause = 0.12;
    this.setState('land');
  };
  G.afterResult = function () {
    if (this.justRose) { this.justRose = false; this.startSunrise(); return; }
    this.mineAt = true; this.mineUntil = this.t + 8; this.ambient = this.makeAmbient();
    this.reset();
  };
  G.closeGuide = function () { this.guide = false; try { root.localStorage.setItem(GUIDE_KEY, '1'); } catch (e) { /* fine */ } };
  // the words for this device: what you do with a mouse, what you do with a finger
  G.say = function (k) {
    var t = this.touch;
    return {
      hold: t ? 'Touch and hold' : 'Hold the mouse button',
      holdShort: t ? 'Touch and hold' : 'Hold the mouse',
      pull: t ? 'Drag back with your finger, then let go!' : 'Click, drag back, then let go!',
      tap: t ? 'Tap' : 'Click'
    }[k];
  };
  // staff key Shift+C: start today's sky over (every drawing on this device goes)
  // staff key Shift+P: the next flight is a pro's run (a Cloud9 player at the booth); fans race it all day
  G.askPro = function () {
    var name = null; try { name = root.prompt ? root.prompt("Whose run is the next flight? (a Cloud9 player's name)") : null; } catch (e) { name = null; }
    name = (name || '').trim().slice(0, 18);
    this.proNext = name || null;
    this.msg = name ? 'Next flight is ' + name + "'s pro run" : 'No pro run set'; this.msgT = 2.4;
  };
  G.clearSky = function () {
    this.sky.pros = {}; this.sky.runs = {};
    this.sky.flights = []; this.sky.count = 0; this.sky.climb = 0; this.sky.best = 0; this.sky.sunrise = false;
    SKY.save(this.sky); this.ambient = this.makeAmbient();
    this.msg = "Cleared today's sky"; this.msgT = 2.4;
  };
  // one more go with the same drawing: straight back to the slingshot
  // the one line that lands with the drawing: where it got to, and how it stands against the rival
  G.landLine = function () {
    var f = this.flight, g = this.ghost, head = f.end === 'finish' ? 'CLOUD 9 in ' + f.time.toFixed(1) + ' s!' : (f.end === 'time' ? 'Time! ' : '') + 'Cloud ' + f.cloud + '!';
    if (this.beat === 'faster' || this.beat === 'farther') return head + ' NEW BEST OF THE DAY!';
    if (this.beat === 'first') return head + ' First of the day!';
    if (this.beat === 'slower') return head + ' ' + (f.time - g.time).toFixed(1) + ' s behind';
    return head + ' ' + Math.round(g.d - f.distance) + ' m behind';
  };
  G.flyAgain = function () {
    var keep = this.lastStrokes;
    this.afterResult();
    if (keep && this.state === 'draw') { this.strokes = keep.map(function (s) { return s.slice(); }); this.launch(); }
  };
  G.hideLast = function () {
    var gone = SKY.removeLast(this.sky);
    this.ambient = this.makeAmbient();
    this.msg = gone ? 'Removed the last drawing' : 'Nothing to remove yet';
    this.msgT = 2.4;
    return gone;
  };
  // the whole booth broke through: every glider of the day flies across a rising sun together
  G.startSunrise = function () {
    AU.windStop(); AU.chord();
    var fl = this.sky.flights.slice(-40), rng = root.DTF.rng.createRng('sunrise');
    var mine = this.justRose;   // the flight that filled the bar leads the flock, tagged YOU
    this.flock = fl.map(function (f, i) { var me = mine && i === fl.length - 1; return { o: f.o, c: f.c, fill: f.fill || FILLS[i % FILLS.length], x: me ? -120 : -200 - rng.range(0, 1400), y: me ? 520 : rng.range(160, 760), v: me ? 300 : rng.range(260, 380), s: me ? 140 : rng.range(70, 120), ph: rng.range(0, 6), mine: me }; });
    this.setState('sunrise');
  };
  G.reset = function () { AU.windStop(); this.strokes = []; this.body = null; this.sim = null; this.flight = null; this.fx = null; this.banner = null; this.demo = false; this.lastInput = this.t; this.setState('draw'); };
  // the camera eases toward a point ahead of the glider and pulls back as it speeds up
  G.updateCamera = function (dt) {
    var st = this.sim.st, sp = Math.hypot(st.vx, st.vy);
    var nr = A.nextBubble(st.x, this.seed, this.body.glideSlope), aimY = st.y;
    if (nr && nr.x - st.x < 70 && nr.x > st.x) aimY = (st.y * 2 + nr.y) / 3;    // keep the next ring in view
    var tx = st.x + st.vx * 0.5, ty = Math.max(this.kind === 'bouncer' && st.y < 20 ? 15 : 24, Math.min(aimY, 72));   // bouncers: sink with them to show the BOING
    if (this.state === 'land' && this.landAt) { tx = this.landAt.x + 6; ty = 22; }
    var tz = this.state === 'land' ? 1.2 : 1.1 - Math.max(0, Math.min(1, (sp - 10) / 18)) * 0.38;
    var k = 1 - Math.exp(-dt * 4);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k; this.cam.z += (tz - this.cam.z) * (1 - Math.exp(-dt * 2));
  };

  // the booth crew's own drawings: a goal to chase for the first glider and the first bouncer of the day
  var CREW = {};
  function crewBest(kind) {
    if (CREW[kind]) return CREW[kind];
    var pts = [];
    for (var i = 0; i <= 30; i++) {
      var a = i / 30 * Math.PI * 2;
      if (kind === 'glider') pts.push([Math.cos(a) * 0.5, Math.sin(a) * 0.07 * (Math.cos(a) > 0 ? 0.8 : 1.2)]);   // a slim paper wing
      else { var r = 0.32 * (1 + 0.08 * Math.sin(a * 3)); pts.push([Math.cos(a) * r * 1.15, Math.sin(a) * r]); }     // a lumpy potato
    }
    var body = A.makeBody([pts.map(function (p) { return { x: p[0] * 300, y: -p[1] * 300 }; })], { minSize: 10 });
    var f = A.fly(body, { seed: 1, launch: 0.6, hold: function (t, st) { return botU(st, kind); } });
    var run = f.path.filter(function (q, i) { return i % 3 === 0; }).map(function (q) { return [q.t, q.x, q.y, q.a]; });
    return (CREW[kind] = { o: [pts], c: f.cloud, d: Math.round(f.distance), fin: !!f.finished, time: f.time, p: run, k: kind, crew: true });
  }
  // the pace run's steering: a gentle, steady line that a player who chases rings can beat
  function botU(st, kind) {
    var v = Math.hypot(st.vx, st.vy);
    if (kind === 'bouncer') return st.vy < 0 ? -0.4 : 0;
    return 0.25;   // a steady, beatable pace (about Cloud 7): it never chases rings
  }
  // the read card's chips: each trait the physics found, said with what it does
  function traitChips(body) {
    var t = body.traits || {}, out = [];
    if (t.big) out.push('BIG: heavy, keeps its speed');
    if (t.small) out.push('SMALL: light, floats');
    if (t.spiky) out.push('SPIKY: turns sharp');
    if (t.tail) out.push('TAIL: steady, stalls less');
    if (!out.length) out.push(body.slim > 0.6 ? 'SMOOTH: low drag' : 'CHUNKY: sturdy');
    return out.slice(0, 3);
  }
  // every drawing is one of two kinds, each with its own move and its own best of the day
  function kindOf(body) { return body.bounce >= 0.45 ? 'bouncer' : 'glider'; }
  // what the read says: tied to the player's own drawing
  function caption(body) {
    if (kindOf(body) === 'bouncer') return body.bounce > 0.8 ? 'A BOUNCER! Round and springy.' : 'A BOUNCER! Chunky and springy.';
    return body.slim > 0.72 ? 'A GLIDER! Long and slim.' : 'A GLIDER! A proper wing.';
  }
  function tipFor(body, f) {
    if (kindOf(body) === 'bouncer') return f.bounces ? 'Tip: point below your drawing to dive into a cloud. Faster in, bigger BOING!' : 'Tip: point below your drawing to dive into the clouds and bounce.';
    if (body.ink > 4.5) return 'Tip: fewer spikes and squiggles = less drag.';
    if (!f.rings) return 'Tip: point below your drawing to dive through the gold rings for a boost.';
    return f.cloud < 9 ? 'Great wing! Can you reach Cloud ' + (f.cloud + 1) + '?' : 'Cloud 9! Now try a bouncer.';
  }

  // ---------- update ----------
  G.update = function (dt) {
    this.t += dt; this.stateT += dt; if (this.msgT > 0) this.msgT -= dt;
    this.ambient.forEach(function (g) { g.x -= g.v * dt; if (g.x < -140) g.x += W + 280; });
    if (this.state === 'read' && this.stateT > 2.0) { this.setState('aim'); this.pull = null; }
    if (this.state === 'aim' && !this.pull && this.stateT > 6) this.startFlight(0.85);   // nobody pulled: throw it for them
    var fx = this.fx;
    if (fx) {
      if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 40);
      if (fx.squash > 0) fx.squash -= dt;
      if (fx.flash > 0) fx.flash -= dt;
      if (fx.boost > 0) fx.boost -= dt;
      fx.parts.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 9 * dt; p.vx *= 0.97; p.life -= dt * 1.1; });
      fx.parts = fx.parts.filter(function (p) { return p.life > 0; });
    }
    if (this.state === 'fly' || this.state === 'land') this.updateCamera(dt);
    if (this.state === 'fly') {
      if (fx.pause > 0) { fx.pause -= dt; dt = 0; }                   // hit-pause: the world holds its breath
      if (fx.slow > 0) { fx.slow -= dt; dt *= 0.3; }                  // Cloud 9 slow motion
      this.simAcc = (this.simAcc || 0) + dt * PLAY_SPEED;
      var hold = this.demo ? this.demoHold() : this.steerU();
      while (this.simAcc >= A.P.dt && !this.sim.done) { this.simAcc -= A.P.dt; this.sim.step(hold); }
      if (this.ghost) this.ghostAt(this.sim.st.t);
      var st = this.sim.st;
      AU.windSet(Math.hypot(st.vx, st.vy), hold === true || hold <= -0.5);
      var evs = this.sim.events;
      while (fx.eventsSeen < evs.length) {
        var ev = evs[fx.eventsSeen++];
        if (ev.type === 'save') { fx.shake = 8; if (!this.demo) AU.boing(); this.pops.push({ text: 'Saved! A free bounce on your first flight', t: 0, small: true }); continue; }
        if (ev.type === 'bounce') {
          fx.shake = 10; fx.pause = 0.05; fx.squash = 0.18; if (!this.demo) AU.boing();
          this.pops.push({ text: ev.combo >= 2 ? 'PERFECT BOING x' + ev.combo + '!' : ev.combo === 1 ? 'PERFECT BOING!' : 'BOING!', t: 0, small: ev.combo < 2 });
          if (ev.combo >= 1) { fx.shake = 14; fx.boost = 1.0; }
          for (var qb = 0; qb < 16; qb++) { var ab = Math.PI * (qb / 15); fx.parts.push({ x: ev.x, y: 0.5, vx: Math.cos(ab) * 7, vy: Math.sin(ab) * 6, life: 0.8, r: 1.8 }); }
          continue;
        }
        fx.shake = 12; fx.pause = 0.07; fx.boost = 1.2; if (!this.demo) AU.ring();
        this.pops.push({ text: 'WHOOSH!', t: 0, small: true });
        for (var q = 0; q < 14; q++) { var an2 = q / 14 * Math.PI * 2; fx.parts.push({ x: ev.x, y: ev.y, vx: Math.cos(an2) * 9, vy: Math.sin(an2) * 9, life: 0.7, r: 0.5, gold: true }); }
      }
      if (this.ghost && !fx.passedGhost && st.x > this.ghost.st.x + 3 && this.ghost.st.x > 30) { fx.passedGhost = true; if (!this.demo) { AU.ding(); AU.ring(); } fx.shake = 14; fx.flash = 0.35; this.pops.push({ text: 'YOU PASSED ' + (this.ghost.pro ? this.ghost.pro.toUpperCase() : this.ghost.crew ? 'THE PACE ' + this.kind.toUpperCase() : "TODAY'S BEST") + '!', t: 0, small: false }); for (var qq = 0; qq < 40; qq++) { var aq = qq / 40 * Math.PI * 2; fx.parts.push({ x: st.x, y: st.y, vx: Math.cos(aq) * (8 + qq % 5 * 3), vy: Math.sin(aq) * (8 + qq % 4 * 3) + 4, life: 1.2, r: 0.6, gold: true }); } }
      if (!this.demo && this.body.traits) {
        var tr = this.body.traits, hu = this.steerU(), sp0 = Math.hypot(st.vx, st.vy), said = fx.said || (fx.said = {});
        if (tr.spiky && !said.spiky && Math.abs(hu) > 0.6 && this.stateT > 1) { said.spiky = 1; this.pops.push({ text: 'SPIKY: sharp turn!', t: 0, small: true }); }
        else if (tr.big && !said.big && sp0 > 19) { said.big = 1; this.pops.push({ text: 'BIG: heavy and fast!', t: 0, small: true }); }
        else if (tr.tail && !said.tail && hu > 0.6 && st.stallT < 0.05 && this.stateT > 1.5) { said.tail = 1; this.pops.push({ text: 'TAIL: steady, no stall!', t: 0, small: true }); }
        else if (tr.small && !said.small && hu > 0.4 && this.stateT > 1.5) { said.small = 1; this.pops.push({ text: 'SMALL: light and floaty!', t: 0, small: true }); }
      }
      if (this.stateT % 0.05 < dt) this.trail.push({ x: st.x, y: st.y });
      if (this.trail.length > 220) this.trail.shift();
      var c = A.cloudFor(st.x);
      if (c > this.cloudShown) {
        this.cloudShown = c; if (!this.demo) AU.cloud(c); this.banner = { n: c, t: 0 };
        if (c === 9) { fx.slow = 1.2; fx.sun = 0.01; if (!this.demo) AU.chord(); }
      }
      if (this.sim.done) this.finish();
    }
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 0.7) this.banner = null; }
    if (fx && fx.sun > 0) fx.sun += dt;
    // one callout at a time, and none while a CLOUD banner is up: words never pile on words
    while (this.pops.length > 2) {   // drop the oldest small callout first, so a big one (YOU PASSED, PERFECT BOING x2) always shows
      var di = -1; for (var pk = 0; pk < this.pops.length; pk++) if (this.pops[pk].small) { di = pk; break; }
      this.pops.splice(di >= 0 ? di : 0, 1);
    }
    if (this.pops.length && !this.banner) this.pops[0].t += dt;
    if (this.pops.length && this.pops[0].t >= 1.0) this.pops.shift();
    if (this.state === 'land' && this.stateT > 14) this.afterResult();
    if (this.state === 'sunrise') { var sdt = dt; this.flock.forEach(function (g) { g.x += g.v * sdt; if (g.x > W + 200) g.x = -200; }); if (this.stateT > 12) this.reset(); }
    if (this.state === 'draw') {
      if (this.hasInk() && this.t - this.lastInput > 45) this.strokes = [];
      if (this.guide && this.t - this.lastInput > 25) this.guide = false;   // nobody read it: back to the attract replay (shows again via ?)
      if (!this.guide && !this.hasInk() && this.t - this.lastInput > IDLE_DEMO && this.sky.flights.length) this.startDemo();
    }
  };
  // where the best run was at flight time t (its recorded path, played back exactly)
  G.ghostAt = function (t) {
    var g = this.ghost, p = g.path; if (!p || !p.length) return g.st;
    while (g.i < p.length - 2 && p[g.i + 1][0] <= t) g.i++;
    var a = p[g.i], b = p[Math.min(p.length - 1, g.i + 1)], k = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 1;
    g.st = { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, a: a[3] + (b[3] - a[3]) * k, done: t > p[p.length - 1][0] };
    return g.st;
  };
  G.demoHold = function () { var st = this.sim.st; if (this.kind === 'bouncer') return st.vy < 0; var b = A.nextBubble(st.x, this.seed, this.body.glideSlope); return !!(b && b.y > st.y + 1 && b.x - st.x < 30 && b.x - st.x > -3); };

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
  // the drawing's top and bottom edge along its length, used to bend the wind-tunnel lines around it
  function profileOf(body) {
    var bins = 48, lo = [], hi = [], minx = 1e9, maxx = -1e9;
    var pts = [];
    body.outline.forEach(function (l) { for (var i = 0; i < l.length; i++) { pts.push(l[i]); if (i) { var a = l[i - 1], b = l[i]; for (var k = 1; k < 4; k++) pts.push({ x: a.x + (b.x - a.x) * k / 4, y: a.y + (b.y - a.y) * k / 4 }); } } });
    pts.forEach(function (p) { if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x; });
    for (var i = 0; i < bins; i++) { lo.push(null); hi.push(null); }
    pts.forEach(function (p) { var i = Math.max(0, Math.min(bins - 1, Math.floor((p.x - minx) / (maxx - minx + 1e-9) * bins))); if (lo[i] === null || p.y < lo[i]) lo[i] = p.y; if (hi[i] === null || p.y > hi[i]) hi[i] = p.y; });
    return { minx: minx, maxx: maxx, lo: lo, hi: hi, bins: bins };
  }
  // streamlines flowing past the drawing: they bunch and bend where it blocks the air
  function windTunnel(x, pr, cx, cy, size, t) {
    var lines = 15, span = 0.95;
    x.save(); x.lineCap = 'round';
    for (var j = 0; j < lines; j++) {
      var y0 = -span + 2 * span * j / (lines - 1), bent = 0;
      x.beginPath();
      var maxBent = 0;
      for (var s = 0; s <= 80; s++) {
        var wx = -2.2 + 4.6 * s / 80, wy = y0;
        var i = Math.floor((wx - pr.minx) / (pr.maxx - pr.minx + 1e-9) * pr.bins);
        // look a little ahead so lines start to bend before they hit
        for (var d = -2; d <= 6; d++) {
          var k = i + d; if (k < 0 || k >= pr.bins || pr.lo[k] === null) continue;
          var lo = pr.lo[k] - 0.06, hi = pr.hi[k] + 0.06, mid = (lo + hi) / 2, w = 1 - Math.abs(d) / 7;
          if (y0 >= lo && y0 <= hi) { var target = y0 >= mid ? hi - y0 : lo - y0; if (Math.abs(target * w) > Math.abs(bent)) bent = target * w; }
        }
        wy = y0 + bent * (1 - Math.max(0, (wx - pr.maxx) / 1.2));
        var px = cx + wx * size, py = cy - wy * size;
        if (s) x.lineTo(px, py); else x.moveTo(px, py);
        if (Math.abs(bent) > maxBent) maxBent = Math.abs(bent);
      }
      x.strokeStyle = maxBent > 0.04 ? 'rgba(255,214,102,0.9)' : 'rgba(255,255,255,0.5)'; x.lineWidth = 3; x.setLineDash([24, 18]); x.lineDashOffset = -t * 160; x.stroke();
    }
    x.setLineDash([]); x.restore();
  }
  function clampAng(a) { return Math.max(-0.8, Math.min(0.8, a)); }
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
      x.save(); x.translate(ex, ey); x.rotate(ang);   // eyes stay upright whatever the glider does
      [[-r * 1.25, 0], [r * 1.25, 0]].forEach(function (e) {
        x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(e[0], 0, r, r * blink, 0, 0, 6.29); x.fill();
        x.strokeStyle = INK; x.lineWidth = Math.max(2, r * 0.3); x.stroke();
        if (blink > 0.5) { x.fillStyle = INK; x.beginPath(); x.arc(e[0] + r * 0.35, (o.look || 0) * r * 0.3, r * 0.5, 0, 6.29); x.fill(); }
      });
      x.restore();
    }
    x.restore();
  }

  G.makeAmbient = function () {
    var fl = this.sky.flights.slice(-10), out = [], rng = root.DTF.rng.createRng('ambient' + this.sky.count);
    var self = this;
    fl.forEach(function (f, i) {
      var mine = self.mineAt && i === fl.length - 1;    // the glider just flown sits in view, bigger, tagged YOU
      // evenly spaced so tags never pile up; they all drift at one speed
      out.push({ o: f.o, c: f.c, x: mine ? 900 : (i + 0.5) * (W + 280) / fl.length - 140, y: mine ? 168 : (i % 2 ? 62 : 112), v: mine ? 0 : 22, s: mine ? 96 : rng.range(60, 78), a: rng.range(-0.15, 0.15), fill: f.fill || FILLS[i % FILLS.length], mine: mine });
    });
    return out;
  };
  G.drawAmbient = function (x, alpha, labels) {
    var self = this;
    x.save(); x.globalAlpha = alpha;
    this.ambient.forEach(function (g) {
      var gy = g.y + Math.sin(self.t * 0.8 + g.x * 0.01) * 10;
      glider(x, g.o, g.x, gy, g.a, g.s, { fill: g.fill, width: 3, face: labels });
      if (labels && !(g.x > 1150 && gy > 40)) { x.fillStyle = 'rgba(255,255,255,0.92)'; roundRect(x, { x: g.x - 50, y: gy + g.s * 0.42, w: 100, h: 30 }, 15); x.fill(); text(x, 'Cloud ' + g.c, g.x, gy + g.s * 0.42 + 16, 22, BLUE, 'center'); }
      if (labels && g.mine && self.t < self.mineUntil) pill(x, 'YOU', g.x - g.s * 0.9, gy, 26, INK, GOLD);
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
    if (this.state === 'postcard') this.postcardScreen(x); else if (this.state === 'draw') this.drawScreen(x); else if (this.state === 'sunrise') this.sunriseScreen(x); else this.flightScreen(x);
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
    var pros = this.sky.pros || {}, pn = (pros.glider || pros.bouncer || {}).name;
    if (pn) pill(x, 'Race ' + pn + "'s run today!", 1240, 120, 30, INK, GOLD);
    if (this.proNext) pill(x, 'Next flight: ' + this.proNext + "'s pro run", 1240, 120, 30, '#ffffff', '#7b35d6');
    if (this.sky.count) pill(x, 'Today\'s sky: ' + this.sky.count + (this.sky.count === 1 ? ' drawing' : ' drawings'), 1400, 176, 24, INK, 'rgba(255,250,240,1)');
    // title
    x.save(); x.shadowColor = 'rgba(8,30,70,0.35)'; x.shadowOffsetY = 8; x.shadowBlur = 0;
    pill(x, 'A CLOUD9 FAN BOOTH GAME', 290, 196, 26, '#ffffff', 'rgba(8,30,70,0.45)');
    text(x, 'DRAWN', 104, 290, 168, '#ffffff', 'left');
    text(x, 'TO FLY', 104, 450, 168, GOLD, 'left');
    x.restore();
    text(x, 'Draw anything.', 112, 590, 62, '#ffffff', 'left');
    text(x, 'Slim ones glide, round ones bounce. Race to Cloud 9!', 112, 662, 35, 'rgba(255,255,255,0.92)', 'left', '600', 820);
    this.drawClimb(x, { x: 104, y: 750, w: 820, h: 190 });
    // pad
    card(x, PAD, PAPER);
    x.fillStyle = 'rgba(19,40,74,0.07)';
    for (var gx = PAD.x + 40; gx < PAD.x + PAD.w; gx += 40) for (var gy = PAD.y + 40; gy < PAD.y + PAD.h; gy += 40) { x.beginPath(); x.arc(gx, gy, 2.5, 0, Math.PI * 2); x.fill(); }
    if (!this.hasInk()) {
      var bob = Math.sin(this.t * 3) * 8;
      text(x, 'Draw here', PAD.x + PAD.w / 2, PAD.y + 250 + bob, 76, 'rgba(19,40,74,0.32)', 'center');
      text(x, this.touch ? 'drag your finger on the paper' : 'hold the mouse button and drag', PAD.x + PAD.w / 2, PAD.y + 322 + bob, 34, 'rgba(19,40,74,0.45)', 'center', '600');
      text(x, 'a potato? a cat? your name?', PAD.x + PAD.w / 2, PAD.y + 392, 32, 'rgba(19,40,74,0.3)', 'center', '600');
      // three pictures, no words: draw -> it gets a face -> it flies to Cloud 9
      var cy = PAD.y + 480, step = (this.t % 3) | 0;
      [[PAD.x + 200, 0], [PAD.x + 390, 1], [PAD.x + 580, 2]].forEach(function (pc, i) {
        x.save(); x.globalAlpha = i === step ? 0.9 : 0.35; x.translate(pc[0], cy);
        if (pc[1] === 0) { x.rotate(-0.6); x.fillStyle = GOLD; x.fillRect(-12, -50, 24, 80); x.fillStyle = INK; x.beginPath(); x.moveTo(-12, 30); x.lineTo(12, 30); x.lineTo(0, 54); x.closePath(); x.fill(); }
        if (pc[1] === 1) { x.fillStyle = '#ffd166'; x.strokeStyle = INK; x.lineWidth = 6; x.beginPath(); x.ellipse(0, 0, 70, 38, 0, 0, 6.29); x.fill(); x.stroke(); [-18, 18].forEach(function (e) { x.fillStyle = '#fff'; x.beginPath(); x.arc(30 + e * 0.6, -6, 11, 0, 6.29); x.fill(); x.stroke(); x.fillStyle = INK; x.beginPath(); x.arc(33 + e * 0.6, -6, 5, 0, 6.29); x.fill(); }); }
        if (pc[1] === 2) { puffs(x, 0, 6, 40, '#cfe9ff'); x.fillStyle = GOLD; x.beginPath(); x.arc(0, -14, 30, 0, 6.29); x.fill(); text(x, '9', 0, -10, 40, INK, 'center'); }
        x.restore();
        if (i < 2) text(x, '→', pc[0] + 95, cy, 48, 'rgba(19,40,74,0.35)', 'center');
      });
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
    card(x, HELP_BTN, 'rgba(255,255,255,0.92)'); text(x, '?', HELP_BTN.x + HELP_BTN.w / 2, HELP_BTN.y + HELP_BTN.h / 2 + 3, 58, INK, 'center', '700');
    if (this.showStats) this.drawStats(x);
    if (this.guide) this.guideCard(x);
    if (this.msgT > 0) {
      var mb = { x: PAD.x + 90, y: PAD.y + PAD.h / 2 - 70, w: PAD.w - 180, h: 140 };
      card(x, mb, '#ff6b5e'); text(x, this.msg, mb.x + mb.w / 2, mb.y + mb.h / 2 + 3, 46, '#ffffff', 'center', '700', mb.w - 40);
    }
  };
  // the race at a glance: you, the best run today, and the Cloud 9 finish flag; plus the clock
  G.raceBar = function (x, st) {
    var L = A.LAYERS, end = L[L.length - 1], bar = { x: 560, y: 64, w: 900, h: 22 };
    var reading = this.state === 'read' || this.state === 'aim';
    text(x, 'RACE TO CLOUD 9', bar.x + bar.w / 2, bar.y - 30, 30, '#ffffff', 'center', '700');
    x.fillStyle = 'rgba(8,30,70,0.45)'; roundRect(x, bar, 11); x.fill();
    var me = Math.max(0, Math.min(1, (st.x || 0) / end));
    x.fillStyle = GOLD; roundRect(x, { x: bar.x, y: bar.y, w: Math.max(22, bar.w * me), h: bar.h }, 11); x.fill();
    L.forEach(function (d, i) { var tx = bar.x + bar.w * d / end; x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillRect(tx - 1, bar.y + 26, 2, 10); text(x, String(i + 1), tx, bar.y + 54, 20, '#ffffff', 'center', '700'); });
    // flag
    var fx0 = bar.x + bar.w + 18; x.fillStyle = '#ffffff'; x.fillRect(fx0, bar.y - 26, 4, 56); x.fillStyle = GOLD; x.beginPath(); x.moveTo(fx0 + 4, bar.y - 26); x.lineTo(fx0 + 44, bar.y - 14); x.lineTo(fx0 + 4, bar.y - 2); x.fill();
    if (this.ghost) { var gk = Math.max(0, Math.min(1, (reading ? 0 : this.ghost.st.x) / end)); glider(x, this.ghost.body.outline, bar.x + bar.w * gk, bar.y + bar.h / 2, 0, 56, { fill: '#eef3fb', ink: '#7d8aa3', width: 3 }); }
    if (this.body) glider(x, this.body.outline, bar.x + bar.w * me, bar.y + bar.h / 2, 0, 64, { fill: this.fill || '#ffffff', width: 4 });
    if (this.ghost && !reading && this.state === 'fly') { var gap = Math.round((st.x || 0) - this.ghost.st.x); text(x, (gap >= 0 ? 'ahead ' : 'behind ') + Math.abs(gap) + ' m', bar.x + bar.w + 110, bar.y + 62, 26, gap >= 0 ? '#7dffb0' : '#ffb38a', 'center', '700'); }
    var left = Math.max(0, A.P.maxTime - (st.t || 0));
    pill(x, left.toFixed(left < 10 ? 1 : 0) + ' s', bar.x + bar.w + 110, bar.y + 10, 30, left < 5 ? '#ffffff' : INK, left < 5 ? '#e0523f' : 'rgba(255,250,240,0.95)');
    card(x, { x: 40, y: 30, w: 440, h: 116 }, PAPER); text(x, 'CLOUD ' + A.cloudFor(st.x || 0), 66, 82, 60, BLUE, 'left', '700', 290); text(x, Math.round(st.x || 0) + ' m', 458, 84, 32, INK, 'right', '600');
  };
  // the steering read-out on the drawing itself: an arrow off the nose toward the angle you're asking for
  G.steerMark = function (x, gx, gy, st, size) {
    var u = this.steerU(), A0 = A.P, want = u > 0 ? u * A0.climbMax : u * A0.maxDive;
    if (this.steerY != null && this.steerX != null) {
      var mx = this.steerX, my = this.steerY, col = u > 0.05 ? 'rgba(80,220,140,0.9)' : u < -0.05 ? 'rgba(255,160,80,0.9)' : 'rgba(255,255,255,0.8)';
      x.save(); x.setLineDash([10, 12]); x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.moveTo(gx, gy); x.lineTo(mx, my); x.stroke(); x.setLineDash([]);
      x.lineWidth = 5; x.beginPath(); x.arc(mx, my, 22, 0, 6.29); x.stroke(); x.fillStyle = col; x.beginPath(); x.arc(mx, my, 7, 0, 6.29); x.fill();
      text(x, u > 0.05 ? 'CLIMB' : u < -0.05 ? 'DIVE' : 'LEVEL', mx, my + 44, 22, '#ffffff', 'center', '700'); x.restore();
    }
    if (Math.abs(u) <= 0.05 && this.stateT < 5) { x.save(); x.globalAlpha = 0.5 + 0.3 * Math.sin(this.t * 6); x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(gx + size * 0.62, gy); x.lineTo(gx + size * 0.62 + 80, gy); x.moveTo(gx + size * 0.62 + 60, gy - 16); x.lineTo(gx + size * 0.62 + 80, gy); x.lineTo(gx + size * 0.62 + 60, gy + 16); x.stroke(); x.restore(); }
    if (Math.abs(u) > 0.05) {
      var r0 = size * 0.62, r1 = r0 + 70 + Math.abs(u) * 60, ca = Math.cos(want), sa = Math.sin(want);
      x.save(); x.strokeStyle = u > 0 ? 'rgba(80,220,140,0.9)' : 'rgba(255,160,80,0.9)'; x.lineWidth = 8; x.lineCap = 'round';
      x.beginPath(); x.moveTo(gx + ca * r0, gy - sa * r0); x.lineTo(gx + ca * r1, gy - sa * r1); x.stroke();
      var hx = gx + ca * r1, hy = gy - sa * r1, bx = -ca, by = sa;
      x.beginPath(); x.moveTo(hx + (bx * 26 - by * 18), hy + (by * 26 + bx * 18)); x.lineTo(hx, hy); x.lineTo(hx + (bx * 26 + by * 18), hy + (by * 26 - bx * 18)); x.stroke();
      x.restore();
    }
    if (st.stallT > 0.25) pill(x, 'STALL!', gx, gy - size * 0.55 - 40, 34, '#ffffff', '#e0523f');
  };
  // first play: the whole game in three steps, in this device's words; any press closes it
  G.guideCard = function (x) {
    x.fillStyle = 'rgba(8,30,70,0.55)'; x.fillRect(0, 0, W, H);
    var b = { x: 360, y: 120, w: 1200, h: 840 }, t = this.touch;
    card(x, b, PAPER);
    text(x, 'Race to Cloud 9 in 25 seconds', b.x + b.w / 2, b.y + 80, 62, INK, 'center', '700');
    text(x, "Beat today's best glider or bouncer", b.x + b.w / 2, b.y + 140, 36, '#c06a00', 'center', '700');
    var steps = [
      ['Draw', t ? 'Draw any shape, then tap FLY!' : 'Draw any shape, then click FLY!'],
      ['Launch', 'Pull it back and let go.'],
      ['Steer', t ? 'Finger above it climbs, below it dives.' : 'Mouse above it climbs, below it dives. No clicking.']
    ];
    steps.forEach(function (s, i) {
      var y = b.y + 260 + i * 150;
      x.fillStyle = GOLD; x.beginPath(); x.arc(b.x + 120, y, 52, 0, 6.29); x.fill();
      text(x, String(i + 1), b.x + 120, y + 3, 62, INK, 'center', '700');
      text(x, s[0], b.x + 210, y - 34, 48, BLUE, 'left', '700');
      text(x, s[1], b.x + 210, y + 26, 38, INK, 'left', '600');
    });
    text(x, 'Dive to speed up, then climb. Gold rings boost you.', b.x + b.w / 2, b.y + 700, 36, INK, 'center', '700', b.w - 80);
    var go = { x: b.x + b.w / 2 - 260, y: b.y + 745, w: 520, h: 76 };
    card(x, go, GOLD); text(x, (t ? 'Tap' : 'Click') + ' anywhere to start', go.x + go.w / 2, go.y + go.h / 2 + 3, 40, INK, 'center', '700');
  };
  G.drawStats = function (x) {
    var st = SKY.stats(this.sky), b = { x: 1180, y: 230, w: 620, h: 330 };
    card(x, b, 'rgba(8,30,70,0.88)', 26);
    text(x, 'Booth today (staff)', b.x + 36, b.y + 52, 38, GOLD, 'left');
    [['Drawings flown', st.flown], ['Gliders / bouncers', st.gliders + ' / ' + st.bouncers], ['Average cloud', st.avgCloud], ['Best distance', st.best + ' m'], ['Last hour', st.lastHour]].forEach(function (row, i) {
      var y = b.y + 112 + i * 46;
      text(x, row[0], b.x + 36, y, 30, 'rgba(255,255,255,0.85)', 'left', '600');
      text(x, String(row[1]), b.x + b.w - 36, y, 32, '#ffffff', 'right');
    });
  };
  // today's board: the pro run (if staff recorded one) and the top drawings, plus the booth's shared climb to sunrise
  var C9BLUE = '#1aa7ec';
  G.drawClimb = function (x, b) {
    var s = this.sky, k = this.climbK();
    card(x, b, PAPER, 26);
    x.fillStyle = C9BLUE; roundRect(x, { x: b.x, y: b.y, w: b.w, h: 58 }, 26); x.fill(); x.fillRect(b.x, b.y + 30, b.w, 28);
    text(x, "TODAY'S TOP DRAWINGS", b.x + 30, b.y + 31, 32, '#ffffff', 'left', '700');
    var rows = [], pros = s.pros || {};
    Object.keys(pros).forEach(function (kd) { var p = pros[kd]; rows.push({ o: p.o, c: p.c, d: p.d, fill: p.fill, pro: p.name }); });
    s.flights.slice().sort(function (a, c) { return (c.d || 0) - (a.d || 0); }).slice(0, 3 - rows.length).forEach(function (f) { rows.push({ o: f.o, c: f.c, d: f.d, fill: f.fill }); });
    if (!rows.length) text(x, 'No flights yet today. Yours could top the board!', b.x + 30, b.y + 104, 30, 'rgba(19,40,74,0.7)', 'left', '600', b.w - 60);
    rows.forEach(function (r, i) {
      var cx = b.x + 62 + i * 270, cy = b.y + 104;
      glider(x, r.o, cx, cy, 0, 58, { fill: r.fill || FILLS[i % FILLS.length], width: 3 });
      text(x, (r.pro ? 'PRO ' + r.pro : '#' + (i + 1 - Object.keys(pros).length)) + ' · Cloud ' + r.c, cx + 42, cy - 12, 26, r.pro ? C9BLUE : INK, 'left', '700', 175);
      text(x, r.d + ' m', cx + 42, cy + 18, 24, 'rgba(19,40,74,0.65)', 'left', '600');
    });
    // the booth's shared climb, kept as one slim line
    var bar = { x: b.x + 30, y: b.y + 146, w: b.w - 330, h: 18 };
    x.fillStyle = 'rgba(19,40,74,0.1)'; roundRect(x, bar, 9); x.fill();
    x.fillStyle = GOLD; roundRect(x, { x: bar.x, y: bar.y, w: Math.max(18, bar.w * k), h: bar.h }, 9); x.fill();
    text(x, s.sunrise ? 'The booth reached the sunrise!' : 'Booth sunrise: ' + Math.round(k * 100) + '% filled', bar.x + bar.w + 20, bar.y + 10, 24, 'rgba(19,40,74,0.75)', 'left', '700', 280);
  };

  // ---------- flight scene ----------
  function gateY(d) { return Math.max(9, Math.min(64, A.P.cliffHeight - d * 0.3 + 8)); }
  G.view = function () {
    var reading = this.state === 'read' || this.state === 'aim';
    var cam = reading || !this.cam ? { x: 6, y: A.P.cliffHeight - 4, z: 1.15 } : this.cam;
    var px = PX * cam.z, sh = this.fx ? this.fx.shake : 0;
    var jx = sh ? Math.sin(this.t * 91) * sh : 0, jy = sh ? Math.cos(this.t * 77) * sh : 0;
    return {
      reading: reading, px: px, cam: cam,
      sx: function (wx) { return W * 0.33 + (wx - cam.x) * px + jx; },
      sy: function (wy) { return H * 0.52 - (wy - cam.y) * px + jy; }
    };
  };
  G.flightScreen = function (x) {
    var self = this, v = this.view(), sx = v.sx, sy = v.sy, px = v.px, cam = v.cam, reading = v.reading;
    var st = this.sim && !reading ? this.sim.st : { x: 0, y: A.P.cliffHeight + 1.6, a: 0, vx: 0, vy: 0 };
    var c = A.cloudFor(st.x), fx = this.fx || { parts: [], boost: 0, sun: 0 };
    var warm = Math.max(this.climbK() * 0.6, (c - 1) / 8 * 0.75);
    sky(x, warm);
    // Cloud 9 sunrise burst
    if (fx.sun > 0) {
      var k9 = Math.min(1, fx.sun / 0.8);
      x.save(); x.globalAlpha = 0.5 * k9; x.translate(W - 300, H - 160); x.rotate(this.t * 0.2);
      x.fillStyle = '#fff2c4';
      for (var r9 = 0; r9 < 12; r9++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(-90, -1600); x.lineTo(90, -1600); x.closePath(); x.fill(); }
      x.restore();
    }
    // far: the Cloud 9 summit, and big faint cloud mountains
    cloudLayer(x, cam.x * px * 0.05, 760, 'rgba(255,255,255,0.22)', null, 140, 520, 9, true);
    // mid clouds
    cloudLayer(x, cam.x * px * 0.2, 300, 'rgba(255,255,255,0.4)', null, 55, 360, 3, true);
    if (!reading) this.drawAmbient(x, 0.18);
    // numbered signposts standing out of the cloud sea
    if (!reading) A.LAYERS.forEach(function (d, i) {
      if (i === 0) return;
      var gx = sx(d); if (gx < -140 || gx > W + 140) return;
      var passed = st.x >= d, top = sy(gateY(d)) - 40, rr = 62 * cam.z;
      if (top < 200 || (gx < 520 && top < 260)) return;   // never under the race bar or the CLOUD n box
      if (self.banner && self.banner.n === i + 1) return;   // the banner is saying it already
      // a soft column of mist marks the line you cross
      var mg = x.createLinearGradient(gx - 40, 0, gx + 40, 0); mg.addColorStop(0, 'rgba(255,255,255,0)'); mg.addColorStop(0.5, passed ? 'rgba(255,226,150,0.35)' : 'rgba(255,255,255,0.28)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = mg; x.fillRect(gx - 40, top, 80, H);
      puffs(x, gx, top, rr, passed ? '#ffe39a' : '#ffffff', 'rgba(8,30,70,0.18)');
      text(x, String(i + 1), gx + 4, top + 6, 78 * cam.z, passed ? '#b8860b' : BLUE, 'center');
    });
    // gold rings (dive into them; they fling you up)
    var seen = {};
    A.bubblesNear(st.x + 60, this.seed, this.body.glideSlope).concat(A.bubblesNear(st.x + 20, this.seed, this.body.glideSlope), A.bubblesNear(st.x, this.seed, this.body.glideSlope)).forEach(function (b) {
      if (reading || seen[b.x]) return; seen[b.x] = 1;
      var bx = sx(b.x), by = sy(b.y), rh = b.r * px, rw = rh * 0.42;
      if (bx < -rh || bx > W + rh) return;
      var used = self.sim && self.sim.events.some(function (e) { return e.type === 'ring' && e.x === b.x; });
      if (used) return;   // a collected ring bursts and is gone; it never turns grey like a miss
      var pulse = 1 + 0.06 * Math.sin(self.t * 6 + b.x);
      x.save(); x.translate(bx, by); x.scale(pulse, pulse);
      if (!used) { var g = x.createRadialGradient(0, 0, rh * 0.2, 0, 0, rh * 1.3); g.addColorStop(0, 'rgba(255,214,102,0.35)'); g.addColorStop(1, 'rgba(255,214,102,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, rh * 1.3, 0, 6.29); x.fill(); }
      x.strokeStyle = 'rgba(8,30,70,0.25)'; x.lineWidth = 16; x.beginPath(); x.ellipse(5, 7, rw, rh, 0, 0, 6.29); x.stroke();
      x.strokeStyle = used ? 'rgba(255,255,255,0.7)' : GOLD; x.lineWidth = 16; x.beginPath(); x.ellipse(0, 0, rw, rh, 0, 0, 6.29); x.stroke();
      x.strokeStyle = used ? 'rgba(255,255,255,0.5)' : '#fff2c4'; x.lineWidth = 5; x.beginPath(); x.ellipse(-3, 0, rw, rh, 0, Math.PI * 0.6, Math.PI * 1.4); x.stroke();
      x.restore();
    });
    // the launch cloud
    var cliffX = sx(0), top = sy(A.P.cliffHeight);
    var cg = x.createLinearGradient(0, top, 0, H); cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#cfe6fb');
    x.fillStyle = cg; x.beginPath(); x.moveTo(cliffX - 2400, H + 400); x.lineTo(cliffX - 2400, top + 10);
    for (var i = 0; i < 16; i++) { var pxx = cliffX - 2400 + i * 150; x.quadraticCurveTo(pxx + 75, top - 40 - (i % 2) * 20, pxx + 150, top + 10); }
    for (var j = 0; j < 12; j++) { var pyy = top + 10 + j * 130; x.quadraticCurveTo(cliffX + 40 + (j % 2) * 26, pyy + 65, cliffX - 10, pyy + 130); }
    x.lineTo(cliffX - 10, H + 400); x.closePath(); x.fill();
    // trail (gold right after a ring)
    if (this.trail.length > 1) {
      x.strokeStyle = fx.boost > 0 ? 'rgba(255,201,77,0.95)' : 'rgba(255,255,255,0.8)'; x.lineWidth = fx.boost > 0 ? 10 : 6; x.setLineDash([16, 14]); x.lineCap = 'round'; x.beginPath();
      this.trail.forEach(function (p, i) { if (i) x.lineTo(sx(p.x), sy(p.y)); else x.moveTo(sx(p.x), sy(p.y)); });
      x.stroke(); x.setLineDash([]);
    }
    // ghost of today's best
    if (this.ghost && !reading) {
      var gst = this.ghost.st, gx2 = sx(gst.x), gy2 = sy(gst.y);
      x.save(); x.globalAlpha = 0.72; glider(x, this.ghost.body.outline, gx2, gy2, clampAng(gst.a), GLIDER_SCALE * px * 0.85, { fill: '#eef3fb', ink: '#3d4b68', face: true }); x.restore();
      var apart = Math.hypot(gx2 - sx(st.x), gy2 - sy(st.y)) > 260;
      if (!this.fx.passedGhost && apart && !this.banner && gx2 > 0 && gx2 < W) { if (this.stateT < 4) pill(x, (this.ghost.pro ? this.ghost.pro + "'s " + this.kind : this.ghost.crew ? 'Pace ' + this.kind : "Today's best") + ': beat it!', gx2, gy2 - 110, 26, INK, 'rgba(238,243,251,0.95)'); else if (gy2 > 240) text(x, this.ghost.pro || (this.ghost.crew ? 'pace' : 'best'), gx2, gy2 - 80, 24, '#ffffff', 'center', '700'); }
    }
    // the glider (pulled back on the slingshot while aiming)
    var halfH = this.body ? this.body.outline.reduce(function (m, l) { return l.reduce(function (m2, q) { return Math.max(m2, Math.abs(q.y)); }, m); }, 0.1) : 0.3;
    var gsx = sx(st.x), gsy = this.state === 'fly' || this.state === 'land' ? Math.min(sy(st.y), sy(0) - 105 - GLIDER_SCALE * px * Math.max(0.2, halfH)) : sy(st.y), ang = st.a || 0, size = GLIDER_SCALE * px;
    if (this.state === 'fly') { this.gsy = gsy; this.gsx = gsx; if (!this.demo) this.steerMark(x, gsx, gsy, st, size); }
    if (reading) size *= Math.min(1, 0.6 + this.stateT);
    var sqx = 1, sqy = 1;
    if (this.state === 'aim') {
      var k = this.power(), ax = gsx, ay = gsy;
      var pullX = 0, pullY = 0;
      if (this.pull) { pullX = Math.min(340, Math.max(0, this.pull.sx - this.pull.x)); pullY = Math.min(200, Math.max(0, this.pull.y - this.pull.sy)); }
      else { var demoK = (Math.sin(this.t * 2.2) + 1) / 2; pullX = demoK * 220; pullY = demoK * 60; }
      gsx -= pullX; gsy += pullY;
      // a chunky Y-shaped slingshot and a stretchy band
      var fx0 = ax + 60, fy0 = ay + 20;
      x.strokeStyle = '#7a4a21'; x.lineWidth = 22; x.lineCap = 'round';
      x.beginPath(); x.moveTo(fx0, fy0 + 140); x.lineTo(fx0, fy0); x.lineTo(fx0 - 40, fy0 - 90); x.moveTo(fx0, fy0); x.lineTo(fx0 + 40, fy0 - 90); x.stroke();
      var bandW = 14 - (this.pull ? k : 0.5) * 8;
      x.strokeStyle = '#ff6b5e'; x.lineWidth = bandW; x.beginPath(); x.moveTo(fx0 - 40, fy0 - 90); x.lineTo(gsx - 40, gsy); x.lineTo(fx0 + 40, fy0 - 90); x.stroke();
      // power ring around the glider
      var kk2 = this.pull ? k : (Math.sin(this.t * 2.2) + 1) / 2 * 0.85;
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 12; x.beginPath(); x.arc(gsx, gsy, size * 0.75, 0, 6.29); x.stroke();
      x.strokeStyle = GOLD; x.beginPath(); x.arc(gsx, gsy, size * 0.75, -Math.PI / 2, -Math.PI / 2 + kk2 * 6.28); x.stroke();
      if (this.pull) pill(x, 'POWER ' + Math.round(k * 100) + '%', gsx, gsy - size * 0.75 - 34, 26, INK, GOLD);
      var pw = this.pull ? Math.max(0.12, k) : 0.85, pred = A.createFlight(this.body, { seed: this.seed, launch: pw, record: false });
      x.fillStyle = 'rgba(255,255,255,0.9)';
      for (var q = 0; q < 160; q++) { pred.step(false); if (q % 16 === 15) { x.beginPath(); x.arc(sx(pred.st.x), sy(pred.st.y), 7, 0, 6.29); x.fill(); } }
      sqx = 1 + k * 0.25; sqy = 1 - k * 0.2;
    } else if (this.fx && this.fx.squash > 0) { sqx = 1.3; sqy = 0.7; }
    if (!reading && this.sim) {
      var sp = Math.hypot(this.sim.st.vx, this.sim.st.vy), dir = Math.atan2(this.sim.st.vy, this.sim.st.vx);
      x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 4; x.lineCap = 'round';
      for (var w = -1; w <= 1; w++) { var len = 30 + sp * 3, ox = -Math.cos(dir) * size * 0.55, oy = Math.sin(dir) * size * 0.55 + w * 24;
        x.beginPath(); x.moveTo(gsx + ox, gsy + oy); x.lineTo(gsx + ox - Math.cos(dir) * len, gsy + oy + Math.sin(dir) * len); x.stroke(); }
    }
    var drawLanded = function () {
      // sitting on the cloud tops (or hanging where the clock stopped it), eyes spinning
      var air = self.flight && (self.flight.end === 'time' || self.flight.end === 'finish');
      var ly = Math.min(air ? sy(self.landAt.y) : 1e9, sy(0) - 95 - size * Math.max(0.2, halfH) * 0.9);
      x.save(); x.translate(gsx, ly); x.rotate(air ? 0 : 0.25);
      glider(x, self.body.outline, 0, 0, 0, size, { fill: self.fill, face: true, look: 1 });
      x.restore();
    };
    var drawFlying = function () {
      x.save(); x.translate(gsx, gsy); x.scale(sqx, sqy);
      if (!reading) { x.save(); x.globalAlpha = 0.22; glider(x, self.body.outline, 14, 22, clampAng(ang), size, { fill: '#0b2a5c', ink: '#0b2a5c' }); x.restore(); }
      glider(x, self.body.outline, 0, 0, clampAng(ang), size, { fill: self.fill, face: true, blink: (self.t % 3.2) < 0.12, look: self.holding ? 1 : (self.state === 'aim' ? 0 : -0.5) });
      x.restore();
    };
    if (this.state === 'read' && this.profile) windTunnel(x, this.profile, gsx, gsy, size, this.t);
    // particles
    fx.parts.forEach(function (p) {
      x.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.gold) { x.fillStyle = GOLD; x.beginPath(); x.arc(sx(p.x), sy(p.y), p.r * px, 0, 6.29); x.fill(); }
      else puffs(x, sx(p.x), sy(p.y), p.r * px, '#ffffff');
      x.globalAlpha = 1;
    });
    // cloud sea (the ground)
    cloudLayer(x, (cam.x * px) % 100000, sy(0) - 20, '#ffffff', 'rgba(20,70,140,0.18)', 80, 210, 5);
    // the glider goes in front of the cloud sea, so a bounce or a low swoop is never hidden
    if (this.state === 'land') { if (this.stateT < 1.0) drawLanded(); } else drawFlying();
    // near wisps and speed lines when fast
    if (this.sim && !reading) {
      var spd = Math.hypot(this.sim.st.vx, this.sim.st.vy);
      if (spd > 16) {
        x.strokeStyle = 'rgba(255,255,255,' + Math.min(0.5, (spd - 16) / 20) + ')'; x.lineWidth = 3;
        for (var n = 0; n < 10; n++) { var yy = (n * 137 + 40) % H, xx = W - ((this.t * 1800 + n * 311) % (W + 400)); x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 160, yy); x.stroke(); }
      }
    }
    this.hud(x, st, reading);
    if (fx.flash > 0) { x.fillStyle = 'rgba(255,248,220,' + Math.min(0.6, fx.flash * 1.7) + ')'; x.fillRect(0, 0, W, H); }
    if (this.state === 'land') this.resultCard(x);
  };
  G.hud = function (x, st, reading) {
    if (reading) {
      var s = this.body.stats, b = { x: 660, y: 60, w: 900, h: 390 };
      if (this.state === 'aim') {
        pill(x, this.pull ? 'Let go to launch!' : this.say('pull'), W / 2, 140, 52, INK, GOLD);
        return;
      }
      card(x, b, PAPER);
      text(x, this.readCaption, b.x + b.w / 2, b.y + 62, 48, INK, 'center', '700', b.w - 60);
      // what else it saw in the drawing, and what each does in the air
      var tl = traitChips(this.body), tw = 0; x.font = '700 24px ' + FONT;
      tl.forEach(function (c) { tw += x.measureText(c).width + 24 * 1.4 + 16; });
      var tx0 = b.x + b.w / 2 - tw / 2;
      tl.forEach(function (c) { var w = x.measureText(c).width + 24 * 1.4; pill(x, c, tx0 + w / 2, b.y + 128, 24, '#ffffff', BLUE); tx0 += w + 16; });
      var bk = this.kind === 'bouncer';
      // one scale from GLIDER to BOUNCER; the marker slides to where this drawing landed on it
      var m = Math.min(1, this.stateT / 0.8), m2 = 1 - Math.pow(1 - m, 3), pos = 0.5 + Math.max(-0.46, Math.min(0.46, (s.bounce - 0.45) * 1.6)) * m2;
      var bar = { x: b.x + 80, y: b.y + 190, w: b.w - 160, h: 40 };
      var lg = x.createLinearGradient(bar.x, 0, bar.x + bar.w, 0); lg.addColorStop(0, '#2fb36b'); lg.addColorStop(0.5, '#e8e2d6'); lg.addColorStop(1, '#a35cff');
      x.fillStyle = lg; roundRect(x, bar, 20); x.fill();
      x.fillStyle = 'rgba(19,40,74,0.35)'; x.fillRect(bar.x + bar.w * 0.5 - 2, bar.y - 8, 4, bar.h + 16);
      var mx = bar.x + bar.w * pos; x.fillStyle = '#ffffff'; x.strokeStyle = INK; x.lineWidth = 6; x.beginPath(); x.arc(mx, bar.y + bar.h / 2, 30, 0, 6.29); x.fill(); x.stroke();
      var lit = m >= 1;
      text(x, 'GLIDER', bar.x, bar.y + bar.h + 44, 40, lit && !bk ? '#1f8f50' : 'rgba(19,40,74,0.35)', 'left', '700');
      text(x, 'long & slim: sails', bar.x, bar.y + bar.h + 82, 26, 'rgba(19,40,74,0.6)', 'left', '600');
      text(x, 'BOUNCER', bar.x + bar.w, bar.y + bar.h + 44, 40, lit && bk ? '#7b35d6' : 'rgba(19,40,74,0.35)', 'right', '700');
      text(x, 'round & chunky: boings', bar.x + bar.w, bar.y + bar.h + 82, 26, 'rgba(19,40,74,0.6)', 'right', '600');
      var tipLine = bk ? 'Your move: point ' + (this.touch ? 'your finger' : 'the mouse') + ' below it to dive into the clouds: BOING!' : 'Your move: dive to speed up (and through gold rings), then climb.';
      text(x, tipLine, b.x + b.w / 2, b.y + b.h - 22, 28, '#c06a00', 'center', '600', b.w - 60);
      return;
    }
    if (this.state === 'land') {
      if (this.stateT < 1.1 && this.landAt) { var lk = Math.min(1, this.stateT / 0.2); x.save(); x.translate(W / 2, 300); x.scale(lk, lk); pill(x, this.landLine(), 0, 0, 52, INK, GOLD); x.restore(); }
      return;
    }
    var c = A.cloudFor(st.x);
    if (!this.demo) this.raceBar(x, st);
    if (this.demo) { card(x, { x: 40, y: 36, w: 360, h: 110 }, PAPER); text(x, 'CLOUD ' + c, 72, 92, 60, BLUE, 'left', '700', 300); }
    if (this.demo) pill(x, "Replay: a fan's glider. " + this.say('tap') + ' to draw your own!', W / 2, 960, 42, INK, GOLD);
    else if (this.state === 'fly') {
      var nr = A.nextBubble(st.x, this.seed, this.body.glideSlope), ringBelow = nr && nr.x - st.x > 0 && nr.x - st.x < 60 && nr.y < st.y - 3 && !this.sim.events.some(function (e) { return e.x === nr.x; });
      var bk = this.kind === 'bouncer', boings = this.sim.events.filter(function (e) { return e.type === 'bounce'; }).length;
      var H2 = this.say('holdShort'), steerHint = this.touch ? 'Finger above your drawing climbs, below it dives' : 'Mouse above your drawing climbs, below it dives';
      // say why the drawing is dropping, so a fall never feels like a bug
      if (this.holding) pill(x, bk ? 'Diving at the clouds!' : 'Diving! Let go of Space to level out', W / 2, 990, 36, '#ffffff', 'rgba(8,30,70,0.7)');
      else if (st.stallT > 0.25) pill(x, 'Too steep: you are losing speed. Steer a little lower', W / 2, 990, 36, '#ffffff', '#e0523f');
      else if (bk && this.stateT > 0.3 && this.stateT < 3.2 && !boings) pill(x, 'Round shapes drop like a ball, then bounce off the clouds', W / 2, 990, 36, INK, '#ffffff');
      else if (bk) { if (boings < 2) pill(x, (this.touch ? 'Finger' : 'Mouse') + ' below your drawing dives at a cloud: BOING!', W / 2, 990, 36, INK, '#ffffff'); }
      else if (this.stateT > 0.3 && this.stateT < 4.5) pill(x, steerHint, W / 2, 990, 36, INK, '#ffffff');
      else if (ringBelow && this.stateT < 12 && !this.sim.events.length) pill(x, 'Dive through the gold ring for a boost!', W / 2, 990, 36, INK, '#ffffff');
      else if (st.y < 10 && st.y > 0) pill(x, 'Running out of sky! Gold rings fling you back up', W / 2, 990, 36, '#ffffff', 'rgba(8,30,70,0.6)');
    }
    if (this.banner) {
      var bk = this.banner.t, slide = bk < 0.06 ? bk / 0.06 : bk > 0.55 ? 1 - (bk - 0.55) / 0.15 : 1;
      x.save(); x.globalAlpha = Math.max(0, slide);
      var bg = x.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, 'rgba(255,201,77,0)'); bg.addColorStop(0.2, 'rgba(255,201,77,0.95)'); bg.addColorStop(0.8, 'rgba(255,201,77,0.95)'); bg.addColorStop(1, 'rgba(255,201,77,0)');
      x.fillStyle = bg; x.fillRect(0, 170, W, 84);
      text(x, this.banner.n === 9 ? 'CLOUD 9!!' : 'CLOUD ' + this.banner.n, W / 2 + (1 - slide) * 200, 214, 64, INK, 'center');
      x.restore();
    }
    if (!this.banner) this.pops.slice(0, 1).forEach(function (p) {
      var kk = p.t / 1.0, s2 = 1 + 0.25 * Math.sin(Math.min(1, kk * 3) * Math.PI);
      x.save(); x.globalAlpha = 1 - kk * kk; x.translate(W * 0.33, H * 0.52 - 170 - kk * 40); x.scale(s2, s2);
      pill(x, p.text, 0, 0, p.small ? 40 : 64, INK, GOLD); x.restore();
    });
  };
  G.sunriseScreen = function (x) {
    var T = this.stateT, k = Math.min(1, T / 4);
    sky(x, 0.6 + 0.4 * k);
    // the sun climbs out of the cloud sea and its rays turn
    var sunY = H + 120 - k * 520;
    x.save(); x.translate(W / 2, sunY); x.rotate(this.t * 0.15); x.globalAlpha = 0.35 * k; x.fillStyle = '#fff2c4';
    for (var r = 0; r < 14; r++) { x.rotate(Math.PI / 7); x.beginPath(); x.moveTo(0, 0); x.lineTo(-110, -1800); x.lineTo(110, -1800); x.closePath(); x.fill(); }
    x.restore();
    var sg = x.createRadialGradient(W / 2, sunY, 20, W / 2, sunY, 260); sg.addColorStop(0, '#fff6d8'); sg.addColorStop(0.5, '#ffd36b'); sg.addColorStop(1, 'rgba(255,211,107,0)');
    x.fillStyle = sg; x.beginPath(); x.arc(W / 2, sunY, 260, 0, 6.29); x.fill();
    var self = this;
    this.flock.forEach(function (g) { var gy = g.y + Math.sin(self.t * 2 + g.ph) * 18; glider(x, g.o, g.x, gy, Math.sin(self.t * 1.5 + g.ph) * 0.1, g.s, { fill: g.fill, face: true, width: 3, blink: ((self.t + g.ph) % 3.2) < 0.12 }); if (g.mine) pill(x, 'YOU', g.x, gy - g.s * 0.7 - 20, 30, INK, GOLD); });
    cloudLayer(x, this.t * 30, 940, '#ffe9c4', 'rgba(150,80,20,0.15)', 90, 230, 7);
    x.save(); x.globalAlpha = Math.min(1, Math.max(0, (T - 1) / 0.6));
    pill(x, 'The booth reached the sunrise!', W / 2, 120, 72, INK, GOLD);
    text(x, 'All ' + this.flock.length + ' drawings from today fly into it together', W / 2, 230, 44, '#ffffff', 'center');
    x.restore();
  };
  G.resultCard = function (x) {
    var T = this.stateT - 1.0;            // let the landing poof play first
    if (T < 0) return;
    var f = this.flight, b = { x: 440, y: 110, w: 1040, h: 890 };
    x.fillStyle = 'rgba(8,30,70,' + Math.min(0.3, T * 0.6) + ')'; x.fillRect(0, 0, W, H);
    var pop = T < 0.25 ? 0.6 + 0.4 * (T / 0.25) : 1;
    x.save(); x.translate(W / 2, H / 2); x.scale(pop, pop); x.translate(-W / 2, -H / 2);
    card(x, b, PAPER);
    text(x, 'Your ' + (this.kind === 'bouncer' ? 'BOUNCER' : 'GLIDER') + ' flew to', b.x + b.w / 2, b.y + 66, 46, this.kind === 'bouncer' ? '#7b35d6' : '#1f8f50', 'center', '700');
    // the cloud number stamps down
    var st = T < 0.15 ? 2 - T / 0.15 : 1;
    x.save(); x.translate(b.x + b.w / 2, b.y + 172); x.scale(st, st); x.rotate(-0.03);
    text(x, 'CLOUD ' + f.cloud, 0, 0, 160, f.cloud === 9 ? '#d18a00' : BLUE, 'center'); x.restore();
    glider(x, this.body.outline, b.x + b.w / 2 - (this.qr ? 60 : 0), b.y + 380 + Math.sin(this.t * 2) * 8, Math.sin(this.t * 1.5) * 0.08, 200, { fill: this.fill, face: true, blink: (this.t % 3.2) < 0.12 });
    var line1 = Math.round(f.distance) + ' m';
    if (f.bounces) line1 += ' · ' + f.bounces + (f.bounces === 1 ? ' BOING' : ' BOINGs');
    if (f.rings) line1 += ' · ' + f.rings + (f.rings === 1 ? ' gold ring' : ' gold rings');
    text(x, line1, b.x + b.w / 2, b.y + 548, 42, INK, 'center', '600', b.w - 80);
    var line2 = '', g = this.ghost, who = g && g.pro ? g.pro + "'s " + this.kind : g && g.crew ? 'the pace ' + this.kind : "today's best " + this.kind;
    if (this.proSaved) line2 = this.proSaved + "'s pro run is saved. Fans race it all day!";
    if (this.proSaved) { /* keep the pro line */ }
    else if (!g) line2 = 'First ' + this.kind + ' today. Yours is the one to beat!';
    else if (this.beat === 'faster') line2 = 'You beat ' + who + ' to Cloud 9 by ' + (g.time - f.time).toFixed(1) + ' s! Yours is now the run to beat.';
    else if (this.beat === 'slower') line2 = who.charAt(0).toUpperCase() + who.slice(1) + ' got to Cloud 9 ' + (f.time - g.time).toFixed(1) + ' s faster. So close!';
    else if (this.beat === 'farther' && f.finished) line2 = 'You made Cloud 9 in ' + f.time.toFixed(1) + ' s. ' + who.charAt(0).toUpperCase() + who.slice(1) + ' only reached Cloud ' + g.cloud + '!';
    else if (this.beat === 'farther') line2 = 'You beat ' + who + ' by ' + Math.round(f.distance - g.d) + ' m! Yours is now the run to beat.';
    else line2 = who.charAt(0).toUpperCase() + who.slice(1) + ' reached Cloud ' + g.cloud + ', ' + Math.round(g.d - f.distance) + ' m farther. Catch it!';
    if (line2) text(x, line2, b.x + b.w / 2, b.y + 610, 36, 'rgba(19,40,74,0.75)', 'center', '600', b.w - 80);
    text(x, this.tip, b.x + b.w / 2, b.y + 690, 34, '#c06a00', 'center', '600', b.w - 80);
    if (this.qr) {
      var qn = this.qr.getModuleCount(), qs = 180, cell = qs / qn, qx = b.x + b.w - qs - 90, qy = b.y + 262;
      x.fillStyle = '#ffffff'; roundRect(x, { x: qx - 22, y: qy - 22, w: qs + 44, h: qs + 44 }, 14); x.fill();
      x.fillStyle = INK;
      for (var qr2 = 0; qr2 < qn; qr2++) for (var qc = 0; qc < qn; qc++) if (this.qr.isDark(qr2, qc)) x.fillRect(qx + qc * cell, qy + qr2 * cell, Math.ceil(cell), Math.ceil(cell));
      text(x, 'Scan to keep it!', qx + qs / 2, qy + qs + 50, 28, INK, 'center', '700');
    }
    var retry = { x: RETRY_BTN.x, y: b.y + 760, w: RETRY_BTN.w, h: RETRY_BTN.h }, again = { x: DRAW2_BTN.x, y: b.y + 760, w: DRAW2_BTN.w, h: DRAW2_BTN.h };
    card(x, retry, GOLD); text(x, 'Fly it again', retry.x + retry.w / 2, retry.y + retry.h / 2 + 3, 50, INK, 'center');
    card(x, again, 'rgba(255,255,255,0.95)'); text(x, 'Draw new', again.x + again.w / 2, again.y + again.h / 2 + 3, 50, INK, 'center');
    x.restore();
    if (this.justRose) pill(x, 'Your flight broke the booth through to the sunrise!', W / 2, 60, 44, INK, GOLD);
  };

  // ---------- postcard (opened on a fan's phone from the QR code) ----------
  G.showPostcard = function (card) { this.card = card; this.setState('postcard'); };
  G.postcardScreen = function (x) {
    var c = this.card, g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1f63c9'); g.addColorStop(1, '#bfe1ff'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    cloudLayer(x, this.t * 20, H - 260, '#ffffff', 'rgba(20,70,140,0.15)', 80, 210, 5);
    var b = { x: 360, y: 70, w: 1200, h: 820 };
    card(x, b, PAPER);
    text(x, 'My drawing flew to', b.x + b.w / 2, b.y + 80, 52, INK, 'center', '600');
    text(x, 'CLOUD ' + c.cloud, b.x + b.w / 2, b.y + 200, 150, c.cloud === 9 ? '#d18a00' : BLUE, 'center');
    glider(x, c.outline, b.x + b.w / 2, b.y + 440 + Math.sin(this.t * 2) * 10, Math.sin(this.t * 1.5) * 0.08, 300, { fill: FILLS[c.fill % FILLS.length], face: true, blink: (this.t % 3.2) < 0.12 });
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    text(x, 'A ' + c.kind + ' · ' + c.distance + ' m · ' + months[c.when.getUTCMonth()] + ' ' + c.when.getUTCDate() + ', ' + c.when.getUTCFullYear(), b.x + b.w / 2, b.y + 650, 44, INK, 'center', '600');
    text(x, 'Drawn to Fly at the Cloud9 fan booth', b.x + b.w / 2, b.y + 720, 36, 'rgba(19,40,74,0.65)', 'center', '600');
    card(x, AGAIN_BTN, GOLD); text(x, 'Draw your own', AGAIN_BTN.x + AGAIN_BTN.w / 2, AGAIN_BTN.y + AGAIN_BTN.h / 2 + 3, 52, INK, 'center');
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
    var pcard = PC && PC.fromHash(root.location.hash);
    if (pcard) g.showPostcard(pcard);
    (function loop(now) { g.frame(now); root.requestAnimationFrame(loop); })(root.performance.now());
    return g;
  }
  root.DTF.boot = boot; root.DTF.Game = Game;
})(window);
