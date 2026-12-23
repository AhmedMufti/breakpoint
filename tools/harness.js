/* Headless harness: loads index.html in jsdom with a real 2D canvas (@napi-rs/canvas)
 * and a fake clock, so tests and the frame tool can drive the actual game and save PNGs. */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
for (const w of [600, 700]) GlobalFonts.registerFromPath(require('path').join(__dirname, '..', 'assets', 'fonts', 'fredoka-latin-' + w + '-normal.woff2'), 'Fredoka');

function load(opts) {
  opts = opts || {};
  const root = path.join(__dirname, '..');
  const W = opts.w || 1920, H = opts.h || 1080;
  let html = fs.readFileSync(opts.file || path.join(root, 'index.html'), 'utf8');   // opts.file: e.g. the single-file build
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => '<script>' + fs.readFileSync(path.join(root, src), 'utf8') + '</script>');
  let raf = [], now = 1000; const errors = [];
  const backing = new WeakMap();
  const back = el => {
    let b = backing.get(el); const w = el.width || 300, h = el.height || 150;
    if (!b || b.width !== w || b.height !== h) { b = createCanvas(w, h); backing.set(el, b); }
    return b;
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: opts.url || 'http://localhost/drawn-to-fly/index.html',
    beforeParse(win) {
      win.requestAnimationFrame = cb => { raf.push(cb); return raf.length; };
      win.performance.now = () => now;
      win.innerWidth = W; win.innerHeight = H; win.devicePixelRatio = 1;
      win.HTMLCanvasElement.prototype.getContext = function () {
        const el = this;
        return new Proxy({}, {
          get(_, prop) { const c = back(el).getContext('2d'); const v = c[prop]; return typeof v === 'function' ? (...a) => v.apply(c, a) : v; },
          set(_, prop, v) { back(el).getContext('2d')[prop] = v; return true; }
        });
      };
      win.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H });
      win.addEventListener('error', e => errors.push(e.error ? e.error.stack : e.message));
    } });
  const win = dom.window;
  function step(ms) {
    for (let t = 0; t < ms; t += 16) { now += 16; const q = raf; raf = []; for (const cb of q) { try { cb(now); } catch (e) { errors.push(e.stack); } } }
  }
  function shot(file) { fs.writeFileSync(file, back(win.document.getElementById('game')).toBuffer('image/png')); }
  function jpeg() { return back(win.document.getElementById('game')).toBuffer('image/jpeg', 92); }
  function tap(x, y) { win.document.getElementById('game').dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: x * W / 1920, clientY: y * H / 1080 })); }
  if (!win.DTF.game) win.DTF.boot();
  step(32);
  return { win, DTF: win.DTF, get game() { return win.DTF.game; }, step, shot, jpeg, tap, errors };
}
module.exports = { load };
