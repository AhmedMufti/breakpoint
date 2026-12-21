/* Fight 2 (tier 2): the red mage has a big blast ready where we walk in. Fix: wait it out. */
(function (root) {
  'use strict';
  var fight = {
    id: 'fight-02', tier: 2, name: 'The Trap', seed: 'bp-fight-02',
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 380, y: 310 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 360, y: 230 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 270, y: 380 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 270, y: 250 },
      { id: 'b-support', team: 'blue', role: 'support', x: 210, y: 315 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 820, y: 310 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 840, y: 230 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 930, y: 380 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 930, y: 250, blastDmg: 260, blastR: 125 },
      { id: 'r-support', team: 'red', role: 'support', x: 990, y: 315 }
    ],
    script: [
      { at: 1.7, unit: 'r-mage', set: { cast: { x: 560, y: 300 } } },
      { at: 2.6, unit: 'red', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'go', at: 1.0, unit: 'blue', label: 'When do we go?', default: 0, options: [
        { label: 'Go now', icon: 'go', orders: [{ at: 1.0, unit: 'blue', set: { mode: 'engage' } }] },
        { label: 'Wait 1s', icon: 'wait', orders: [{ at: 2.0, unit: 'blue', set: { mode: 'engage' } }] },
        { label: 'Wait 2s', icon: 'wait', orders: [{ at: 3.0, unit: 'blue', set: { mode: 'engage' } }] }
      ] },
      { id: 'focus', at: 2.0, unit: 'b-marks', label: 'Marksman aims at?', default: 0, options: [
        { label: 'Nearest', icon: 'nearest', orders: [] },
        { label: 'Mage', icon: 'focus-mage', orders: [{ at: 2.0, unit: 'b-marks', set: { target: 'role:mage' } }] },
        { label: 'Lowest', icon: 'lowest', orders: [{ at: 2.0, unit: 'b-marks', set: { target: 'lowest' } }] }
      ] },
      { id: 'hold', at: 3.4, unit: 'blue', label: 'Keep fighting?', default: 0, options: [
        { label: 'Fight on', icon: 'fight', orders: [] },
        { label: 'Back off', icon: 'back', orders: [{ at: 3.4, unit: 'blue', set: { mode: 'retreat', for: 1.2 } }] }
      ] }
    ]
  };
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
