/* Fight 5 (tier 1, regroup): our fighter charges in ALONE, gets swarmed next to their healer, and we lose 4 v 5.
 * One fix: the team groups up on our tank (breakpoint 1, third option), so the fight happens as five on our side,
 * out of their healer's reach. (Cycle 4 cut "Fall back": the fighter could never outrun all five of them, so a
 * "fix" that still lost the fighter felt like a lie.) Played at pace 1.6 so the loss lands before 6 s. */
(function (root) {
  'use strict';
  var sim = root.BP && root.BP.sim || require('../sim.js');
  var fight = sim.pace({
    id: 'fight-05', tier: 1, name: 'The Straggler', seed: 'bp-fight-05', pace: 1.6,
    tells: [{ type: 'alone', unit: 'b-fighter' }],
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 330, y: 330, shieldAmt: 190 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 600, y: 150, hp: 525 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 220, y: 430, dmg: 180 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 230, y: 250, dmg: 115 },
      { id: 'b-support', team: 'blue', role: 'support', x: 150, y: 340, healAmt: 80 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 830, y: 300, hp: 800 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 850, y: 170, hp: 650, dmg: 120 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 990, y: 400, dmg: 135 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 980, y: 230, dmg: 95 },
      { id: 'r-support', team: 'red', role: 'support', x: 1010, y: 320, healAmt: 120, healRange: 420, healCd: 0.8 }
    ],
    script: [
      { at: 0.3, unit: 'red', set: { mode: 'engage', target: 'unit:b-fighter' } },   // all of them jump the lone fighter
      { at: 0.3, unit: 'r-support', set: { mode: 'defend' } },                       // their healer stays home
      { at: 0.3, unit: 'b-fighter', set: { mode: 'engage' } },
      { at: 1.2, unit: 'blue', set: { mode: 'engage' } }                              // the rest of us arrive late
    ],
    decisions: [
      { id: 'spot', at: 0.5, unit: 'blue', label: 'Where do we fight?', default: 0, line: 9, options: [
        { label: 'Push in', icon: 'go', orders: [], code: 'team.push()' },
        { label: 'Back off', icon: 'team-back', orders: [{ at: 0.5, unit: 'blue', set: { mode: 'retreat', for: 1.2 } }], call: 'EVERYONE BACK OFF', code: 'team.backOff()',
          failWhy: 'Our fighter was still too far ahead. Backing off left it alone again.' },
        { label: 'Group up', icon: 'group', orders: [{ at: 0.5, unit: 'blue', set: { target: 'guard:b-tank' } }], call: 'GROUP UP ON OUR TANK', code: 'team.regroup(on: tank)',
          why: 'We fought as five on our side, out of reach of their healer.', freeze: 'Back together: five of us, on our side' }
      ] },
      { id: 'fighter', at: 1.0, unit: 'b-fighter', label: 'What does our fighter do?', default: 0, line: 15, options: [
        { label: 'Charge', icon: 'fight', orders: [], code: 'fighter.charge()' },
        { label: 'Hit tank', icon: 'focus-tank', orders: [{ at: 1.0, unit: 'b-fighter', set: { target: 'role:tank' } }], call: 'FIGHTER: HIT THEIR TANK',
          code: 'fighter.aim(their.tank)', failWhy: 'Still alone: our fighter went down, and four of us lost to five.' },
        { label: 'Hit healer', icon: 'focus-support', orders: [{ at: 1.0, unit: 'b-fighter', set: { target: 'role:support' } }], call: 'FIGHTER: HIT THEIR HEALER', code: 'fighter.aim(their.healer)',
          failWhy: 'Alone, our fighter died before it reached their healer.' }
      ] }
    ]
  });
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
