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
// side by side: the same moment for a glider and a bouncer, so "shape decides the flight" is visible at a glance
function label(name, text, color) {
  const c = createCanvas(960, 120), x = c.getContext('2d'); x.fillStyle = color; x.beginPath(); x.roundRect(330, 20, 300, 80, 40); x.fill();
  x.fillStyle = '#ffffff'; x.font = '700 50px Fredoka'; x.textAlign = 'center'; x.fillText(text, 480, 78);
  const png = path.join(dir, name + '.png'); fs.writeFileSync(png, c.toBuffer('image/png')); return png;
}
function sideBySide() {
  const lg = label('lab-g', 'GLIDER', '#1f8f50'), lb = label('lab-b', 'BOUNCER', '#7b35d6');
  ff(['-ss', '7', '-t', '11', '-i', path.join(dir, 'glider.mp4'), '-ss', '7', '-t', '11', '-i', path.join(dir, 'bouncer.mp4'), '-i', lg, '-i', lb,
    '-filter_complex', '[0]scale=960:540[a];[1]scale=960:540[b];[a][2]overlay=0:0[a2];[b][3]overlay=0:0[b2];[a2][b2]hstack,pad=1920:1080:0:270:color=0x13306b,fps=30,format=yuv420p',
    '-c:v', 'libx264', '-crf', '20', path.join(dir, 'side.mp4')]);
  return 'side.mp4';
}
// a clip the user supplies (player footage, the WebStorm session), or a placeholder card that says what goes there
function slot(file, name, big, small, sec) {
  const src = path.join(dir, file);
  if (!fs.existsSync(src)) return card(name, big, small, sec);
  ff(['-i', src, '-t', String(sec), '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x13306b,fps=30,format=yuv420p', '-an', '-c:v', 'libx264', '-crf', '20', path.join(dir, name + '.mp4')]);
  return name + '.mp4';
}
const parts = [
  card('c1', 'Draw anything.', 'It flies the way its shape says.', 2.2), 'bouncer.mp4',
  card('c2', 'Slim ones glide. Round ones bounce.', 'big, small, spiky or with a tail: each flies its own way', 2.6), sideBySide(),
  card('c3', 'Steer it: race to Cloud 9', 'mouse above it climbs, below it dives, 25 seconds on the clock', 2.4), 'glider.mp4',
  card('c4', "Race today's best, or a Cloud9 pro", 'staff save a player\'s run with Shift+P; pass it and yours is next', 2.6), 'board.mp4'
];
if (postcard) parts.push(card('c5', 'Take your drawing home', 'scan the QR: no app, no account, no server', 2.0), still('pc', postcard, 3));
parts.push(
  card('c6', 'Built in WebStorm', 'staff features, 19 tests, flight lab, commit and push', 2.2),
  slot('webstorm-recording.mp4', 'slot-webstorm', '[ WEBSTORM: 30 s ]', 'staff keys added, tests, flight lab, commit and push', 30),
  'flight-lab.mp4',
  card('c7', 'Together to the sunrise', "every flight fills the booth's bar", 2.0), 'sunrise.mp4',
  card('c8', 'Drawn to Fly', 'a booth game for Cloud9 fans', 3));
const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, parts.map(p => "file '" + path.join(dir, p) + "'").join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', path.join(dir, 'drawn-to-fly-final.mp4')]);
console.log('wrote', path.join(dir, 'drawn-to-fly-final.mp4'));
