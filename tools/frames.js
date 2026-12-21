#!/usr/bin/env node
/* Renders the key BREAKPOINT moments to PNG without a browser.
 * Usage: node breakpoint/tools/frames.js [outDir=/tmp/bp-frames] */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./harness.js');
const out = process.argv[2] || '/tmp/bp-frames';
fs.mkdirSync(out, { recursive: true });
const h = load();
const R = h.BP.render;
const save = name => { h.shot(path.join(out, name + '.png')); console.log('wrote', path.join(out, name + '.png')); };
const until = (pred, maxMs) => { for (let t = 0; t < (maxMs || 20000) && !pred(); t += 16) h.step(16); };

h.step(1500); save('00-title');
const g = h.game;
h.tap(960, 700);                                  // any tap starts
until(() => g.state === 'crash'); h.step(700); save('01-loss-banner');
until(() => g.state === 'debug'); h.step(400); save('02-debugger-breakpoints');
const d = g.fc.fight.decisions[0];
const bp = R.diamondPos(d); h.tap(bp.x, bp.y); h.step(300); save('03-option-tiles');
const healer = d.options.findIndex(o => o.label === 'Healer');
g.tapTile(healer); h.step(200);
h.tap(R.L.run.x + 100, R.L.run.y + 100);
until(() => g.state === 'replay' && g.fc.t >= d.at + 0.5); save('04-slowmo-replay-ghost');
until(() => g.state === 'passed'); h.step(500); save('05-build-passed');
console.log(JSON.stringify({ state: g.state, errors: h.errors.slice(0, 3) }));
