/* BREAKPOINT - deterministic random numbers (copied from Final Blow src/rng.js so the two games never drift).
 * Same seed, same numbers: a fight replays identically on every booth screen. */
(function (root) {
  'use strict';

  function hashString(str) {
    // FNV-1a 32-bit
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      range: function (min, max) { return min + (max - min) * next(); },
      int: function (min, maxInclusive) { return Math.floor(min + (maxInclusive - min + 1) * next()); },
      chance: function (p) { return next() < p; },
      gauss: function () {
        // Box-Muller, mean 0, sd 1
        var u = 1 - next();
        var v = next();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      }
    };
  }

  function createRng(seed) {
    return mulberry32(typeof seed === 'string' ? hashString(seed) : seed);
  }

  var api = { hashString: hashString, createRng: createRng };
  root.BP = root.BP || {};
  root.BP.rng = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
