#!/usr/bin/env node
/* Renders the key BREAKPOINT moments to PNG without a browser.
 * Usage: node breakpoint/tools/frames.js [outDir=/tmp/bp-frames] */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./harness.js');
const out = process.argv[2] || '/tmp/bp-frames';
fs.mkdirSync(out, { recursive: true });
const h = load();
const save = name => { h.shot(path.join(out, name + '.png')); console.log('wrote', path.join(out, name + '.png')); };
const until = (pred, maxMs) => { for (let t = 0; t < (maxMs || 30000) && !pred(); t += 16) h.step(16); };
const g = h.game;

// attract: the bot fixing fight 1 behind the title
until(() => g.attract && g.attract.state === 'debug' && g.attract.tilesFor >= 0); h.step(500); save('00-attract-bot-tiles');
until(() => g.attract && g.attract.state === 'call'); h.step(300); save('01-attract-call');
h.tap(960, 500);                                   // any tap starts
until(() => g.state === 'intro' && g.fc.t > 2.4); save('02-loss-clue');
until(() => g.state === 'crash'); h.step(700); save('03-crash-banner');
until(() => g.state === 'debug'); h.step(400); save('04-paused');
// today's draw decides the fights, so pick a losing and a winning edit from the solver
const lose = g.fc.sol.edits.find(e => !e.win), win1 = g.fc.sol.wins[0];
g.tapBreakpoint(lose.decisionIndex); h.step(300); save('05-tiles-clear-of-units');
g.tapTile(lose.option); h.step(200); g.tapRun();
h.step(250); save('06-the-call-flash');
until(() => g.state === 'failed'); h.step(900); save('07-tests-failed-reason');
until(() => g.state === 'debug'); h.step(300); save('08-after-fail-same-diamond');
g.tapBreakpoint(win1.decisionIndex); g.tapTile(win1.option); g.tapRun();
until(() => g.state === 'replay' && g.fc.freezeT > 0); h.step(160); save('09-freeze-caption');
until(() => g.state === 'passed'); h.step(1200); save('10-result-card');
h.step(400); g.pointerDown({ x: 960, y: 540 });     // tap to continue
until(() => g.state === 'intro' && g.fc.t > 2.6); save('11-fight2-tell');
const win2 = () => g.fc.sol.wins[0];
until(() => g.state === 'debug'); g.tapBreakpoint(win2().decisionIndex); h.step(200); save('12-fight2-tiles');
g.tapTile(win2().option); g.tapRun();
until(() => g.state === 'replay' && g.fc.freezeT > 0); h.step(160); save('13-fight2-freeze');
until(() => g.state === 'passed'); h.step(1500); save('14-fight2-card');
until(() => g.state === 'results'); h.step(200); save('15-results-initials');
['B', 'U', 'G'].forEach(k => g.key(k)); g.key('Enter'); h.step(300); save('16-leaderboard');
g.key('O', true); h.step(100); save('17-operator-pin');
'0909'.split('').forEach(k => g.key(k)); g.key('Enter'); h.step(100); save('18-operator-menu');
g.key('Escape');
// fight 3's tells and tile placement, from a fresh 3-fight game
const f3 = h.BP.fights.find(f => f.id === 'fight-03');
const g3 = h.BP.createGame({ fights: [f3], sessionFights: 1 });
g3.startSession(); for (let i = 0; i < 400 && g3.fc.t < 2.2; i++) g3.update(1 / 60);
h.BP.render.draw(h.win.document.getElementById('game').getContext('2d'), Object.assign(g3.view(), { scale: 1 })); save('19-fight3-dive-tell');
for (let i = 0; i < 2000 && g3.state !== 'debug'; i++) g3.update(1 / 30);
g3.tapBreakpoint(1); g3.update(0.2);
h.BP.render.draw(h.win.document.getElementById('game').getContext('2d'), Object.assign(g3.view(), { scale: 1 })); save('20-fight3-tiles');
console.log(JSON.stringify({ state: g.state, errors: h.errors.slice(0, 3) }));
