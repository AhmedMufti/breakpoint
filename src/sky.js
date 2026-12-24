/* Drawn to Fly - today's shared sky: every glider drawn at this booth, kept on this device. */
(function (root) {
  'use strict';
  var KEY = 'dtf.sky.v1', MAX = 120;
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function load() {
    var s = null;
    try { s = JSON.parse(root.localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || s.day !== today()) s = { day: today(), flights: [], climb: 0, count: 0, best: 0, sunrise: false };
    return s;
  }
  function save(s) { try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: sky lives in memory */ } }
  function simplify(outline) {
    return outline.map(function (l) {
      var step = Math.max(1, Math.floor(l.length / 18)), out = [];
      for (var i = 0; i < l.length; i += step) out.push([Math.round(l[i].x * 100) / 100, Math.round(l[i].y * 100) / 100]);
      var last = l[l.length - 1]; out.push([Math.round(last.x * 100) / 100, Math.round(last.y * 100) / 100]);
      return out;
    });
  }
  var SUNRISE = 270; // sum of clouds reached by today's flights that breaks the sky open
  function add(s, flight) {
    s.flights.push({ o: simplify(flight.outline), c: flight.cloud, d: Math.round(flight.distance), name: flight.name || '', fill: flight.fill || '', k: flight.kind || 'glider' });
    s.flights[s.flights.length - 1].t = Date.now(); // when it flew, for the staff stats
    if (s.flights.length > MAX) s.flights.shift();
    s.count++; s.climb += flight.cloud; if (flight.distance > s.best) s.best = Math.round(flight.distance);
    var justRose = !s.sunrise && s.climb >= SUNRISE;
    if (justRose) s.sunrise = true;
    save(s);
    return justRose;
  }
  var api = { load: load, save: save, add: add, SUNRISE: SUNRISE };
  // staff key H: take the newest drawing out of today's sky (for anything that shouldn't be up there)
  function removeLast(s) {
    var f = s.flights.pop();
    if (!f) return null;
    s.count = Math.max(0, s.count - 1);
    s.climb = Math.max(0, s.climb - (f.c || 0));
    s.best = s.flights.reduce(function (m, g) { return Math.max(m, g.d || 0); }, 0);
    save(s);
    return f;
  }
  // staff key D: today's numbers at a glance
  function stats(s, now) {
    var fl = s.flights, hour = (now || Date.now()) - 3600000;
    var gliders = fl.filter(function (f) { return f.k !== 'bouncer'; }).length;
    var avg = fl.length ? fl.reduce(function (a, f) { return a + (f.c || 0); }, 0) / fl.length : 0;
    return {
      flown: s.count, gliders: gliders, bouncers: fl.length - gliders,
      avgCloud: Math.round(avg * 10) / 10, best: s.best,
      lastHour: fl.filter(function (f) { return f.t && f.t >= hour; }).length
    };
  }
  api.removeLast = removeLast; api.stats = stats;
  root.DTF = root.DTF || {}; root.DTF.sky = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
