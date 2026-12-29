// Validates the six animals (src/animals.js, made by tools/animals/make.py from the owner's pictures; design/animals.md):
// every pose there, inside its box, on the floor, in its own colours; the points worn items hang on; the twin colours.
// Then the monsters and bosses (src/monsters.js, made by tools/monsters/make.py): every state there, outlined, on the floor.
// (tools/check-sprites.js looks at src/sprites.js: the items and marks - and the older 16x16 animals and monsters kept
// there for the app icons, the store pictures and as stand-ins; the game itself shows these.)
// Usage: node tools/check-animals.js
const path = require('path');
global.window = {};
for (const f of ['animals.js', 'monsters.js']) require(path.join(__dirname, '..', 'src', f));
const A = global.window.PG.ANIMALS || {}, M = global.window.PG.MONSTERS || {}, errs = [], bad = (s) => errs.push(s);
const FW = 72, FH = 72, LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const POSES = { idle: 2, walk: 4, jump: 1, fall: 1, shoot: 1, dizzy: 1 };
const MOVE = { duck: ['glide', 2], capy: ['slam', 1], otter: ['dash', 1], penguin: ['slide', 1], cat: ['flip', 1], frog: null };
const IDS = Object.keys(MOVE), lum = (h) => { const v = parseInt(h, 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };
let frames = 0;
// a packed frame -> a W x H grid of letters ('.' = nothing); says what is wrong with it
function open(name, q, W, H, pal) {
  const g = new Array(W * H).fill('.');
  if (!Array.isArray(q) || q.length !== 5 || !q.slice(0, 4).every(Number.isInteger) || typeof q[4] !== 'string') { bad(`${name}: want [x, y, w, h, runs]`); return g; }
  const [x0, y0, w, h, runs] = q; frames++;
  if (x0 < 0 || y0 < 0 || x0 + w > W || y0 + h > H) bad(`${name}: ${w}x${h} at ${x0},${y0} leaves its ${W}x${H} box`);
  if (!/^(\d*[a-zA-Z.])+$/.test(runs)) { bad(`${name}: unreadable runs`); return g; }
  let i = 0;
  for (const m of runs.matchAll(/(\d*)([a-zA-Z.])/g)) for (let n = +m[1] || 1; n > 0; n--, i++) {
    if (m[2] !== '.' && LETTERS.indexOf(m[2]) >= pal.length) { bad(`${name}: letter ${m[2]} has no colour`); return g; }
    const X = x0 + (i % w), Y = y0 + ((i / w) | 0); if (X < W && Y < H) g[Y * W + X] = m[2];
  }
  if (i > w * h) bad(`${name}: ${i} cells for a ${w}x${h} box`);
  return g;
}
const low = (g, W) => { for (let i = g.length - 1; i >= 0; i--) if (g[i] !== '.') return (i / W) | 0; return -1; };
const size = (g) => g.reduce((n, c) => n + (c !== '.'), 0);
// the outline: how much of the figure's edge (a cell beside nothing) is dark
function edge(g, W, pal) {
  let n = 0, dark = 0;
  for (let i = 0; i < g.length; i++) if (g[i] !== '.') {
    const x = i % W; if (!((x === 0 || g[i - 1] === '.') || (x === W - 1 || g[i + 1] === '.') || (g[i - W] || '.') === '.' || (i + W < g.length && g[i + W] === '.'))) continue;
    n++; if (lum(pal[LETTERS.indexOf(g[i])]) < 0.35) dark++;
  }
  return n ? dark / n : 0;
}
const idles = {};
for (const c of Object.keys(A)) if (!IDS.includes(c)) bad(`${c}: not one of the six animals`);
for (const c of IDS) {
  const a = A[c]; if (!a) { bad(`${c} is missing`); continue; }
  const pal = String(a.pal || '').split(' ');
  if (pal.length > LETTERS.length || !pal.every((h) => /^[0-9a-f]{6}$/.test(h))) bad(`${c}: palette ${a.pal}`);
  if (new Set(pal).size !== pal.length) bad(`${c}: a colour twice in the palette (the twin colours are swapped by colour)`);
  const want = Object.assign({}, POSES, MOVE[c] ? { [MOVE[c][0]]: MOVE[c][1] } : {}), own = {};
  for (const p of Object.keys(a.f || {})) if (!want[p]) bad(`${c}.${p}: not a pose of the ${c}`);
  for (const p of Object.keys(want)) {
    const l = (a.f || {})[p]; if (!l || l.length !== want[p]) { bad(`${c}.${p}: ${l ? l.length : 0} frames, want ${want[p]}`); continue; }
    own[p] = l.map((q, i) => open(`${c}.${p}[${i}]`, q, FW, FH, pal));
    own[p].forEach((g, i) => {
      const n = `${c}.${p}[${i}]`, lo = low(g, FW), k = size(g), e = edge(g, FW, pal);
      if (k < 900) bad(`${n}: only ${k} cells`);
      if (e < 0.8) bad(`${n}: only ${Math.round(e * 100)}% of its edge is outline`);
      if (/idle|shoot|slide/.test(p) && lo < FH - 2) bad(`${n}: stands on row ${lo}, want ${FH - 2} or ${FH - 1} (the floor; 3 rows are one game pixel)`);
      if (p === 'walk' && lo < FH - 1 - 6) bad(`${n}: ${FH - 1 - lo} cells over the floor, at most 6 (2 px, a hop)`);
      // a pose is the picture moved, not redrawn: about as much animal as standing
      if (own.idle && Math.abs(k / size(own.idle[0]) - 1) > 0.25) bad(`${n}: ${k} cells, the standing ${c} has ${size(own.idle[0])}`);
    });
    // the points worn items hang on: one row per frame, on the frame (the dizzy pose wears nothing)
    const at = (a.at || {})[p];
    if (p === 'dizzy') { if (at) bad(`${c}.dizzy wears nothing: no points`); } else if (!at || at.length !== want[p] || !at.every((r) => r.length === 10 && r.every((v) => Number.isInteger(v) && v >= 0 && v < FW))) bad(`${c}.${p}: want ${want[p]} rows of 10 item points inside the frame`);
  }
  // a step: one foot, together, the other foot, together
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [0, 2]]) if (own.walk && own.walk[i].join('') === own.walk[j].join('')) bad(`${c}.walk[${i}] equals [${j}]`);
  const small = open(`${c}.small`, a.small, 48, 48, pal), life = open(`${c}.life`, a.life, 24, 24, pal);
  if (size(small) < 500) bad(`${c}.small: only ${size(small)} cells`); if (size(life) < 200) bad(`${c}.life: only ${size(life)} cells`);
  if (a.face !== 'p' && a.face !== 'f') bad(`${c}.face = ${a.face}, want p or f`);
  if (a.hide && !(a.hide.length === 4 && a.hide[0] < a.hide[2] && a.hide[1] < a.hide[3] && a.hide.every((v) => Number.isInteger(v) && v >= 0 && v <= FW))) bad(`${c}.hide = ${a.hide}`);
  for (const p of Object.keys(a.rot || {})) if (!(MOVE[c] && MOVE[c][0] === p)) bad(`${c}.rot.${p}: only its move is turned`);
  // the twin colours: a role 0..3, light to dark, never the ink, seen on the standing pose; the two small pictures show one
  const tw = a.twin || {}, ks = Object.keys(tw), idle = own.idle ? own.idle[0] : [];
  if (!ks.length) bad(`${c}.twin: a second ${c} would look like the first`);
  for (const k of ks) {
    const h = pal[LETTERS.indexOf(k)];
    if (!(Number.isInteger(tw[k]) && tw[k] >= 0 && tw[k] <= 3)) bad(`${c}.twin.${k} = ${tw[k]}, want 0..3`);
    if (!h) { bad(`${c}.twin.${k}: no such colour`); continue; }
    if (lum(h) < 0.2) bad(`${c}.twin.${k}: that is the outline`); if (!idle.includes(k)) bad(`${c}.twin.${k}: not on the standing pose`);
    for (const j of ks) if (tw[k] < tw[j] && lum(h) + 0.02 < lum(pal[LETTERS.indexOf(j)] || h)) bad(`${c}.twin: ${k} (role ${tw[k]}) is darker than ${j} (role ${tw[j]})`);
  }
  for (const [n, g] of [['idle', idle], ['small', small], ['life', life]]) { const share = ks.reduce((s, k) => s + g.filter((v) => v === k).length, 0) / (size(g) || 1); if (share < 0.12) bad(`${c}.${n}: the twin colours are only ${Math.round(share * 100)}% of it`); }
  idles[c] = idle;
}
for (let i = 0; i < IDS.length; i++) for (let j = i + 1; j < IDS.length; j++) {
  const a = idles[IDS[i]] || [], b = idles[IDS[j]] || []; let d = 0; for (let k = 0; k < a.length; k++) if ((a[k] === '.') !== (b[k] === '.')) d++;
  if (d < 300) bad(`the silhouettes of ${IDS[i]} and ${IDS[j]} differ by only ${d} cells`);
}
const drawn = frames;
// ---- the monsters: name -> [frames, cells of the square frame]
const WANT = { mini_mitt: [2, 48], spore: [2, 24] }, KINDS = ['grime', 'mold', 'fly', 'sponge'], walks = {};
for (const k of KINDS) for (const [s, n] of [['walk', 2], ['angry', 2], ['soaked', 2], ['trapped', 2], ['dead', 1]]) if (k !== 'fly' || s !== 'soaked') WANT[`${k}_${s}`] = [n, s === 'trapped' ? 48 : 60];
for (const [k, s] of Object.entries({ grime: 'jump', mold: 'shoot', sponge: 'charge', towel: 'swoop' })) { WANT[`boss_${k}_idle`] = [2, 96]; WANT[`boss_${k}_${s}`] = [s === 'charge' ? 2 : 1, 96]; WANT[`boss_${k}_hurt`] = [1, 96]; }
for (const n of Object.keys(M)) if (!WANT[n]) bad(`${n}: the game has no such monster picture`);
for (const n of Object.keys(WANT)) {
  const m = M[n], [cnt, W] = WANT[n]; if (!m) { bad(`${n} is missing`); continue; }
  const pal = String(m.pal || '').split(' ');
  if (m.n !== W) bad(`${n}: frames of ${m.n} cells, want ${W}`);
  if (pal.length > LETTERS.length || !pal.every((h) => /^[0-9a-f]{6}$/.test(h))) bad(`${n}: palette ${m.pal}`);
  if (!m.f || m.f.length !== cnt) { bad(`${n}: ${m.f ? m.f.length : 0} frames, want ${cnt}`); continue; }
  const gs = m.f.map((q, i) => open(`${n}[${i}]`, q, W, W, pal));
  if (cnt === 2 && gs[0].join('') === gs[1].join('')) bad(`${n}: both frames are the same`);
  gs.forEach((g, i) => {
    // (suds, stars and speed lines have a lighter edge of their own)
    const e = edge(g, W, pal), least = /soaked|charge|swoop|hurt/.test(n) ? 0.6 : 0.8; if (e < least) bad(`${n}[${i}]: only ${Math.round(e * 100)}% of its edge is outline`);
    if (/^(grime|mold|sponge)_(walk|angry|soaked)$|^boss_\w+_(idle|charge|hurt)$/.test(n) && low(g, W) < W - 3) bad(`${n}[${i}]: stands on row ${low(g, W)}, want the floor (${W - 3}..${W - 1})`);
    if (/_trapped$/.test(n)) g.forEach((c, j) => { if (c !== '.' && Math.hypot((j % W) + 0.5 - W / 2, ((j / W) | 0) + 0.5 - W / 2) > 22.5) { bad(`${n}[${i}]: sticks out of its bubble at ${j % W},${(j / W) | 0}`); g.fill('.'); } });
    if (/_angry$/.test(n)) { let red = 0; for (const c of g) if (c !== '.') { const v = parseInt(pal[LETTERS.indexOf(c)], 16), R = v >> 16, G = (v >> 8) & 255; if (R > 130 && G < R * 0.7) red++; } if (red < size(g) * 0.35) bad(`${n}[${i}]: only ${Math.round(100 * red / size(g))}% red - angry must read at a glance`); }
  });
  if (/_walk$/.test(n)) walks[n] = gs[0];
}
const wk = Object.keys(walks);
for (let i = 0; i < wk.length; i++) for (let j = i + 1; j < wk.length; j++) { let d = 0; for (let k = 0; k < 3600; k++) if ((walks[wk[i]][k] === '.') !== (walks[wk[j]][k] === '.')) d++; if (d < 250) bad(`the silhouettes of ${wk[i]} and ${wk[j]} differ by only ${d} cells`); }
errs.forEach((e) => console.log('  - ' + e));
console.log(errs.length ? `check-animals: ${errs.length} problem(s)` : `check-animals OK: ${IDS.length} animals, ${drawn} pictures; ${KINDS.length} monsters and 4 bosses, ${frames - drawn} pictures`);
process.exit(errs.length ? 1 : 0);
