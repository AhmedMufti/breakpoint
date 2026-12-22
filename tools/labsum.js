// compact view of flightlab --json: median cloud without and with skill, time, share in Cloud 1-2 and 9
const o = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const med = c => { const n = c.reduce((a, b) => a + b, 0); let s = 0; for (let i = 0; i < 9; i++) { s += c[i]; if (s >= n / 2) return i + 1; } };
const row = (k, v) => console.log(k.padEnd(9), 'd50', String(v.p50).padStart(4), 't50', String(v.time50).padStart(5), 'cloud', med(v.clouds), 'skill', med(v.skillClouds), 'c<=2', v.clouds[0] + v.clouds[1], 'c9', v.clouds[8], 'c9skill', v.skillClouds[8]);
row('ALL', o.all); for (const k in o.kinds) row(k, o.kinds[k]);
console.log('pastCloud2', o.all.pastCloud2, 'tumble', o.all.tumble);
