#!/usr/bin/env node
/* Draft cut of the submission video from the recorded clips: short title cards between real gameplay.
 * The WebStorm screen recording and a voiceover are added on top later.
 * Usage: node tools/cut.js <dir with bouncer.mp4 glider.mp4 flight-lab.mp4 sunrise.mp4> [postcard.png] */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
for (const w of [600, 700]) GlobalFonts.registerFromPath(path.join(__dirname, '..', 'assets', 'fonts', 'fredoka-latin-' + w + '-normal.woff2'), 'Fredoka');
const dir = process.argv[2] || '/tmp/dtf-video', postcard = process.argv[3];
const ff = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error'].concat(a));
function card(name, big, small, sec) {
  const c = createCanvas(1920, 1080), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1080);
  g.addColorStop(0, '#13306b'); g.addColorStop(1, '#2f7fd6'); x.fillStyle = g; x.fillRect(0, 0, 1920, 1080);
  x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.font = '700 120px Fredoka'; x.fillText(big, 960, 520);
  if (small) { x.fillStyle = '#ffd166'; x.font = '600 52px Fredoka'; x.fillText(small, 960, 620); }
  const png = path.join(dir, name + '.png'); fs.writeFileSync(png, c.toBuffer('image/png'));
  ff(['-loop', '1', '-i', png, '-t', String(sec), '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(dir, name + '.mp4')]);
  return name + '.mp4';
}
function still(name, png, sec) { ff(['-loop', '1', '-i', png, '-t', String(sec), '-r', '30', '-vf', 'scale=1920:1080', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(dir, name + '.mp4')]); return name + '.mp4'; }
const parts = [
  card('c1', 'Draw anything.', 'It flies the way its shape says.', 2.5), 'bouncer.mp4',
  card('c2', 'Slim ones glide.', 'Swoop into gold rings to fly further.', 2.2), 'glider.mp4',
  card('c3', 'Tested by 2,600 drawings', 'every time the tests run', 2.0), 'flight-lab.mp4'
];
if (postcard) parts.push(card('c4', 'Take your glider home', 'scan the QR code, no app, no server', 2.0), still('pc', postcard, 3));
parts.push(card('c5', 'Together to the sunrise', "every flight fills the booth's bar", 2.0), 'sunrise.mp4', card('c6', 'Drawn to Fly', 'a Cloud9 fan booth game', 3));
const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, parts.map(p => "file '" + path.join(dir, p) + "'").join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', path.join(dir, 'drawn-to-fly-draft.mp4')]);
console.log('wrote', path.join(dir, 'drawn-to-fly-draft.mp4'));
