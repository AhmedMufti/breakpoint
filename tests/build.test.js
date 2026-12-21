'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { load } = require('../tools/harness.js');

test('single-file build: one HTML file with everything inlined that boots and plays in jsdom', () => {
  const { build } = require('../tools/build-single.js');
  const r = build();
  const html = require('fs').readFileSync(r.file, 'utf8');
  assert.ok(!/<script src=/.test(html) && !/<link rel="stylesheet"/.test(html), 'no external files');
  const h = load({ file: r.file });
  assert.ok(h.BP.game, 'the game booted');
  h.tap(960, 500);
  for (let i = 0; i < 2000 && h.game.state !== 'debug'; i++) h.step(16);
  assert.strictEqual(h.game.state, 'debug');
  assert.deepStrictEqual(h.errors, []);
  assert.strictEqual(path.basename(r.file), 'breakpoint.html');
});
