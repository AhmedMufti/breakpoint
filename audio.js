/* BREAKPOINT - tiny synthesized sounds (Web Audio, nothing to license). Optional: silently does nothing
 * where Web Audio is missing. 'call' is the stinger under THE CALL flash; 'cheer' is a synth crowd. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};

  function createAudio() {
    var ctx = null, noise = null, muted = false;
    function unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      // one second of white noise from a fixed LCG (no Math.random anywhere in the game)
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var ch = noise.getChannelData(0), s = 12345;
      for (var i = 0; i < ch.length; i++) { s = (s * 1103515245 + 12345) >>> 0; ch[i] = (s / 4294967296) * 2 - 1; }
    }
    function tone(f, start, dur, type, vol, f2) {
      var o = ctx.createOscillator(), gn = ctx.createGain(), t0 = ctx.currentTime + start;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t0);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      gn.gain.setValueAtTime(vol || 0.06, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    }
    // filtered noise with an attack/hold/release envelope
    function hiss(start, attack, hold, release, freq, q, vol) {
      var src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), gn = ctx.createGain(), t0 = ctx.currentTime + start;
      src.buffer = noise; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + attack);
      gn.gain.setValueAtTime(vol, t0 + attack + hold); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
      src.connect(bp); bp.connect(gn); gn.connect(ctx.destination);
      src.start(t0, (start * 7.31) % 0.9); src.stop(t0 + attack + hold + release + 0.05);
    }
    function play(name) {
      if (!ctx || muted) return;
      if (name === 'tap') tone(880, 0, 0.08, 'square', 0.05);
      else if (name === 'pick') tone(660, 0, 0.07, 'triangle', 0.08);
      else if (name === 'run') { tone(440, 0, 0.1, 'square'); tone(660, 0.08, 0.12, 'square'); }
      else if (name === 'start') { tone(523, 0, 0.1, 'triangle', 0.1); tone(784, 0.1, 0.15, 'triangle', 0.1); }
      else if (name === 'crash') { tone(160, 0, 0.35, 'sawtooth', 0.08); tone(110, 0.15, 0.4, 'sawtooth', 0.08); }
      else if (name === 'fail') { tone(220, 0, 0.18, 'sawtooth', 0.07); tone(150, 0.16, 0.3, 'sawtooth', 0.07); }
      else if (name === 'freeze') { tone(1320, 0, 0.12, 'triangle', 0.08); tone(990, 0.06, 0.2, 'triangle', 0.06); }
      else if (name === 'call') {   // stinger: riser, a sub drop and a bright stab
        hiss(0, 0.25, 0.05, 0.15, 2400, 0.8, 0.12);
        tone(150, 0.28, 0.6, 'sine', 0.35, 45);
        [392, 494, 587, 784].forEach(function (f) { tone(f, 0.3, 0.45, 'sawtooth', 0.045); });
      } else if (name === 'pass') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.09, 0.2, 'triangle', 0.1); }); }
      else if (name === 'cheer') {  // crowd: a swell of band-passed noise with claps on top
        hiss(0.1, 0.35, 1.3, 1.2, 1100, 0.6, 0.22);
        hiss(0.15, 0.4, 1.2, 1.1, 2600, 1.2, 0.08);
        for (var k = 0; k < 18; k++) hiss(0.2 + k * 0.11 + ((k * 37) % 7) * 0.012, 0.005, 0.01, 0.06, 1800 + (k % 5) * 300, 1.5, 0.25);
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.09, 0.22, 'triangle', 0.09); });
      }
    }
    return { unlock: unlock, play: play, setMuted: function (m) { muted = !!m; } };
  }

  BP.createAudio = createAudio;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createAudio: createAudio };
})(typeof window !== 'undefined' ? window : globalThis);
