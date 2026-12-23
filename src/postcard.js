/* Drawn to Fly - postcards: a fan's glider packed into a short link (in the address's #hash, so no server
 * and nothing is stored anywhere), shown as a QR code on the result card. Scanning it opens the game
 * on the fan's phone showing their own glider, how far it flew, and a button to draw another. */
(function (root) {
  'use strict';
  var EPOCH = Date.UTC(2026, 0, 1), Q = 80;   // outline points are stored as whole steps of 1/80 m
  function b64(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return (root.btoa ? root.btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = root.atob ? root.atob(s) : Buffer.from(s, 'base64').toString('binary'), out = [];
    for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  }
  // card: { outline: [[{x,y}]], cloud, kind, distance, fill (index), when (Date) }
  function encode(card) {
    var day = Math.max(0, Math.round(((card.when || new Date()).getTime() - EPOCH) / 864e5));
    var d = Math.min(65535, Math.round(card.distance)), bytes = [1, (card.cloud & 15) | (card.kind === 'bouncer' ? 16 : 0), d >> 8, d & 255, day >> 8, day & 255, card.fill & 255];
    var lines = card.outline.filter(function (l) { return l.length > 1; }).slice(0, 8);
    bytes.push(lines.length);
    lines.forEach(function (l) {
      var step = Math.max(1, Math.ceil(l.length / 24)), pts = [];
      for (var i = 0; i < l.length; i += step) pts.push(l[i]);
      if (pts[pts.length - 1] !== l[l.length - 1]) pts.push(l[l.length - 1]);
      bytes.push(pts.length);
      pts.forEach(function (p) { bytes.push(Math.max(-127, Math.min(127, Math.round(p.x * Q))) & 255, Math.max(-127, Math.min(127, Math.round(p.y * Q))) & 255); });
    });
    return b64(bytes);
  }
  function s8(v) { return v > 127 ? v - 256 : v; }
  function decode(str) {
    try {
      var b = unb64(str), i = 0;
      if (b[i++] !== 1) return null;
      var ck = b[i++], d = (b[i++] << 8) | b[i++], day = (b[i++] << 8) | b[i++], fill = b[i++], n = b[i++], outline = [];
      for (var k = 0; k < n; k++) { var m = b[i++], l = []; for (var j = 0; j < m; j++) l.push({ x: s8(b[i++]) / Q, y: s8(b[i++]) / Q }); outline.push(l); }
      if (i > b.length || !outline.length) return null;
      return { cloud: ck & 15, kind: ck & 16 ? 'bouncer' : 'glider', distance: d, when: new Date(EPOCH + day * 864e5), fill: fill, outline: outline };
    } catch (e) { return null; }
  }
  // the link a phone opens: this page's own address (or ?card=... when the booth runs from a file) plus the card
  function link(card, loc) {
    loc = loc || root.location;
    var base = null;
    try { var q = new root.URLSearchParams(loc.search).get('card'); if (q && /^https:\/\//.test(q)) base = q; } catch (e) { /* old browser */ }
    if (!base) { if (!/^https?:$/.test(loc.protocol)) return null; base = loc.origin + loc.pathname; }
    return base + '#p=' + encode(card);
  }
  function fromHash(hash) { var m = /^#p=([A-Za-z0-9_-]+)$/.exec(hash || ''); return m ? decode(m[1]) : null; }
  var api = { encode: encode, decode: decode, link: link, fromHash: fromHash };
  root.DTF = root.DTF || {}; root.DTF.postcard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
