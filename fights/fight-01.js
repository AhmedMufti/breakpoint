/* Fight 1 (tier 1): their healer keeps the front line alive. Fix: focus the healer. */
(function (root) {
  'use strict';
  var fight = {
    id: 'fight-01', tier: 1, name: 'The Healer', seed: 'bp-fight-01',
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 330, y: 310 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 300, y: 190 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 190, y: 430 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 200, y: 230 },
      { id: 'b-support', team: 'blue', role: 'support', x: 120, y: 320, healAmt: 50 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 870, y: 310 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 900, y: 190 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 1010, y: 430 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 1000, y: 230 },
      { id: 'r-support', team: 'red', role: 'support', x: 700, y: 90, healAmt: 200, healRange: 650, hp: 200 }
    ],
    script: [
      { at: 0.3, unit: 'red', set: { mode: 'engage' } },
      { at: 0.3, unit: 'r-support', set: { mode: 'hold' } },
      { at: 0.3, unit: 'blue', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'focus', at: 1.2, unit: 'b-marks', units: ['b-marks', 'b-mage'], label: 'Who do we hit?', default: 0, options: [
        { label: 'Nearest', icon: 'nearest', orders: [{ at: 1.2, unit: 'b-marks', set: { target: 'nearest' } }, { at: 1.2, unit: 'b-mage', set: { target: 'nearest' } }] },
        { label: 'Healer', icon: 'focus-support', orders: [{ at: 1.2, unit: 'b-marks', set: { target: 'role:support' } }, { at: 1.2, unit: 'b-mage', set: { target: 'role:support' } }] },
        { label: 'Tank', icon: 'focus-tank', orders: [{ at: 1.2, unit: 'b-marks', set: { target: 'role:tank' } }, { at: 1.2, unit: 'b-mage', set: { target: 'role:tank' } }] }
      ] },
      { id: 'hold', at: 3.0, unit: 'blue', label: 'Keep fighting?', default: 0, options: [
        { label: 'Fight on', icon: 'fight', orders: [] },
        { label: 'Back off', icon: 'back', orders: [{ at: 3.0, unit: 'blue', set: { mode: 'retreat', for: 1.5 } }] }
      ] }
    ]
  };
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
