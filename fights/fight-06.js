/* Fight 6 (tier 3, save): our healer has one big shield. It goes on whoever is hit first (our tank, 2.0 s), so
 * when their hidden fighter dives our mage there is nothing left. Two fixes: save the shield for our mage
 * (breakpoint 1, second option), or pull our mage back when the dive starts (breakpoint 3, second option). Pace 1.25. */
(function (root) {
  'use strict';
  var sim = root.BP && root.BP.sim || require('../sim.js');
  var fight = sim.pace({
    id: 'fight-06', tier: 3, name: 'The Save', seed: 'bp-fight-06', pace: 1.25,
    tells: [{ type: 'aim', unit: 'r-fighter' }, { type: 'shield', unit: 'b-support' }],
    units: [
      { id: 'b-tank', team: 'blue', role: 'tank', x: 400, y: 320, hp: 850, shieldAmt: 0 },
      { id: 'b-fighter', team: 'blue', role: 'fighter', x: 370, y: 200, dmg: 81 },
      { id: 'b-marks', team: 'blue', role: 'marksman', x: 250, y: 450, dmg: 96 },
      { id: 'b-mage', team: 'blue', role: 'mage', x: 280, y: 250, hp: 400, dmg: 155, blastDmg: 230 },
      { id: 'b-support', team: 'blue', role: 'support', x: 190, y: 330, healAmt: 80, shieldAmt: 350, shieldCd: 30, shieldRange: 450 },
      { id: 'r-tank', team: 'red', role: 'tank', x: 820, y: 320, hp: 850 },
      { id: 'r-fighter', team: 'red', role: 'fighter', x: 640, y: 90, hp: 700, dmg: 120, speed: 170 },
      { id: 'r-marks', team: 'red', role: 'marksman', x: 950, y: 440, dmg: 180 },
      { id: 'r-mage', team: 'red', role: 'mage', x: 940, y: 250, dmg: 140 },
      { id: 'r-support', team: 'red', role: 'support', x: 1020, y: 330 }
    ],
    script: [
      { at: 0.3, unit: 'red', set: { mode: 'engage', target: 'role:tank' } },
      { at: 0.3, unit: 'blue', set: { mode: 'engage' } },
      { at: 0.3, unit: 'r-fighter', set: { mode: 'hold' } },                              // waits up top...
      { at: 2.2, unit: 'r-fighter', set: { mode: 'engage', target: 'role:mage' } },       // ...then dives our mage
      { at: 2.2, unit: 'r-marks', set: { target: 'role:mage' } }
    ],
    decisions: [
      { id: 'shield', at: 0.5, unit: 'b-support', label: 'Our healer\'s shield goes on?', default: 0, line: 11, options: [
        { label: 'Whoever\'s hit first', icon: 'shield', orders: [], code: 'healer.shield(firstHit)' },
        { label: 'Our Mage', icon: 'shield-mage', orders: [{ at: 0.5, unit: 'b-support', set: { protect: 'b-mage' } }], call: 'SAVE THE SHIELD FOR OUR MAGE', code: 'healer.shield(mage)',
          why: 'The shield waited for the dive and soaked it. Our mage lived and won the fight.', freeze: 'Shield on our Mage, right on time', freezeUnit: 'b-mage' },
        { label: 'Our Marksman', icon: 'shield-marksman', orders: [{ at: 0.5, unit: 'b-support', set: { protect: 'b-marks' } }], call: 'SAVE THE SHIELD FOR OUR MARKSMAN', code: 'healer.shield(marksman)',
          failWhy: 'They dived our mage, not our marksman. The shield sat unused.' }
      ] },
      { id: 'team', at: 1.3, unit: 'blue', label: 'What does the team do?', default: 0, line: 17, options: [
        { label: 'Fight on', icon: 'fight', orders: [], code: 'team.fight()' },
        { label: 'Hit healer', icon: 'focus-support', orders: [{ at: 1.3, unit: 'blue', set: { target: 'role:support' } }], call: 'TEAM: HIT THEIR HEALER', code: 'team.aim(their.healer)',
          failWhy: 'Walking past their front line got us all hurt, and the dive still killed our mage.' },
        { label: 'Back off', icon: 'back', orders: [{ at: 1.3, unit: 'blue', set: { mode: 'retreat', for: 1.0 } }], call: 'TEAM: BACK OFF', code: 'team.backOff()',
          failWhy: 'Backing off did not save our mage. The shield had already gone on our tank.' }
      ] },
      { id: 'mage', at: 2.2, unit: 'b-mage', label: 'What does our mage do?', default: 0, line: 23, options: [
        { label: 'Stay', icon: 'fight', orders: [], code: 'mage.stay()' },
        { label: 'Back off', icon: 'back', orders: [{ at: 2.2, unit: 'b-mage', set: { mode: 'retreat', for: 1.5 } }], call: 'MAGE: BACK OFF NOW', code: 'mage.backOff()',
          why: 'Our mage stepped out of the dive. Their fighter overreached and died.', freeze: 'Our Mage dodged the dive', freezeUnit: 'b-mage' },
        { label: 'Hit healer', icon: 'focus-support', orders: [{ at: 2.2, unit: 'b-mage', set: { target: 'role:support' } }], call: 'MAGE: HIT THEIR HEALER', code: 'mage.aim(their.healer)',
          failWhy: 'Our mage walked deeper in, straight into the dive.' }
      ] }
    ]
  });
  root.BP = root.BP || {};
  (root.BP.fights = root.BP.fights || []).push(fight);
  if (typeof module !== 'undefined' && module.exports) module.exports = fight;
})(typeof window !== 'undefined' ? window : globalThis);
