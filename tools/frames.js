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
until(() => g.state === 'intro' && g.fc.t > 3.5); save('01-loss-midfight');
until(() => g.state === 'crash'); h.step(700); save('02-loss-banner');
until(() => g.state === 'debug'); h.step(400); save('03-paused-instruction');
const d = g.fc.fight.decisions[0];
const bp = R.diamondPos(d); h.tap(bp.x, bp.y); h.step(300); save('04-tiles-question');
const lose = d.options.findIndex(o => o.label === 'Tank');
g.tapTile(lose); h.step(300); save('05-run-ready');
g.tapRun();
until(() => g.state === 'failed'); h.step(300); save('06-tests-failed');
until(() => g.state === 'debug'); h.step(300); save('07-after-fail-guidance');
g.tapBreakpoint(0); h.step(200); save('08-tiles-tried');
g.tapTile(d.options.findIndex(o => o.label === 'Healer')); h.step(100);
g.tapRun();
until(() => g.state === 'replay' && g.fc.t >= d.at + 0.6); save('09-slowmo-ghost');
until(() => g.state === 'replay' && g.fc.t >= 5.5); save('10-replay-late-ghost');
until(() => g.state === 'passed'); h.step(900); save('11-build-passed-why');
until(() => g.state === 'intro' && g.fc.fight.id === 'fight-02'); until(() => g.fc.t >= 2.6); save('12-fight2-blast-warning');
until(() => g.state === 'debug');
g.tapBreakpoint(1); h.step(200); save('13-fight2-tiles');
g.tapTile(1); g.tapRun(); until(() => g.state === 'passed');
until(() => g.state === 'intro' && g.fc.fight.id === 'fight-03'); until(() => g.fc.t >= 2.2); save('14-fight3-dive-tell');
until(() => g.state === 'debug'); g.tapBreakpoint(1); h.step(200); save('15-fight3-tiles');
console.log(JSON.stringify({ state: g.state, errors: h.errors.slice(0, 3) }));
