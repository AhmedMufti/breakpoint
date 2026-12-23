/* Drawn to Fly - tiny synth: whoosh, chimes that climb with every cloud, a soft landing. */
(function (root) {
  'use strict';
  var ctx = null, master = null;
  function on() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    return true;
  }
  function tone(freq, dur, type, vol, delay) {
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, from, to, vol) {
    if (!ctx) return;
    var n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = buf; f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.value = vol || 0.4; s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568]; // C major pentatonic-ish, one per cloud
  var wind = null;
  function windStart() {
    if (!ctx || wind) return;
    var n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
    var o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = 500; og.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); o.connect(og); og.connect(master); src.start(); o.start();
    wind = { src: src, f: f, g: g, o: o, og: og };
  }
  function windSet(speed, diving) {
    if (!wind) return;
    var t = ctx.currentTime, k = Math.min(1, speed / 30);
    wind.f.frequency.setTargetAtTime(300 + 2200 * k, t, 0.1); wind.g.gain.setTargetAtTime(0.05 + 0.25 * k, t, 0.1);
    wind.o.frequency.setTargetAtTime(400 + 900 * k, t, 0.08); wind.og.gain.setTargetAtTime(diving ? 0.05 : 0, t, 0.08);
  }
  function windStop() { if (!wind) return; var w = wind; wind = null; var t = ctx.currentTime; w.g.gain.setTargetAtTime(0, t, 0.1); w.og.gain.setTargetAtTime(0, t, 0.05); setTimeout(function () { try { w.src.stop(); w.o.stop(); } catch (e) {} }, 600); }
  var api = {
    on: on,
    pen: function () { tone(880 + Math.random() * 200, 0.05, 'triangle', 0.04); },
    launch: function () { noise(0.7, 400, 2400, 0.5); tone(392, 0.25, 'triangle', 0.15); tone(587, 0.3, 'triangle', 0.12, 0.08); },
    cloud: function (n) { var f = SCALE[Math.max(0, Math.min(8, n - 1))]; tone(f, 0.5, 'sine', 0.25); tone(f * 1.5, 0.6, 'sine', 0.12, 0.06); },
    warm: function () { noise(0.5, 300, 1200, 0.25); tone(330, 0.4, 'sine', 0.08); },
    land: function () { noise(0.5, 900, 200, 0.4); tone(196, 0.4, 'sine', 0.2); },
    refuse: function () { tone(220, 0.15, 'square', 0.08); tone(180, 0.2, 'square', 0.08, 0.12); },
    windStart: windStart, windSet: windSet, windStop: windStop,
    creak: function (k) { tone(120 + 300 * k, 0.06, 'sawtooth', 0.03); },
    ring: function () { noise(0.4, 600, 3000, 0.4); tone(784, 0.25, 'triangle', 0.18); tone(1175, 0.35, 'triangle', 0.14, 0.06); },
    ding: function () { tone(1568, 0.3, 'sine', 0.2); tone(2093, 0.4, 'sine', 0.12, 0.08); },
    poof: function () { noise(0.35, 1200, 150, 0.5); },
    boing: function () { if (!ctx) return; var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(660, t + 0.12); o.frequency.exponentialRampToValueAtTime(330, t + 0.35); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5); },
    thud: function () { tone(90, 0.25, 'sine', 0.4); noise(0.15, 400, 100, 0.3); },
    chord: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 1.8, 'sine', 0.12, i * 0.05); }); noise(1.4, 3000, 9000, 0.15); },
    result: function (n) { for (var i = 0; i < Math.min(n, 9); i++) tone(SCALE[i], 0.35, 'sine', 0.12, i * 0.07); }
  };
  root.DTF = root.DTF || {}; root.DTF.audio = api;
})(typeof window !== 'undefined' ? window : globalThis);
