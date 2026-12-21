/* Lets `node --test breakpoint/tests/` work on Node versions that treat a folder argument as a module:
 * Node loads this index, which pulls in every *.test.js next to it. */
'use strict';
const fs = require('fs'), path = require('path');
fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort().forEach(f => require(path.join(__dirname, f)));
