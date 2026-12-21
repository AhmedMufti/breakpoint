#!/usr/bin/env node
/* Authoring gate: node breakpoint/tools/verify-fights.js
 * Brute-forces every single-decision edit of every fight. Fails (exit 1) if: a default timeline wins or
 * loses narrowly; a fight has 0 or more than 3 winning edits; a win is narrow (< 3 alive and < 30% HP) or
 * has no "why" line or no payoff moment to freeze on; a loss is narrow or has no "failWhy" line; two options of one decision play out identically;
 * an option has no code line for the BUILD PASSED diff; the default crash is too slow (tier 1 < 6 s, tiers 2-3 <= 7.5 s); or the
 * first breakpoint's first option wins in more than one fight; one spot fixes more than 2 fights; a tier has < 2 fights;
 * or fewer than 2 fights have exactly 2 fixes. Prints a summary table at the end. */
'use strict';
const fights = require('../fights/index.js');
const solver = require('../solver.js');
const pct = x => (x * 100).toFixed(0).padStart(3) + '%';
const g = solver.gates(fights);
const rows = [];
for (const [i, f] of fights.entries()) {
  const s = g.solutions[i];
  console.log(`\n${f.id} (tier ${f.tier}) "${f.name}"  default: ${s.base.reason} at ${s.base.endT.toFixed(2)}s, red keeps ${s.base.margin.redAlive}/5 alive, ${pct(s.base.margin.redHp)} HP`);
  console.log('  edit'.padEnd(34) + 'result'.padEnd(10) + 'ends'.padEnd(8) + 'alive'.padEnd(8) + 'winner HP');
  for (const e of s.edits) {
    const alive = e.win ? e.margin.blueAlive : e.margin.redAlive;
    const hp = e.win ? e.margin.blueHp : e.margin.redHp;
    console.log(('  ' + e.decision + ' @' + e.at.toFixed(1) + 's -> ' + e.label).padEnd(34) + (e.win ? 'WIN' : 'lose').padEnd(10) +
      (e.endT.toFixed(2) + 's').padEnd(8) + (alive + '/5').padEnd(8) + pct(hp) + (e.freeze ? '   freeze @' + e.freeze.t.toFixed(1) + 's "' + e.freeze.caption + '"' : ''));
  }
  console.log(`  => ${s.wins.length} winning edit(s) of ${s.edits.length}: ${s.ok ? 'OK' : 'FAIL - ' + s.problems.join('; ')}`);
  for (const w of s.wins) rows.push([f.id + '   ' + f.tier, s.edits.length, s.wins.length, `bp ${w.decisionIndex + 1}, option ${w.option + 1} (${w.label})`,
    `${w.margin.blueAlive}/5 alive, ${pct(w.margin.blueHp).trim()} HP`]);
}
console.log('\nfight     tier  edits  wins  winning edit position          margin');
for (const r of rows) console.log(r[0].padEnd(16) + String(r[1]).padEnd(7) + String(r[2]).padEnd(6) + r[3].padEnd(31) + r[4]);
if (g.ok) console.log(`\nAll ${fights.length} fights verified; cross-fight gates pass.`);
else { console.log('\nFAILED:'); g.problems.forEach(p => console.log('  - ' + p)); }
process.exit(g.ok ? 0 : 1);
