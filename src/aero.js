/* Drawn to Fly - turns a drawing into a glider and flies it.
 * Pure and deterministic: same drawing + same seed + same taps = same flight.
 * Every segment of the drawing is a little flat plate. Air hitting a plate pushes on it,
 * so long smooth shapes glide, round blobs float down, spiky ones brake.
 * A gentle "assist" keeps the glider pointing into the wind so scribbles fly instead of tumbling.
 */
(function (root) {
  'use strict';

  var G = 9.81;
  var P = {
    cliffHeight: 60,      // m
    launchSpeed: 14,      // m/s at full pull; a gentle pull throws slower (see launch)
    launchMin: 9,
    dt: 1 / 120,
    maxTime: 25,          // s of flight time (bounces add a little; see bounce.extra)
    playSpeed: 1.5,       // the game plays flights this much faster than real time: snappy at a booth
    kN: 0.7,              // plate force per m (used for wobble torque only)
    wobble: 0.05,
    maxWobble: 6,         // rad/s^2
    area: 0.15,           // m^2 reference wing area of a 1 m drawing
    clSlope: 3.0,         // lift = kL * clSlope * sin(2 * alpha)
    stall: 0.32,          // rad
    minLift: 0.22,        // a perfect circle still has this much wing
    cdFront: 1.0, 
    cdInk: 0.012,
    cdInduced: 0.06,
    cdBody: 0.05,
    breeze: 5,            // m/s tailwind: draggy shapes drift with it
    kT: 0.012,            // skin friction per m of plate
    trim: 0.12,           // rad: assisted cruise angle of attack
    trimHold: -0.14,      // rad: holding tucks the nose down into a dive (builds speed)
    pitchUp: 0.3,         // rad: most extra angle of attack steering can ask for (past the stall if you overdo it)
    climbMax: 0.5,        // rad: steepest climb the pointer can ask for
    steerGain: 2.5,       // how hard the nose works to reach the asked-for angle
    ringBoost: 1.8,       // speed multiplier when you fly through a gold ring (steer into them: the main skill)
    ringKick: 0.55,        // rad: how far a ring turns you upward
    maxSpeed: 32,
    tuck: 0.5,
    maxDive: 0.7,         // rad
    magnet: 12,           // m: how far ahead a ring starts pulling you in (short: you have to steer for it)
    assist: 30,           // assist stiffness
    damp: 7,              // angular damping
    maxSpin: 7,           // rad/s cap
    segments: 48,         // resample count
    wireMass: 0.06,       // mass per metre of drawn line (capped, see inkCap)
    inkCap: 8,
    fillMass: 0.0,         // extra mass for a closed, filled shape (per unit area)
    // round, chunky shapes bounce off the cloud tops (slim ones sail, round ones boing): every shape has a way to go far
    bounce: { max: 5, base: 0.0, round: 1.0, up: 4, gain: 1.7, angle: 0.62, decay: 0.97, minUp: 4, heavy: 8, extra: 1, combo: 0.7 },
    // what a drawing's look does in the air: big = heavy (keeps speed, sinks faster), small = light, spiky = turns sharp, a tail = steady
    traits: { big: 520, small: 260, bigMass: 1.35, smallMass: 0.75, corners: 4, spikySteer: 1.7, tail: 0.45, tailStall: 0.08 },
    thermals: { start: 24, every: 38, slope: 0.3, low: -16, high: -6, radius: 9, lift: 0 }
  };

  function len(x, y) { return Math.sqrt(x * x + y * y); }
  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  // strokes: [[{x,y}...]...] in screen pixels, y down. Returns a body in metres, y up.
  function resample(strokes, n) {
    var pts = [], total = 0, i, j;
    var lines = strokes.filter(function (s) { return s && s.length > 1; });
    lines.forEach(function (s) {
      for (j = 1; j < s.length; j++) total += len(s[j].x - s[j - 1].x, s[j].y - s[j - 1].y);
    });
    if (total <= 0) return null;
    var out = [];
    lines.forEach(function (s) {
      var sl = 0;
      for (j = 1; j < s.length; j++) sl += len(s[j].x - s[j - 1].x, s[j].y - s[j - 1].y);
      var count = Math.max(2, Math.round(n * sl / total));
      var step = sl / count, acc = 0, k = 1, prev = s[0], line = [{ x: s[0].x, y: -s[0].y }];
      var need = step;
      for (j = 1; j < s.length && k <= count; j++) {
        var a = s[j - 1], b = s[j], d = len(b.x - a.x, b.y - a.y), pos = 0;
        while (d - pos >= need - acc && k <= count) {
          pos += need - acc; acc = 0;
          var t = d > 0 ? pos / d : 0;
          line.push({ x: a.x + (b.x - a.x) * t, y: -(a.y + (b.y - a.y) * t) });
          k++;
        }
        acc += d - pos;
      }
      if (line.length < 2) line.push({ x: s[s.length - 1].x, y: -s[s.length - 1].y });
      out.push(line);
    });
    return out;
  }

  function polyArea(p) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < p.length; i++) {
      var q = p[i], r = p[(i + 1) % p.length], c = q.x * r.y - r.x * q.y;
      a += c; cx += (q.x + r.x) * c; cy += (q.y + r.y) * c;
    }
    a /= 2;
    if (Math.abs(a) < 1e-9) return { area: 0, cx: 0, cy: 0 };
    return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
  }

  function makeBody(strokes, opts) {
    opts = opts || {};
    var lines = resample(strokes, P.segments);
    if (!lines) return null;
    // bounding box -> scale so the biggest side is 1 m
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    lines.forEach(function (l) { l.forEach(function (p) {
      if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x;
      if (p.y < miny) miny = p.y; if (p.y > maxy) maxy = p.y; }); });
    var ext = Math.max(maxx - minx, maxy - miny);
    if (ext <= 0) return null;
    // friendly refusals: a dot, or a bare stick, isn't a glider
    if (ext < (opts.minSize || 60)) return { error: 'tiny' };
    var thin = Math.min(maxx - minx, maxy - miny) / ext;
    var s = 1 / ext;
    lines = lines.map(function (l) { return l.map(function (p) { return { x: (p.x - minx) * s, y: (p.y - miny) * s }; }); });
    // closed shapes: a line whose ends meet
    var segs = [], fills = [];
    lines.forEach(function (l) {
      var a = l[0], b = l[l.length - 1];
      var closed = l.length > 4 && len(a.x - b.x, a.y - b.y) < 0.18;
      var pa = closed ? polyArea(l) : null;
      // outward normals for closed shapes: polygon winding sign
      var wind = 0;
      if (closed) { for (var q = 0; q < l.length; q++) { var u = l[q], v = l[(q + 1) % l.length]; wind += u.x * v.y - v.x * u.y; } }
      var side = closed ? (wind > 0 ? 1 : -1) : 0;
      for (var i = 1; i < l.length; i++) segs.push([l[i - 1], l[i], side]);
      if (closed) {
        segs.push([b, a, side]);
        if (pa.area > 0.01) fills.push(pa);
      }
    });
    // mass properties
    var M = 0, mx = 0, my = 0, wire = 0;
    segs.forEach(function (sg) { wire += len(sg[1].x - sg[0].x, sg[1].y - sg[0].y); });
    var parts = [];
    segs.forEach(function (sg) {
      var L = len(sg[1].x - sg[0].x, sg[1].y - sg[0].y);
      var m = P.wireMass * Math.min(wire, P.inkCap) * L / wire;
      parts.push({ m: m, x: (sg[0].x + sg[1].x) / 2, y: (sg[0].y + sg[1].y) / 2 });
    });
    var fillArea = 0;
    fills.forEach(function (f) {
      fillArea += f.area;
      parts.push({ m: P.fillMass * f.area, x: f.cx, y: f.cy, area: f.area });
    });
    parts.forEach(function (p) { M += p.m; mx += p.m * p.x; my += p.m * p.y; });
    var cx = mx / M, cy = my / M, I = 0;
    parts.forEach(function (p) {
      var dx = p.x - cx, dy = p.y - cy;
      I += p.m * (dx * dx + dy * dy) + (p.area ? p.m * p.area / 6 : 0);
    });
    M += 0.3; // every glider has a paper "spine" so tiny doodles still have weight
    I = Math.max(I, 0.02 * M);
    var panels = segs.map(function (sg) {
      var dx = sg[1].x - sg[0].x, dy = sg[1].y - sg[0].y, L = len(dx, dy);
      return { x: (sg[0].x + sg[1].x) / 2 - cx, y: (sg[0].y + sg[1].y) / 2 - cy, L: L, dx: L ? dx / L : 1, dy: L ? dy / L : 0, side: sg[2] };
    }).filter(function (p) { return p.L > 1e-6; });
    // outline for drawing, relative to centre of mass
    var outline = lines.map(function (l) { return l.map(function (p) { return { x: p.x - cx, y: p.y - cy }; }); });
    // a single straight stick (no width in any direction) is refused
    var sxx = 0, syy = 0, sxy = 0, wsum = 0;
    panels.forEach(function (p) { sxx += p.L * p.x * p.x; syy += p.L * p.y * p.y; sxy += p.L * p.x * p.y; wsum += p.L; });
    sxx /= wsum; syy /= wsum; sxy /= wsum;
    var tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    var minor = tr / 2 - disc, major = tr / 2 + disc;
    if (major > 0 && Math.sqrt(Math.max(0, minor) / major) < 0.06) return { error: 'stick' };
    // traits the player can see on the read card, each with its own feel in the air
    var corners = 0;
    lines.forEach(function (l) { for (var c = 2; c < l.length; c++) { var ax_ = l[c - 1].x - l[c - 2].x, ay_ = l[c - 1].y - l[c - 2].y, bx_ = l[c].x - l[c - 1].x, by_ = l[c].y - l[c - 1].y, la = len(ax_, ay_), lb = len(bx_, by_); if (la > 1e-6 && lb > 1e-6 && (ax_ * bx_ + ay_ * by_) / (la * lb) < -0.2) corners++; } });
    var openLen = 0, closedAny = false;
    lines.forEach(function (l) { var a0 = l[0], b0 = l[l.length - 1], cl0 = l.length > 4 && len(a0.x - b0.x, a0.y - b0.y) < 0.18; if (cl0) closedAny = true; else { for (var q2 = 1; q2 < l.length; q2++) openLen += len(l[q2].x - l[q2 - 1].x, l[q2].y - l[q2 - 1].y); } });
    var traits = { big: ext >= P.traits.big, small: ext < P.traits.small, spiky: corners >= P.traits.corners, tail: closedAny && openLen >= P.traits.tail };
    if (traits.big) M *= P.traits.bigMass;
    if (traits.small) M *= P.traits.smallMass;
    var body = { panels: panels, outline: outline, mass: M, inertia: I, wire: wire, fillArea: fillArea, flip: 1, spin0: 0, traits: traits, corners: corners,
      steerMul: traits.spiky ? P.traits.spikySteer : 1, stallAdd: traits.tail ? P.traits.tailStall : 0, wobbleMul: traits.tail ? 0.4 : 1 };
    orient(body);
    return body;
  }

  // Aero force and torque. The drawing is read as a wing seen from the side:
  //  - lift comes from how long and slim it is (a circle is a poor wing, a long smooth shape a good one),
  //  - drag comes from how tall it stands against the air (frontal height) and how much ink it has (spiky = rough),
  //  - the twist that makes a glider wobble comes from the plate model on every drawn segment.
  // (vx, vy) is the glider's velocity through the air; a is its angle; w its spin.
  function aero(body, a, vx, vy, w, out) {
    var V = len(vx, vy);
    if (V < 1e-6) { out.fx = 0; out.fy = 0; out.tq = 0; out.alpha = 0; return out; }
    var gam = Math.atan2(vy, vx);
    var al = wrap(a - gam); // angle of attack; drawings fly either way up, so fold to +-90 deg
    var flip = 1;
    if (al > Math.PI / 2) { al -= Math.PI; } else if (al < -Math.PI / 2) { al += Math.PI; }
    var q = 0.5 * 1.2 * V * V * P.area;
    var aal = Math.abs(al);
    var cl = body.kL * P.clSlope * Math.sin(2 * al);
    var stl = P.stall + (body.stallAdd || 0);
    if (aal > stl) cl *= Math.max(0.35, 1 - (aal - stl) * 2.2);
    var h = frontal(body, al);
    var cd = P.cdFront * h * (0.2 + 0.8 * (1 - body.slim)) + P.cdInk * body.ink + P.cdInduced * cl * cl + P.cdBody;
    var L = q * cl, D = q * cd;
    // drag opposes motion, lift is perpendicular to it (rotate velocity direction by +90)
    var ux = vx / V, uy = vy / V;
    out.fx = -D * ux - L * uy;
    out.fy = -D * uy + L * ux;
    // wobble torque from the plate model (scaled down: personality, not chaos)
    var c = Math.cos(a), sn = Math.sin(a), tq = 0, ps = body.panels;
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var rx = c * p.x - sn * p.y, ry = sn * p.x + c * p.y;
      var dx = c * p.dx - sn * p.dy, dy = sn * p.dx + c * p.dy;
      var nx = dy, ny = -dx;
      var px_ = vx - w * ry, py_ = vy + w * rx;
      var Vp = len(px_, py_), vn = px_ * nx + py_ * ny;
      var kn = P.kN * p.L * Vp * vn;
      tq += rx * (-kn * ny) - ry * (-kn * nx);
    }
    out.tq = tq * P.wobble;
    out.alpha = al; out.cl = cl; out.cd = cd;
    return out;
  }

  // frontal height of the drawing for a given angle of attack (precomputed table)
  function frontal(body, al) {
    var n = body.front.length;
    var idx = Math.round(((al + Math.PI / 2) / Math.PI) * (n - 1));
    return body.front[Math.max(0, Math.min(n - 1, idx))];
  }

  // Hold the drawing along its long axis (its "wing"), work out its wing quality and frontal heights.
  function orient(body) {
    var ps = body.panels, sxx = 0, syy = 0, sxy = 0, ws = 0;
    ps.forEach(function (p) { sxx += p.L * p.x * p.x; syy += p.L * p.y * p.y; sxy += p.L * p.x * p.y; ws += p.L; });
    sxx /= ws; syy /= ws; sxy /= ws;
    var phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    var c = Math.cos(-phi), s = Math.sin(-phi);
    function rot(p) { var x = c * p.x - s * p.y, y = s * p.x + c * p.y; p.x = x; p.y = y; }
    ps.forEach(function (p) { rot(p); var dx = c * p.dx - s * p.dy, dy = s * p.dx + c * p.dy; p.dx = dx; p.dy = dy; });
    body.outline.forEach(function (l) { l.forEach(rot); });
    // extents along and across the wing
    var pts = [];
    body.outline.forEach(function (l) { l.forEach(function (p) { pts.push(p); }); });
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    pts.forEach(function (p) { if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x; if (p.y < miny) miny = p.y; if (p.y > maxy) maxy = p.y; });
    var chord = maxx - minx, thick = maxy - miny;
    var slim = 1 - Math.min(1, thick / Math.max(1e-6, chord));
    body.chord = chord; body.thick = thick;
    body.slim = slim;
    body.kL = P.minLift + (1 - P.minLift) * Math.pow(slim, 0.8);
    // bounciness: the rounder and fuller, the springier (a stick or a thin wing just splashes in)
    body.bounce = clamp01(P.bounce.base + P.bounce.round * Math.pow(1 - slim, 1.2));
    body.ink = Math.min(body.wire, P.inkCap);
    // frontal height table for angles of attack -90..90 deg
    body.front = [];
    for (var k = 0; k < 37; k++) {
      var al = -Math.PI / 2 + Math.PI * k / 36, ca = Math.cos(-al), sa = Math.sin(-al), lo = 1e9, hi = -1e9;
      pts.forEach(function (p) { var y = sa * p.x + ca * p.y; if (y < lo) lo = y; if (y > hi) hi = y; });
      body.front.push(hi - lo);
    }
    // nose: put the heavier end forward (that's what makes a paper dart stable)
    var mx = 0, mw = 0;
    ps.forEach(function (p) { mx += p.L * p.x; mw += p.L; });
    var noseAhead = mx / mw; // ink centre relative to centre of mass along the wing
    body.balanceOffset = noseAhead;
    body.stats = stats(body);
    // how steeply it glides when nobody touches it (first 8 s, before the clouds): the rings are laid under this
    var probe = createFlight(body, { record: false, noRings: true, launch: 0.85 });
    while (!probe.done && probe.st.t < 8) probe.step(false);
    body.glideSlope = Math.max(0.08, Math.min(0.6, (P.cliffHeight - probe.st.y) / Math.max(10, probe.st.x)));
    return body;
  }

  // Honest numbers for the pre-launch read: measured from the same physics.
  function stats(body) {
    var f = {}, V = 12;
    aero(body, P.trim, V, 0, 0, f);
    var lift = f.fy, drag = Math.max(1e-3, -f.fx), weight = body.mass * G;
    var twist = Math.abs(f.tq) / (body.inertia * P.assist * 0.25 + 1e-6);
    return {
      lift: clamp01(body.kL),
      drag: clamp01((f.cd - P.cdBody) / 1.1),
      balance: clamp01(1 - twist),
      bounce: body.bounce || 0,
      ld: lift / drag, weight: weight
    };
  }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  // Warm-air bubbles: visible puffs of rising air at different heights. Fly through one and it lifts you.
  // slope: how steeply this drawing glides on its own, so rings always sit a short swoop below ITS path
  function bubble(cell, seed, slope) {
    var T = P.thermals;
    var h = (Math.imul(cell + 1, 2654435761) ^ Math.imul((seed | 0) + 7, 40503)) >>> 0;
    var r1 = (h % 1000) / 1000, r2 = ((h >>> 10) % 1000) / 1000;
    var bx = T.start + cell * T.every + T.every * (0.2 + 0.6 * r1);
    // rings sit at or below the path a plain glide would take: dive to reach them, and they fling you up
    // keep clear of the numbered signposts so the two never overlap on screen
    for (var q = 1; q < LAYERS.length; q++) if (Math.abs(bx - LAYERS[q]) < 15) bx = LAYERS[q] + 15;   // only ever push forward, so it can't bounce back onto the previous post
    var by = Math.max(9, P.cliffHeight - bx * (slope || T.slope) + T.low + (T.high - T.low) * r2);
    return { x: bx, y: by, r: T.radius, lift: T.lift };
  }
  function bubblesNear(x, seed, slope) {
    var T = P.thermals;
    var cell = Math.floor((x - T.start) / T.every);
    var out = [];
    for (var c = cell - 1; c <= cell + 1; c++) if (c >= 0) out.push(bubble(c, seed, slope));
    return out;
  }
  function thermalAt() { return 0; } // kept for older callers; rings act on contact, see createFlight
  function nextBubble(x, seed, slope) {
    var T = P.thermals, cell = Math.max(0, Math.floor((x - T.start) / T.every));
    for (var c = cell; c < cell + 3; c++) { var b = bubble(c, seed, slope); if (b.x > x - 2) return b; }
    return null;
  }

  // A flight you can step one tick at a time (the game steps it with the player's hold each frame).
  function createFlight(body, opts) {
    opts = opts || {};
    var seed = opts.seed || 1, record = opts.record !== false, noRings = !!opts.noRings, slope = body.glideSlope;
    var power = opts.launch == null ? 1 : Math.max(0, Math.min(1, opts.launch));
    var v0 = P.launchMin + (P.launchSpeed - P.launchMin) * power;
    var st = { x: 0, y: P.cliffHeight, vx: v0, vy: 0.5 + 2 * power, a: 0, w: 0, t: 0, rings: 0, bounces: 0, stallT: 0, saves: opts.save ? 1 : 0, end: '' };
    var FINISH = LAYERS[LAYERS.length - 1];
    var used = {}, events = [];
    var f = {}, path = [], spinHits = 0, n = 0, steps = Math.round(P.maxTime / P.dt), holds = [];
    var fl = { st: st, done: false, path: path, holds: holds, events: events };
    // input: true/false (hold = dive) or a steer value from -1 (nose down, dive) to +1 (nose up, climb)
    fl.step = function (input) {
      if (fl.done) return st;
      var u = input === true ? -1 : typeof input === 'number' ? Math.max(-1, Math.min(1, input)) : 0;
      var holding = u <= -0.5;
      st.u = u;
      // how long the nose has been held past the stall lately (the 'why did I fall' read)
      var aoa = Math.abs(wrap(st.a - Math.atan2(st.vy - up, ax)));
      st.stallT = aoa > P.stall + (body.stallAdd || 0) + 0.03 ? st.stallT + P.dt : Math.max(0, st.stallT - P.dt * 0.5);
      var up = thermalAt(st.x, st.y, seed);
      var ax = st.vx - P.breeze;
      aero(body, st.a, ax, st.vy - up, st.w, f);
      if (holding) holds.push(n);
      if (holding && ax > 1) {   // slower than the tailwind there is nothing to tuck against
        // tucked in a dive: half the drag (like folding your wings), so a dive stores speed for the next ring
        var vv = len(ax, st.vy - up);
        if (vv > 1e-6) { var ux_ = ax / vv, uy_ = (st.vy - up) / vv, D = -(f.fx * ux_ + f.fy * uy_); if (D > 0) { f.fx += P.tuck * D * ux_; f.fy += P.tuck * D * uy_; } }
      }
      // aim by the path over the ground when the breeze is faster than you, so a slow drawing never noses round backwards
      var gam = ax > 1 ? Math.atan2(st.vy - up, ax) : Math.atan2(st.vy, Math.max(1, st.vx));
      // a dive steepens to about 40 degrees and holds there, so a held finger never means a vertical crash
      var off;
      if (typeof input === 'number' && u !== 0) {
        // steering: the pointer asks for a climb or dive angle; the nose turns to fly it (overdo a climb and you stall)
        var want = u > 0 ? u * P.climbMax : u * P.maxDive;
        off = P.trim + Math.min(1, Math.abs(u) * 2) * Math.max(-0.4, Math.min(P.pitchUp, P.steerGain * (body.steerMul || 1) * (want - gam)));
      } else off = holding ? (gam > -P.maxDive ? P.trimHold : 0) : P.trim;
      var target = gam + off;
      var err = wrap(target - st.a);
      // the drawing's own twist gives it personality (a wobble), but never more than the assist can hold
      var wob = Math.max(-P.maxWobble, Math.min(P.maxWobble, f.tq / body.inertia)) * (body.wobbleMul || 1);
      var acc = wob + P.assist * err - P.damp * st.w;
      st.vx += (f.fx / body.mass) * P.dt;
      st.vy += (f.fy / body.mass - G - P.bounce.heavy * body.bounce * body.bounce) * P.dt;   // round ones drop like a ball
      st.w += acc * P.dt;
      if (st.w > P.maxSpin) { st.w = P.maxSpin; spinHits++; }
      if (st.w < -P.maxSpin) { st.w = -P.maxSpin; spinHits++; }
      // aim assist: a ring close ahead gently draws you toward its middle (close is enough, like most casual games)
      var nb = noRings ? null : nextBubble(st.x, seed, slope);
      if (nb && nb.x - st.x > 0 && nb.x - st.x < P.magnet && Math.abs(nb.y - st.y) < nb.r * 1.1 && !used[nb.x]) st.vy += (nb.y - st.y) * 3.2 * P.dt;
      var px0 = st.x;
      st.x += st.vx * P.dt; st.y += st.vy * P.dt; st.a += st.w * P.dt; st.t += P.dt;
      // gold rings: fly through one and it flings you upward, faster the faster you hit it
      var rb = noRings ? null : nextBubble(px0 - 1, seed, slope);
      if (rb && px0 < rb.x && st.x >= rb.x && Math.abs(st.y - rb.y) < rb.r && !used[rb.x]) {
        used[rb.x] = 1; st.rings++;
        var sp = Math.min(P.maxSpeed, Math.max(10, len(st.vx, st.vy)) * P.ringBoost);
        var dir = Math.min(0.75, Math.max(0, Math.atan2(st.vy, st.vx)) + P.ringKick);
        st.vx = sp * Math.cos(dir); st.vy = sp * Math.sin(dir);
        events.push({ t: st.t, type: 'ring', x: rb.x, y: rb.y, speed: sp });
      }
      st.up = up;
      if (record && (n % 4 === 0)) path.push({ t: st.t, x: st.x, y: st.y, a: st.a, up: up > 0.2 });
      n++;
      // cloud tops: a bouncy shape springs back up; the faster it comes in (dive into it!) the higher it goes
      if (st.y <= 0 && st.bounces < P.bounce.max && body.bounce > 0) {
        var B = P.bounce, sp2 = len(st.vx, st.vy);
        // a springy shape is flung off the cloud like off a trampoline: forward and up, faster if it dived in
        // diving in (holding as you hit) is a PERFECT BOING, and perfect ones in a row build a combo
        st.combo = holding ? (st.combo || 0) + 1 : 0;
        var bs = Math.min(P.maxSpeed + 6 * st.combo, (B.up + sp2 * B.gain) * body.bounce * Math.pow(B.decay, st.bounces) * (1 + B.combo * st.combo));
        var upv = bs * Math.sin(B.angle);
        if (upv >= B.minUp) {
          st.y = 0.01; st.vx = Math.max(st.vx, bs * Math.cos(B.angle)); st.vy = upv; st.a = B.angle * 0.5; st.w = 0; st.bounces++; steps += Math.round(B.extra / P.dt);
          events.push({ t: st.t, type: 'bounce', x: st.x, y: 0, speed: upv, combo: st.combo });
        }
      }
      // a first flight gets one free bounce off the clouds, so nobody's first go ends in a few seconds
      if (st.y <= 0 && st.saves > 0 && st.t > 0.5) {
        st.saves--; st.y = 0.01; st.vy = 9; st.vx = Math.max(st.vx, 11); st.a = 0.3; st.w = 0;
        events.push({ t: st.t, type: 'save', x: st.x, y: 0 });
      }
      if (st.x >= FINISH) { st.end = 'finish'; fl.done = true; }
      else if (st.y <= 0) { st.end = st.stallT > 0.6 ? 'stall' : holding ? 'dive' : 'ground'; fl.done = true; }
      else if (n >= steps) { st.end = 'time'; fl.done = true; }
      return st;
    };
    fl.result = function () {
      return { distance: Math.max(0, st.x), time: st.t, path: path, cloud: cloudFor(st.x), spinHits: spinHits, tumble: st.t <= 1.2, landed: st.y <= 0, end: st.end, finished: st.end === 'finish', holds: holds.slice(), rings: st.rings, bounces: st.bounces };
    };
    return fl;
  }

  // Fly to the end in one go. hold(t, st) -> true while the player holds (pulls up).
  function fly(body, opts) {
    opts = opts || {};
    var hold = opts.hold || function () { return false; };
    var fl = createFlight(body, opts);
    while (!fl.done) fl.step(hold(fl.st.t, fl.st));
    return fl.result();
  }

  // Sky layers: Cloud 1 at the cliff, Cloud 9 far away. Tuned with the flight lab.
  var LAYERS = [0, 22, 40, 80, 125, 180, 240, 300, 350]; // distance in m where Cloud n starts (n = index+1)
  function cloudFor(d) {
    var n = 1;
    for (var i = 0; i < LAYERS.length; i++) if (d >= LAYERS[i]) n = i + 1;
    return n;
  }

  var api = { P: P, LAYERS: LAYERS, makeBody: makeBody, fly: fly, createFlight: createFlight, aero: aero, thermalAt: thermalAt, bubblesNear: bubblesNear, nextBubble: nextBubble, cloudFor: cloudFor, stats: stats };
  root.DTF = root.DTF || {};
  root.DTF.aero = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
