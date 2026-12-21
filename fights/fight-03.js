/* Fight 3 (tier 3, peel): their fighter flanks over the top and dives our marksman (watch its red aim line).
 * Two fixes, both peels at breakpoint 2: the tank hits their diver (third option) or guards our marksman (fourth).
 * Played at pace 1.2. */
(function (root) {
  'use strict';
  var sim = root.BP && root.BP.sim || require('../sim.js');
  var fight = sim.pace({
    id: 'fight-03', tier: 3, name: 'The Dive', seed: 'bp-fight-03', pace: 1.2,
    tells: [{ type: 'aim', unit: 'r-fighter' }],
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 389, y: 316, hp: 950, shieldAmt: 210 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 378, y: 492, dmg: 140 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 224, y: 162, hp: 350, dmg: 240 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 257, y: 448 },
      { id: 'b-support', team: 'blue', role: 'support', x: 180, y: 360, healAmt: 60 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 812, y: 407, hp: 850 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 768, y: 40, hp: 875, dmg: 220, speed: 205 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 955, y: 495 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 944, y: 341 },
      { id: 'r-support', team: 'red', role: 'support', x: 1021, y: 407, healAmt: 60 }
    ],
    script: [
      { at: 0.4, unit: 'red', set: { mode: 'engage' } },
      { at: 0.4, unit: 'r-fighter', set: { target: 'role:marksman' } },
      { at: 0.6, unit: 'blue', set: { mode: 'engage' } },
      { at: 0.6, unit: 'b-fighter', set: { target: 'role:tank' } }
    ],
    decisions: [
      { id: 'marks', at: 0.8, unit: 'b-marks', label: 'What does our marksman do?', default: 0, line: 9, options: [
        { label: 'Stay', icon: 'fight', orders: [], code: 'marksman.stay()' },
        { label: 'Back off', icon: 'back', orders: [{ at: 0.8, unit: 'b-marks', set: { mode: 'retreat', for: 1.0 } }], call: 'MARKSMAN: BACK OFF', code: 'marksman.backOff()',
          failWhy: 'Their diver is faster. It chased our marksman down anyway.' },
        { label: 'Hit mage', icon: 'focus-mage', orders: [{ at: 0.8, unit: 'b-marks', set: { target: 'role:mage' } }], call: 'MARKSMAN: HIT THEIR MAGE', code: 'marksman.aim(their.mage)',
          failWhy: 'Walking toward their mage put our marksman in the diver\'s path.' }
      ] },
      { id: 'tank', at: 1.5, unit: 'b-tank', label: 'What does our tank do?', default: 0, line: 15, options: [
        { label: 'Push in', icon: 'fight', orders: [], code: 'tank.engage()' },
        { label: 'Hit healer', icon: 'focus-support', orders: [{ at: 1.5, unit: 'b-tank', set: { target: 'role:support' } }], call: 'TANK: HIT THEIR HEALER', code: 'tank.aim(their.healer)',
          failWhy: 'Nobody stopped the diver. It still killed our marksman.' },
        { label: 'Hit diver', icon: 'focus-fighter', orders: [{ at: 1.5, unit: 'b-tank', set: { target: 'role:fighter' } }], call: 'TANK: HIT THEIR DIVER',
          code: 'tank.aim(their.diver)', why: 'Our tank turned on their diver and wore it down before it finished our marksman.', freezeUnit: 'b-marks' },
        { label: 'Guard', icon: 'guard', orders: [{ at: 1.5, unit: 'b-tank', set: { target: 'guard:b-marks' } }], call: 'TANK: GUARD OUR MARKSMAN', code: 'tank.guard(marksman)',
          why: 'The tank peeled the diver off our marksman, and the marksman won the fight.', freezeUnit: 'b-marks' }
      ] },
      { id: 'team', at: 2.5, unit: 'blue', label: 'What does the team do?', default: 0, line: 23, options: [
        { label: 'Fight on', icon: 'fight', orders: [], code: 'team.fight()' },
        { label: 'Hit healer', icon: 'focus-support', orders: [{ at: 2.5, unit: 'blue', set: { target: 'role:support' } }], call: 'TEAM: HIT THEIR HEALER', code: 'team.aim(their.healer)',
          failWhy: 'The diver killed our marksman before we reached their healer.' },
        { label: 'Back off', icon: 'back', orders: [{ at: 2.5, unit: 'blue', set: { mode: 'retreat', for: 1.0 } }], call: 'TEAM: BACK OFF', code: 'team.backOff()',
          failWhy: 'Backing off did not shake the diver off our marksman.' }
      ] }
    ]
  });
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
