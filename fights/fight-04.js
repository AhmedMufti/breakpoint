/* Fight 4 (tier 2, bait): their mage HOLDS a huge blast (violet "HOLDING BLAST" tag, unlike fight 2's orange
 * warning circle) and fires it at whoever walks in first. We walk in together and it hits all five of us.
 * Fix: send the tank in first to eat the blast, then go in while it recharges (breakpoint 2, third option).
 * Waiting does not help: the blast is still held when we arrive. Our mage has no blast here. Pace 1.1. */
(function (root) {
  'use strict';
  var sim = root.BP && root.BP.sim || require('../sim.js');
  var aim = function (target) {
    return [{ at: 0.2, unit: 'b-marks', set: { target: target } }, { at: 0.2, unit: 'b-mage', set: { target: target } }];
  };
  var fight = sim.pace({
    id: 'fight-04', tier: 2, name: 'The Bait', seed: 'bp-fight-04', pace: 1.1,
    tells: [{ type: 'hold', unit: 'r-mage' }],
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 360, y: 310, hp: 1450 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 315, y: 252 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 267, y: 360, dmg: 260 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 258, y: 283, dmg: 150, blastR: 0, blastDmg: 0 },
      { id: 'b-support', team: 'blue', role: 'support', x: 222, y: 315, healAmt: 80 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 720, y: 310, hp: 850 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 750, y: 190, hp: 750, dmg: 100 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 860, y: 420 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 830, y: 260, blastDmg: 360, blastR: 145, blastCd: 8, blastDelay: 0.55 },
      { id: 'r-support', team: 'red', role: 'support', x: 920, y: 320, healAmt: 40 }
    ],
    script: [
      { at: 0.2, unit: 'red', set: { mode: 'defend' } },   // they wait on their side with the blast ready
      { at: 0.9, unit: 'blue', set: { mode: 'engage' } },
      { at: 3.7, unit: 'red', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'focus', at: 0.2, unit: 'b-marks', units: ['b-marks', 'b-mage'], label: 'Who do we hit?', default: 0, line: 10, options: [
        { label: 'Nearest', icon: 'nearest', orders: [], code: 'team.focus(nearest)' },
        { label: 'Mage', icon: 'focus-mage', orders: aim('role:mage'), call: 'HIT THEIR MAGE', code: 'team.focus(their.mage)',
          failWhy: 'We could not reach their mage before its blast hit all of us.' },
        { label: 'Healer', icon: 'focus-support', orders: aim('role:support'), call: 'HIT THEIR HEALER', code: 'team.focus(their.healer)',
          failWhy: 'Their healer was not the problem. The blast hit all five of us.' }
      ] },
      { id: 'first', at: 0.9, unit: 'blue', label: 'Who walks in first?', default: 0, line: 16, options: [
        { label: 'All of us', icon: 'go', orders: [], code: 'team.engage()' },
        { label: 'Wait 2s', icon: 'wait', orders: [{ at: 0.9, unit: 'blue', set: { mode: 'hold' } }, { at: 2.9, unit: 'blue', set: { mode: 'engage' } }],
          call: 'WAIT 2 SECONDS', code: 'team.wait(2); team.engage()',
          failWhy: 'Waiting changed nothing: their mage was still holding the blast when we walked in together.' },
        { label: 'Tank first', icon: 'bait', orders: [{ at: 0.9, unit: 'blue', set: { mode: 'hold' } }, { at: 0.9, unit: 'b-tank', set: { mode: 'engage' } },
          { at: 2.6, unit: 'blue', set: { mode: 'engage' } }], call: 'TANK GOES FIRST: BAIT THE BLAST', code: 'tank.engage(); team.wait(2)',
          why: 'Their blast hit only our tank. We went in while it was recharging.', freeze: 'Baited! The blast hit only our tank', freezeUnit: 'b-mage' }
      ] }
    ]
  });
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
