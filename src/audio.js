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
  var api = {
    on: on,
    pen: function () { tone(880 + Math.random() * 200, 0.05, 'triangle', 0.04); },
    launch: function () { noise(0.7, 400, 2400, 0.5); tone(392, 0.25, 'triangle', 0.15); tone(587, 0.3, 'triangle', 0.12, 0.08); },
    cloud: function (n) { var f = SCALE[Math.max(0, Math.min(8, n - 1))]; tone(f, 0.5, 'sine', 0.25); tone(f * 1.5, 0.6, 'sine', 0.12, 0.06); },
    warm: function () { noise(0.5, 300, 1200, 0.25); tone(330, 0.4, 'sine', 0.08); },
    land: function () { noise(0.5, 900, 200, 0.4); tone(196, 0.4, 'sine', 0.2); },
    refuse: function () { tone(220, 0.15, 'square', 0.08); tone(180, 0.2, 'square', 0.08, 0.12); },
    result: function (n) { for (var i = 0; i < Math.min(n, 9); i++) tone(SCALE[i], 0.35, 'sine', 0.12, i * 0.07); }
  };
  root.DTF = root.DTF || {}; root.DTF.audio = api;
})(typeof window !== 'undefined' ? window : globalThis);
