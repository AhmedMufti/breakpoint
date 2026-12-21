/* Fight 2 (tier 2, timing): their mage marks a big blast circle where we walk in.
 * Fix: wait 1 s so the blast lands on empty ground (breakpoint 2, second option). */
(function (root) {
  'use strict';
  var go = function (at) { return [{ at: at, unit: 'blue', set: { mode: 'engage' } }]; };
  var fight = {
    id: 'fight-02', tier: 2, name: 'The Trap', seed: 'bp-fight-02',
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 388, y: 311 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 366, y: 223, dmg: 140 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 267, y: 388, dmg: 200 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 267, y: 245 },
      { id: 'b-support', team: 'blue', role: 'support', x: 201, y: 317, healAmt: 65 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 812, y: 311, hp: 725 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 834, y: 223, hp: 600 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 933, y: 388, dmg: 150 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 933, y: 245, blastDmg: 340, blastR: 155, blastDelay: 0.9 },
      { id: 'r-support', team: 'red', role: 'support', x: 999, y: 317, healAmt: 55 }
    ],
    script: [
      { at: 2.2, unit: 'r-mage', set: { cast: { x: 540, y: 300 } } },
      { at: 3.0, unit: 'red', set: { mode: 'engage' } }
    ],
    decisions: [
      { id: 'focus', at: 0.8, unit: 'b-marks', label: 'Marksman aims at?', default: 0, line: 9, options: [
        { label: 'Nearest', icon: 'nearest', orders: [], code: 'marksman.aim(nearest)' },
        { label: 'Mage', icon: 'focus-mage', orders: [{ at: 0.8, unit: 'b-marks', set: { target: 'role:mage' } }], call: 'MARKSMAN: HIT THEIR MAGE', code: 'marksman.aim(their.mage)',
          failWhy: 'Their mage had already cast. We walked into the blast.' },
        { label: 'Healer', icon: 'focus-support', orders: [{ at: 0.8, unit: 'b-marks', set: { target: 'role:support' } }], call: 'MARKSMAN: HIT THEIR HEALER', code: 'marksman.aim(their.healer)',
          failWhy: 'Aiming elsewhere cannot dodge a blast. It hit four of us.' }
      ] },
      { id: 'go', at: 2.0, unit: 'blue', label: 'When do we go in?', default: 0, line: 15, options: [
        { label: 'Go now', icon: 'go', orders: go(2.0), code: 'team.engage(at: 2.0)' },
        { label: 'Wait 1s', icon: 'wait', orders: go(3.0), call: 'WAIT 1 SECOND, THEN GO', code: 'team.wait(1); team.engage()',
          why: 'Their blast hit empty ground, then we fought them while it recharged.' },
        { label: 'Wait 3s', icon: 'wait', orders: go(5.0), call: 'WAIT 3 SECONDS', code: 'team.wait(3); team.engage()',
          failWhy: 'We waited too long: their blast was ready again and hit us all.' }
      ] },
      { id: 'hold', at: 4.0, unit: 'blue', label: 'Keep fighting?', default: 0, line: 22, options: [
        { label: 'Fight on', icon: 'fight', orders: [], code: 'team.fight()' },
        { label: 'Back off', icon: 'back', orders: [{ at: 4.0, unit: 'blue', set: { mode: 'retreat', for: 1.2 } }], call: 'BACK OFF', code: 'team.backOff(1.2)',
          failWhy: 'Too late: the blast had already hit four of us.' }
      ] }
    ]
  };
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
