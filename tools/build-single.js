#!/usr/bin/env node
/* Builds dist/drawn-to-fly.html: the whole game in one file (scripts and styles inlined), so a
 * tester can open it by double-click with no server. Usage: node tools/build-single.js */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
function build() {
  let html = read('index.html');
  // inline the stylesheet, and the fonts it points to as data URLs, so one file is the whole game
  const css = href => read(href).replace(/url\(([^)]+\.woff2)\)/g, (_, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(root, f)).toString('base64') + ')');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => '<style>\n' + css(href) + '\n</style>');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => '<script>\n' + read(src).replace(/<\/script/gi, '<\\/script') + '\n</script>');
  if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('an external file was left un-inlined');
  const out = path.join(root, 'dist', 'drawn-to-fly.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  return { file: out, kb: Math.round(html.length / 1024) };
}
if (require.main === module) { const r = build(); console.log(path.relative(process.cwd(), r.file), r.kb + ' KB'); }
module.exports = { build };
