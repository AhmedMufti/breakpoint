/* Fight 1 (tier 1, intro): their healer keeps the front line alive (watch the big +heal numbers).
 * Fix: focus the healer (breakpoint 1, third option). Played at pace 1.5 so the loss lands before 6 s.
 * Each decision has a code line (`line`) and each option the code it puts there, shown as a diff on BUILD PASSED. */
(function (root) {
  'use strict';
  var sim = root.BP && root.BP.sim || require('../sim.js');
  var aim = function (target) {
    return [{ at: 1.2, unit: 'b-marks', set: { target: target } }, { at: 1.2, unit: 'b-mage', set: { target: target } }];
  };
  var fight = sim.pace({
    id: 'fight-01', tier: 1, name: 'The Healer', seed: 'bp-fight-01', pace: 1.5,
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 330, y: 310 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 300, y: 190 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 190, y: 430 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 200, y: 230 },
      { id: 'b-support', team: 'blue', role: 'support', x: 120, y: 320, healAmt: 70 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 870, y: 310, hp: 700 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 900, y: 190, hp: 400, dmg: 115 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 1010, y: 430, dmg: 125 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 1000, y: 230 },
      { id: 'r-support', team: 'red', role: 'support', x: 650, y: 90, healAmt: 300, healCd: 0.8, healRange: 650, hp: 140 }
    ],
    script: [
      { at: 0.3, unit: 'red', set: { mode: 'engage' } },
      { at: 0.3, unit: 'r-support', set: { mode: 'hold' } },
      { at: 0.3, unit: 'blue', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'focus', at: 1.2, unit: 'b-marks', units: ['b-marks', 'b-mage'], label: 'Who do we hit?', default: 0, line: 12, options: [
        { label: 'Nearest', icon: 'nearest', orders: aim('nearest'), code: 'team.focus(nearest)' },
        { label: 'Tank', icon: 'focus-tank', orders: aim('role:tank'), call: 'HIT THEIR TANK', code: 'team.focus(their.tank)',
          failWhy: 'Their healer kept healing while we lost our tank.' },
        { label: 'Healer', icon: 'focus-support', orders: aim('role:support'), call: 'HIT THEIR HEALER', code: 'team.focus(their.healer)',
          why: 'Their healer went down first, so nobody kept their front line alive.' }
      ] },
      { id: 'hold', at: 3.0, unit: 'blue', label: 'Keep fighting?', default: 0, line: 19, options: [
        { label: 'Fight on', icon: 'fight', orders: [], code: 'team.fight()' },
        { label: 'Back off', icon: 'back', orders: [{ at: 3.0, unit: 'blue', set: { mode: 'retreat', for: 1.5 } }], call: 'BACK OFF', code: 'team.backOff(1.5)',
          failWhy: 'Backing off gave their healer time to top them up.' }
      ] }
    ]
  });
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
