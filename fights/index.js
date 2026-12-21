/* Node-side list of the authored fights. The browser loads the same files with script tags.
 * Tiers: 1 = intro (01, 05), 2 = medium (02, 04), 3 = hard (03, 06). Sessions draw by tier (see game.js). */
'use strict';
module.exports = ['01', '02', '03', '04', '05', '06'].map(n => require('./fight-' + n + '.js'));
