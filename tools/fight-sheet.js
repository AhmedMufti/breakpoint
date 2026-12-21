#!/usr/bin/env node
/* Contact sheet per fight: the loss tell (default timeline), the paused tiles at the fix's breakpoint, the freeze
 * on the payoff and the result card. Usage: node breakpoint/tools/fight-sheet.js [outDir=/tmp/bp-sheet] [fightId ...] */
'use strict';
const fs = require('fs'), path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { load } = require('./harness.js');
const out = process.argv[2] || '/tmp/bp-sheet', only = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
const h = load(), BP = h.BP, ctx = h.win.document.getElementById('game').getContext('2d');
const draw = g => BP.render.draw(ctx, Object.assign(g.view(), { scale: 1 }));
const TELL_AT = { 'fight-01': 1.6, 'fight-02': 2.6, 'fight-03': 1.9, 'fight-04': 1.6, 'fight-05': 0.8, 'fight-06': 2.1 };
(async () => {
  for (const f of BP.fights.filter(x => !only.length || only.includes(x.id))) {
    const shots = [];
    const snap = async name => { const p = path.join(out, f.id + '-' + name + '.png'); draw(g); h.shot(p); shots.push(p); };
    const sol = BP.solver.solve(f);
    for (const [wi, w] of sol.wins.entries()) {
      var g = BP.createGame({ fights: [f], sessionFights: 1, store: BP.booth.memoryStore() });
      g.startSession();
      if (wi === 0) { while (g.fc.t < (TELL_AT[f.id] || 2)) g.update(1 / 60); await snap('1-loss-tell'); }
      for (let i = 0; i < 3000 && g.state !== 'debug'; i++) g.update(1 / 30);
      g.tapBreakpoint(w.decisionIndex); for (let i = 0; i < 12; i++) g.update(1 / 60); await snap((wi + 2) + 'a-tiles-fix' + (wi + 1));
      g.tapTile(w.option); g.tapRun();
      for (let i = 0; i < 3000 && !(g.state === 'replay' && g.fc.freezeT > 0); i++) g.update(1 / 60);
      for (let i = 0; i < 9; i++) g.update(1 / 60); await snap((wi + 2) + 'b-freeze-fix' + (wi + 1));
      for (let i = 0; i < 3000 && g.state !== 'passed'; i++) g.update(1 / 60);
      for (let i = 0; i < 80; i++) g.update(1 / 60); await snap((wi + 2) + 'c-card-fix' + (wi + 1));
    }
    // contact sheet: shots at 1/3 scale, one row
    const W = 640, H = 360, sheet = createCanvas(W * shots.length, H), sc = sheet.getContext('2d');
    for (const [i, p] of shots.entries()) sc.drawImage(await loadImage(p), i * W, 0, W, H);
    const sp = path.join(out, f.id + '-sheet.png'); fs.writeFileSync(sp, sheet.toBuffer('image/png')); console.log('wrote', sp);
  }
  if (h.errors.length) { console.error(h.errors.slice(0, 3).join('\n')); process.exit(1); }
})();
