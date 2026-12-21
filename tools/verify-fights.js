#!/usr/bin/env node
/* Authoring gate: node breakpoint/tools/verify-fights.js
 * Brute-forces every single-decision edit of every fight. Fails (exit 1) if a default timeline wins,
 * or a fight has 0 or more than 3 winning edits. Prints duration and margin so fights feel fair. */
'use strict';
const fights = require('../fights/index.js');
const solver = require('../solver.js');
const pct = x => (x * 100).toFixed(0).padStart(3) + '%';
let bad = 0;
for (const f of fights) {
  const s = solver.solve(f);
  console.log(`\n${f.id} (tier ${f.tier}) "${f.name}"  default: ${s.base.reason} at ${s.base.endT.toFixed(2)}s, red keeps ${s.base.margin.redAlive}/5 alive, ${pct(s.base.margin.redHp)} HP`);
  console.log('  edit'.padEnd(34) + 'result'.padEnd(10) + 'ends'.padEnd(8) + 'alive'.padEnd(8) + 'winner HP');
  for (const e of s.edits) {
    const alive = e.win ? e.margin.blueAlive : e.margin.redAlive;
    const hp = e.win ? e.margin.blueHp : e.margin.redHp;
    console.log(('  ' + e.decision + ' @' + e.at.toFixed(1) + 's -> ' + e.label).padEnd(34) + (e.win ? 'WIN' : 'lose').padEnd(10) +
      (e.endT.toFixed(2) + 's').padEnd(8) + (alive + '/5').padEnd(8) + pct(hp));
  }
  console.log(`  => ${s.wins.length} winning edit(s) of ${s.edits.length}: ${s.ok ? 'OK' : 'FAIL - ' + s.problems.join('; ')}`);
  if (!s.ok) bad++;
}
console.log(bad ? `\n${bad} fight(s) failed verification.` : `\nAll ${fights.length} fights verified.`);
process.exit(bad ? 1 : 0);
