// The places behind the maps (src/scenes.js, design/bath-scenes.md), checked as pixels - no browser:
//   - a scene is whole, opaque and the same every time; its colours stay few
//   - nothing in it reads as a platform: no thin bright ledge, and it stays dark on the whole
//   - on every map of its theme: each platform's top line stands out from what is right above it, the frame is darker
//     than the platforms, and painting the tiles changes only solid cells (and the 2 px shadow under them)
// Usage: node tools/check-scenes.js [raw output dir]   (writes <theme>-<map>.raw, 256 x 208 RGBA, when a dir is given)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
function load() {
  const ctx = { window: {} }; vm.createContext(ctx);
  for (const f of ['levels.js', 'scenes.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
  return ctx.window.PG;
}
const PG = load(), PG2 = load(), W = 256, H = 208, TS = 8, COLS = 32, ROWS = 26, OUT = process.argv[2];
const errs = [], bad = (s) => errs.push(s);
const lum = (v) => 0.299 * (v & 255) + 0.587 * ((v >>> 8) & 255) + 0.114 * ((v >>> 16) & 255);
const list = (a) => (Array.isArray(a) ? a : Object.values(a));
const MAPS = [...PG.LEVELS.map((L, i) => ['round' + (i + 1), L]), ...PG.ARENAS.map((L, i) => ['arena' + i, L]), ...list(PG.PARTY_ARENAS).map((L, i) => ['party' + i, L])];

if (!Array.isArray(PG.SCENES) || PG.SCENES.length !== 5) bad('PG.SCENES must have 5 entries (null = the plain wall)');
PG.SCENES.forEach((s, t) => {
  if (!s) { if (PG.paintRound(t, PG.LEVELS[0].map) !== null) bad(`theme ${t}: no scene, but paintRound returns one`); return; }
  const b = PG.sceneBuf(t), n = W * H, tag = `theme ${t} ${s.name}`;
  if (b.length !== n) return bad(`${tag}: ${b.length} pixels`);
  if (b.some((v) => v >>> 24 !== 255)) bad(`${tag}: a pixel is not opaque`);
  const colours = new Set(b).size; if (colours > 160) bad(`${tag}: ${colours} colours (max 160, light rings included)`);
  const L = Float32Array.from(b, lum); let sum = 0, hi = 0, m = 0;
  for (let y = 8; y < 200; y++) for (let x = 16; x < 240; x++) { const q = L[y * W + x]; sum += q; m++; if (q >= 150) hi++; }
  const mean = sum / m, share = hi / m * 100;
  if (mean > 80) bad(`${tag}: mean brightness ${mean.toFixed(0)} (max 80)`);
  if (share > 4) bad(`${tag}: ${share.toFixed(1)}% bright pixels (max 4)`);
  // a ledge: 12+ bright pixels in a row, dark 4 px above and 4 px below
  for (let y = 12; y < 196; y++) for (let x = 16, run = 0; x < 240; x++) {
    const q = L[y * W + x] >= 125 && L[(y - 4) * W + x] < 110 && L[(y + 4) * W + x] < 110;
    run = q ? run + 1 : 0; if (run === 12) bad(`${tag}: reads as a ledge at ${x - 11},${y}`);
  }
  let maps = 0, worst = 999, at = '';
  for (const [name, lv] of MAPS) {
    if ((lv.theme | 0) !== t) continue; maps++;
    const p = PG.paintRound(t, lv.map), solid = (i, j) => j >= 0 && j < ROWS && lv.map[j][i] === '#';
    if (OUT) fs.writeFileSync(path.join(OUT, `${t}-${name}.raw`), Buffer.from(p.buffer));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (p[y * W + x] === b[y * W + x]) continue;
      const i = x >> 3, j = y >> 3; if (!solid(i, j) && !(y % TS < 2 && solid(i, j - 1))) { bad(`${tag} ${name}: a tile paints outside its cell at ${x},${y}`); y = H; break; }
    }
    let wall = 0, wn = 0; for (let y = 16; y < 192; y++) for (let x = 1; x < 15; x++) { wall += lum(p[y * W + x]); wn++; }
    wall /= wn;
    for (let j = 1; j < ROWS; j++) for (let i = 2; i < COLS - 2; i++) {
      if (!solid(i, j) || solid(i, j - 1)) continue;
      let lip = 0, above = 0;
      for (let k = 1; k < 7; k++) { lip += lum(p[j * TS * W + i * TS + k]) / 6; for (let q = 1; q <= 3; q++) above += lum(p[(j * TS - q) * W + i * TS + k]) / 18; }
      if (lip - above < worst) { worst = lip - above; at = `${name} col ${i} row ${j}`; }
      if (lip - wall < 60) { bad(`${tag} ${name}: the frame (${wall.toFixed(0)}) is as bright as a platform (${lip.toFixed(0)})`); j = ROWS; break; }
    }
  }
  if (worst < 60) bad(`${tag}: a platform's top line is lost in the scene (${worst.toFixed(0)} at ${at}, min 60)`);
  console.log(`theme ${t} ${s.name}: ${colours} colours, mean ${mean.toFixed(0)}, bright ${share.toFixed(1)}%, ${maps} maps, weakest platform line +${worst.toFixed(0)} (${at})`);
  const b2 = PG2.sceneBuf(t); if (b.some((v, k) => v !== b2[k])) bad(`${tag}: painted differently the second time`);
});
if (errs.length) { console.log(errs.slice(0, 20).map((e) => 'FAIL ' + e).join('\n')); console.log(`SCENES FAIL (${errs.length})`); process.exit(1); }
console.log('SCENES OK');
