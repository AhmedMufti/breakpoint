/* Fight 3 (tier 3): their fighter dives our marksman and the fight falls apart. Several plausible fixes, few real ones. */
(function (root) {
  'use strict';
  var fight = {
    id: 'fight-03', tier: 3, name: 'The Dive', seed: 'bp-fight-03',
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 380, y: 300, hp: 985 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 370, y: 410 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 250, y: 200, hp: 345 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 260, y: 390 },
      { id: 'b-support', team: 'blue', role: 'support', x: 190, y: 300, healAmt: 35 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 820, y: 300, hp: 975 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 830, y: 190, hp: 705, dmg: 165, speed: 175 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 950, y: 410 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 940, y: 220 },
      { id: 'r-support', team: 'red', role: 'support', x: 1010, y: 300, healAmt: 55 }
    ],
    script: [
      { at: 0.4, unit: 'red', set: { mode: 'engage' } },
      { at: 0.4, unit: 'r-fighter', set: { target: 'role:marksman' } },
      { at: 0.6, unit: 'blue', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'tank', at: 1.4, unit: 'b-tank', label: 'Tank does?', default: 0, options: [
        { label: 'Push in', icon: 'fight', orders: [] },
        { label: 'Guard', icon: 'guard', orders: [{ at: 1.4, unit: 'b-tank', set: { target: 'guard:b-marks' } }] },
        { label: 'Healer', icon: 'focus-support', orders: [{ at: 1.4, unit: 'b-tank', set: { target: 'role:support' } }] }
      ] },
      { id: 'marks', at: 2.3, unit: 'b-marks', label: 'Marksman does?', default: 0, options: [
        { label: 'Stay', icon: 'fight', orders: [] },
        { label: 'Back off', icon: 'back', orders: [{ at: 2.3, unit: 'b-marks', set: { mode: 'retreat', for: 1.0 } }] },
        { label: 'Mage', icon: 'focus-mage', orders: [{ at: 2.3, unit: 'b-marks', set: { target: 'role:mage' } }] }
      ] },
      { id: 'team', at: 3.2, unit: 'blue', label: 'Team does?', default: 0, options: [
        { label: 'Fight on', icon: 'fight', orders: [] },
        { label: 'Back off', icon: 'back', orders: [{ at: 3.2, unit: 'blue', set: { mode: 'retreat', for: 1.0 } }] },
        { label: 'Mage', icon: 'focus-mage', orders: [{ at: 3.2, unit: 'blue', set: { target: 'role:mage' } }] }
      ] }
    ]
  };
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
