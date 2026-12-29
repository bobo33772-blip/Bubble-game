// 뽀득뽀득 목욕탕 — one pixel size for the whole playfield (design/fine-grid.md). The animals and the monsters are drawn with
// 3 cells a game pixel; this file brings everything round them onto the same grid:
//   PG.FINE.develop(s, tables)   a painted scene (scenes.js: surface, level and warmth of every game pixel) -> its cells
//   PG.FINE.tiles(buf, map, t)   the platforms, drawn cell by cell, and the frame round the map
//   PG.FINE.light(buf, map, t)   what the lamps of the picture throw on the platforms
//   PG.FINE.cells(px, w, h)      a small picture made at one cell a game pixel (bubbles, food, water) -> 3 cells
// Nothing here blurs or invents a colour of its own: edges are cut in cells, shade turns in steps of the hand-picked ramps.
window.PG = window.PG || {};
(function (PG) {
  'use strict';
  const W = 256, H = 208, TS = 8, COLS = 32, ROWS = 26, K = 3, FW = W * K, FH = H * K, T = TS * K;
  const rgb = (s) => { const n = parseInt(s.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const mix = (a, b, t) => {
    const r = a & 255, g = (a >>> 8) & 255, u = (a >>> 16) & 255;
    return ((255 << 24) | (Math.floor(u + (((b >>> 16) & 255) - u) * t + 0.5) << 16) | (Math.floor(g + (((b >>> 8) & 255) - g) * t + 0.5) << 8) | Math.floor(r + ((b & 255) - r) * t + 0.5)) >>> 0;
  };
  const hv = (i, j) => { let h = Math.imul(i + 911, 374761393) ^ Math.imul(j + 577, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // (smooth noise; the four corners of the last few squares are kept: a platform asks along a row, 20 cells in one square)
  const NI = new Int32Array(16).fill(1 << 30), NJ = new Int32Array(16), NV = new Float64Array(64);
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), s = (i + j * 5) & 15, o = s * 4;
    if (NI[s] !== i || NJ[s] !== j) { NI[s] = i; NJ[s] = j; NV[o] = hv(i, j); NV[o + 1] = hv(i + 1, j); NV[o + 2] = hv(i, j + 1); NV[o + 3] = hv(i + 1, j + 1); }
    return (NV[o] * (1 - a) + NV[o + 1] * a) * (1 - b) + (NV[o + 2] * (1 - a) + NV[o + 3] * a) * b;
  };
  const hash = (i, j) => (Math.imul(i + 7, 73856093) ^ Math.imul(j + 3, 19349663)) >>> 0;

  // ------------------------------------------------------------------ cutting an edge into cells
  // The cells of the pixel in the middle of nb (its 3 x 3 neighbours), each the number of the neighbour it takes after: 4 =
  // itself. A step of a slope or a curve is cut into cells (the Scale3x rule); a corner whose sides run on straight is a
  // corner of a tile, a pane or a board and stays square. same(a, b) = the two neighbours belong together
  const OWN = new Uint8Array(9);
  function cut(same) {
    OWN.fill(4); if (same(1, 7) || same(3, 5)) return false;
    const a = same(4, 0), b = same(4, 2), c = same(4, 6), d = same(4, 8);
    const lu = same(3, 1) && (b || c), ru = same(5, 1) && (a || d), ld = same(3, 7) && (a || d), rd = same(5, 7) && (b || c); if (!lu && !ru && !ld && !rd) return false;
    if (lu) OWN[0] = 3; if (ru) OWN[2] = 5; if (ld) OWN[6] = 3; if (rd) OWN[8] = 5;
    if ((lu && !b) || (ru && !a)) OWN[1] = 1; if ((lu && !c) || (ld && !a)) OWN[3] = 3; if ((ru && !d) || (rd && !b)) OWN[5] = 5; if ((ld && !d) || (rd && !c)) OWN[7] = 7;
    return true;
  }

  // ------------------------------------------------------------------ a scene
  // s = { M, L, K }: ramp, level and warmth of a game pixel. wall / side = { rows, mids, lit }: the colours of the place
  // behind the play and of the frame round it. Returns rows(buf, y0, y1), so a slow phone can do it a few rows at a time
  const CALM = 0.42;   // (a joint or a grain line of the wall gives up this much of its contrast to what is round it)
  const isSide = (x, y) => x < 16 || x >= W - 16 || y < TS;
  function develop(s, wall, side) {
    const { M, L, K: C } = s, Q = new Float32Array(L), nb = new Int32Array(9), same = (a, b) => { const p = nb[a], q = nb[b]; return M[p] === M[q] && Math.abs(L[p] - L[q]) < 0.5; };
    for (let y = TS; y < H - 1; y++) for (let x = 16; x < W - 16; x++) {
      const k = y * W + x; if (!wall.lit[M[k]]) continue; let a = 0, c = 0;
      for (let j = -W; j <= W; j += W) for (let q = k + j - 1; q <= k + j + 1; q++) if (M[q] === M[k]) { a += L[q]; c++; }
      if (c > 4) Q[k] = L[k] + (a / c - L[k]) * CALM;
    }
    const colour = (t, m, v, w) => { const r = t.mids[m], c = !r || w < 0.24 ? t.rows[m] : w < 0.62 ? r[0] : r[1], e = Math.floor(v + 0.5); return c[e < 0 ? 0 : e >= c.length ? c.length - 1 : e]; };
    return (buf, y0, y1) => {
      for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x, m = M[k], t = isSide(x, y) ? side : wall, O = (y * FW + x) * K; let q0 = Q[k], q1 = q0, w0 = C[k], w1 = w0, flat = true;
        for (let j = 0, n = 0; j < 3; j++) for (let i = 0; i < 3; i++, n++) {
          const X = x + i - 1, Y = y + j - 1, z = (Y < 0 ? 0 : Y >= H ? H - 1 : Y) * W + (X < 0 ? 0 : X >= W ? W - 1 : X); nb[n] = z;
          if (M[z] !== m || Math.abs(L[z] - L[k]) > 0.6) flat = false; else { if (Q[z] < q0) q0 = Q[z]; else if (Q[z] > q1) q1 = Q[z]; if (C[z] < w0) w0 = C[z]; else if (C[z] > w1) w1 = C[z]; }
        }
        // the same step all round: nine equal cells
        if (flat && Math.floor(q0 + 0.46) === Math.floor(q1 + 0.54) && (w0 >= 0.24) === (w1 >= 0.24) && (w0 >= 0.62) === (w1 >= 0.62)) { const c = colour(t, m, Q[k], C[k]); for (let j = 0; j < 3; j++) buf.fill(c, O + j * FW, O + j * FW + 3); continue; }
        if (!flat) cut(same); else OWN.fill(4);
        const seam = Math.min(0.03, (q1 - q0) / 2);   // (one checker row where two steps meet - none on a level place)
        for (let j = 0, n = 0; j < 3; j++) for (let i = 0; i < 3; i++, n++) {
          // the level of a cell: between the pixels round it that belong to its own surface
          const o = nb[OWN[n]], fx = x + (i - 1) / 3, fy = y + (j - 1) / 3, X0 = Math.floor(fx), Y0 = Math.floor(fy); let a = 0, c = 0, w = 0;
          for (let q = 0; q < 4; q++) {
            const X = X0 + (q & 1), Y = Y0 + (q >> 1); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const z = Y * W + X; if (M[z] !== M[o] || Math.abs(L[z] - L[o]) > 0.62) continue;
            const g = (1 - Math.abs(fx - X)) * (1 - Math.abs(fy - Y)); a += Q[z] * g; c += C[z] * g; w += g;
          }
          let v = w > 0.05 ? a / w : Q[o];
          // a cell of light where a surface comes out from under a darker one, a cell of shade where it goes down to one
          if (o === k && t.lit[m]) { if (j === 0 && Q[nb[1]] < Q[k] - 0.9) v += 0.55; if (j === 2 && Q[nb[7]] < Q[k] - 0.9) v -= 0.45; }
          buf[O + j * FW + i] = colour(t, M[o], v + ((x + i + y + j) & 1 ? seam : -seam), w > 0.05 ? c / w : C[o]);
        }
      }
    };
  }

  // a small picture on the fine grid
  function cells(px, w, h) {
    const s = new Uint32Array(px.buffer.slice(px.byteOffset, px.byteOffset + w * h * 4)), o = new Uint32Array(w * h * 9), nb = new Uint32Array(9), same = (a, b) => nb[a] === nb[b];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (let j = 0, n = 0; j < 3; j++) for (let i = 0; i < 3; i++, n++) { const X = x + i - 1, Y = y + j - 1; nb[n] = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : s[Y * w + X]; }
      cut(same); for (let j = 0, n = 0; j < 3; j++) for (let i = 0; i < 3; i++, n++) o[(y * 3 + j) * w * 3 + x * 3 + i] = nb[OWN[n]];
    }
    return new Uint8ClampedArray(o.buffer);
  }

  // ------------------------------------------------------------------ the platforms: one material a place
  // W top edge, L light, M body, m its shade, S under, D the last line, K ink
  const PAL = [
    { W: '#f8fff4', L: '#c6f2d8', M: '#8cd4b6', m: '#66b69e', S: '#468e88', D: '#2c5e6a', K: '#0a1626' },
    { W: '#fff6f0', L: '#f8d2d0', M: '#e2a6b2', m: '#c47e9a', S: '#92567e', D: '#5e3450', G: '#f4d084', g: '#b88048', K: '#170f2c' },
    { W: '#ffffff', L: '#e2eaff', s: '#aebce6', M: '#b8845c', m: '#94644e', S: '#6e4448', D: '#48283c', i: '#c8dcff', K: '#100b24' },
    { W: '#fff6cc', L: '#fadc94', M: '#e2b064', m: '#c48a4a', S: '#925a3c', D: '#5c3432', K: '#170d20' },
    { W: '#ffffff', L: '#e6eef8', M: '#c8d4ea', m: '#a4b2d4', S: '#7a86b4', D: '#4e5486', K: '#0c1024' },
  ];
  // the material of a cell: u along the platform from its left end, v down from its top (0..23), q = the platform's own number
  const MAT = [
    (u, v, q) => {                                              // glazed tiles, a glint on some
      const i = Math.floor(u / 24), t = u - i * 24, a = hv(i + q, 3);
      if (t >= 22) return v < 3 ? 'L' : 'S'; if (v < 2) return 'W'; if (v < 4 || t < 2) return 'L';
      if (v > 18) return v > 20 ? 'D' : 'S'; const gl = t + v; if (a > 0.35 && v > 5 && v < 13 && (gl === 13 || gl === 14 || (gl === 17 && v < 10))) return 'W';
      return v > 13 + (t > 15 ? -2 : 0) || t > 19 ? 'm' : 'M';
    },
    (u, v, q) => {                                              // rose marble with a gold bead under it
      const i = Math.floor(u / 96), t = u - i * 96; if (v < 2) return 'W'; if (v < 4) return 'L';
      if (v > 20) return 'D'; if (v > 15) { const b = u % 8; return v === 16 ? 'g' : b < 5 ? (v < 19 && b > 0 && b < 4 ? 'G' : 'g') : 'D'; } if (v > 14) return 'S';
      if (t >= 94) return 'S'; if (t < 2) return 'L'; const r = noise(u * 0.045 + q * 7 + v * 0.06, v * 0.11 + 5) - 0.5; if (Math.abs(r) < 0.035) return 'm'; if (r > 0.035 && r < 0.1) return 'L';
      return v > 11 ? 'm' : 'M';
    },
    (u, v, q) => {                                              // snow lying on a beam
      const d = 8 + Math.round(noise(u * 0.09 + q * 5, 2) * 6 + noise(u * 0.3, q + 8) * 2); if (v < d - 3) return v > 4 && noise(u * 0.12, v * 0.4 + q) > 0.68 ? 'L' : 'W'; if (v < d - 1) return 'L'; if (v < d + 1) return 's';
      if (v > 20) return 'D'; if (v > 18) return 'S'; if (v < d + 3) return 'S'; const j = Math.floor(u / 120), t = u - j * 120; if (t > 117) return 'D';
      const r = noise(u * 0.03 + q, v * 0.5 + 9); return r > 0.6 ? 'm' : r < 0.26 ? 'S' : v > 16 ? 'm' : 'M';
    },
    (u, v, q) => {                                              // a warm plank: long grain, a knot now and then
      const j = Math.floor(u / 144), t = u - j * 144; if (v < 2) return 'W'; if (v < 5) return 'L'; if (v > 20) return 'D'; if (v > 17) return 'S'; if (t > 141) return 'S'; if (t < 2) return 'L';
      const kx = 40 + hv(j + q, 7) * 70, dx = (t - kx) / 7, dy = (v - 11) / 4, d = dx * dx + dy * dy; if (hv(j + q, 9) > 0.4) { if (d < 0.25) return 'S'; if (d < 1) return 'm'; if (d < 1.5) return 'L'; }
      const r = noise(u * 0.022 + q * 3, v * 0.46 + 3); return r > 0.63 ? 'm' : r < 0.3 ? 'L' : v > 14 ? 'm' : 'M';
    },
    (u, v, q) => {                                              // white marble, a grey vein
      const i = Math.floor(u / 96), t = u - i * 96; if (v < 3) return 'W'; if (v < 6) return 'L'; if (v > 20) return 'D'; if (v > 17) return 'S'; if (t >= 94) return 'S'; if (t < 2) return 'W';
      const r = noise(u * 0.04 + q * 7 - v * 0.05, v * 0.1 + 5) - 0.5; if (Math.abs(r) < 0.03) return 'm'; if (r > 0.03 && r < 0.11) return 'L'; return v > 13 ? 'm' : 'M';
    },
  ];
  function tiles(buf, map, theme, r0 = 0, r1 = ROWS) {   // (rows r0 .. r1 - 1 of the map, from the top down)
    const at = (i, j) => i < 0 || i >= COLS || j < 0 || j >= ROWS || map[j][i] === '#', c = {}, C = new Uint32Array(128), mat = MAT[theme]; for (const k in PAL[theme]) c[k] = rgb(PAL[theme][k]);
    C.fill(c.M); for (const k in c) C[k.charCodeAt(0)] = c[k];
    const dim = (x, y, t) => { if (x >= 0 && x < FW && y >= 0 && y < FH) buf[y * FW + x] = mix(buf[y * FW + x], c.K, t); };
    const under = (X, Y, n, a) => { for (let y = 0; y < n; y++) for (let x = 0; x < T; x++) dim(X + x, Y + y, a * (1 - (y - y % 3) / n)); };   // the shade it throws on the wall
    for (let j = r0; j < r1; j++) for (let i = 0; i < COLS; i++) {
      if (map[j][i] !== '#') continue; const X = i * T, Y = j * T, below = at(i, j + 1), top = !at(i, j - 1), lone = !at(i - 1, j), last = !at(i + 1, j);
      if (i < 2 || i >= COLS - 2 || j === 0) {   // the frame: the picture is there already, only its inner edge is inked
        const ink = (x, y, w, h) => { for (let q = y; q < y + h; q++) buf.fill(c.K, (Y + q) * FW + X + x, (Y + q) * FW + X + x + w); };
        if (i === 1) ink(T - 2, 0, 2, T); if (i === COLS - 2) ink(0, 0, 2, T); if (!below) ink(0, T - 2, T, 2); if (top && j) ink(0, 0, T, 2);
        if (!below) under(X, Y + T, 9, 0.5); continue;
      }
      let a = i; while (a > 2 && at(a - 1, j) && !at(a - 1, j - 1) === top) a--; const q = (a * 7 + j * 13) % 97;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const e = lone ? x : 99, f = last ? T - 1 - x : 99, z = Math.min(e, f), b = below ? 99 : T - 1 - y;
        if (top && z + y < 3) { dim(X + x, Y + y, 0.35); continue; } if (!below && z + b < 2) { dim(X + x, Y + y, 0.5); continue; }   // rounded ends
        const ch = z < 2 || b < 2 || (top && z + y < 5 && z < 3) ? 'K' : z < 4 && e < f ? 'L' : z < 4 ? 'S' : mat(X + x - a * T, top ? y : 7 + ((y * 0.55) | 0), q);
        buf[(Y + y) * FW + X + x] = C[ch.charCodeAt(0)];
      }
      if (below) continue; under(X, Y + T, 15, 0.52);
      const h = hash(i, j); if (theme === 2 && h % 3 && !lone && !last) { const x0 = X + 3 + h % 14, n = 7 + (h >> 4) % 8; for (let y = 0; y < n && Y + T - 3 + y < FH; y++) for (let x = 0; x < (y < n * 0.45 ? 4 : y < n * 0.8 ? 3 : 2); x++) buf[(Y + T - 3 + y) * FW + x0 + x] = x === 0 ? c.W : y > n - 3 ? c.s : c.i; }   // icicles
    }
  }

  // ------------------------------------------------------------------ the light of a picture's lamps on the platforms
  // [x, y, rx, ry, colour, strength] in game px of the playfield: where scenes.js paints a lamp, a lantern, a window, a fire
  const LAMPS = [
    [[64, 118, 58, 62, '#ffd884', 0.42], [192, 118, 58, 62, '#ffd884', 0.42]],
    [[196, 86, 74, 60, '#ff9a5c', 0.38], [128, 92, 48, 44, '#ff9a5c', 0.24], [64, 92, 44, 44, '#ff9a5c', 0.2]],
    [[34, 26, 34, 34, '#ff9a54', 0.4], [112, 38, 34, 32, '#ff9a54', 0.4], [150, 37, 34, 32, '#ff9a54', 0.4], [188, 34, 34, 32, '#ff9a54', 0.4], [224, 26, 34, 34, '#ff9a54', 0.4], [104, 158, 50, 42, '#ff9a54', 0.46], [183, 148, 62, 38, '#ff9a54', 0.42]],
    [[128, 168, 84, 62, '#ff7a30', 0.5]],
    [[28, 47, 52, 52, '#ffcf7c', 0.42], [228, 47, 52, 52, '#ffcf7c', 0.42]],
  ];
  const lit = (a, b) => { const f = (k) => Math.min(255, Math.round(((a >>> k) & 255) * (0.25 + 0.8 * ((b >>> k) & 255) / 255))) << k; return ((255 << 24) | f(16) | f(8) | f(0)) >>> 0; };
  function light(buf, map, theme, r0 = 1, r1 = ROWS) {   // (four steps, a checker row between them)
    const lamps = LAMPS[theme].map((l) => [...l.slice(0, 4), rgb(l[4]), l[5]]);
    for (let j = Math.max(1, r0); j < r1; j++) for (let i = 2; i < COLS - 2; i++) {
      if (map[j][i] !== '#') continue;
      const near = lamps.filter((l) => { const x = Math.max(i * TS - l[0], 0, l[0] - (i + 1) * TS) / l[2], y = Math.max(j * TS - l[1], 0, l[1] - (j + 1) * TS) / l[3]; return x * x + y * y < 1; }); if (!near.length) continue;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const gx = i * TS + x / K, gy = j * TS + y / K; let b = 0, col = 0;
        for (const l of near) { const d = Math.sqrt(((gx - l[0]) / l[2]) ** 2 + ((gy - l[1]) / l[3]) ** 2), g = (1 - d) * l[5] * 1.6; if (g > b) { b = g; col = l[4]; } }
        const n = Math.min(4, Math.floor(b * 7 + ((x + y) & 1 ? 0.08 : 0))); if (n) { const k = (j * T + y) * FW + i * T + x; buf[k] = mix(buf[k], lit(buf[k], col), n * 0.155); }
      }
    }
  }

  // the sawn log ends of the sauna's frame: bark, rings a little off the middle, one crack
  function logs(buf) {
    const c = ['#170d20', '#4a2a2c', '#7a4a34', '#9a6440', '#b47c4c'].map(rgb), r = 24;
    for (let n = 0; n < 9; n++) for (const cx of [30, FW - 31]) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + y * y), cy = 42 + n * 78; if (d > r || cy + y < 0 || cy + y >= FH || (cx + x >= 48 && cx + x < FW - 48)) continue;
      const e = Math.sqrt((x + 2) ** 2 + (y + 1.5) ** 2) + (noise(x * 0.11 + n * 9, y * 0.11) - 0.5) * 3, crack = x > 1 && x < 15 && Math.abs(y - x * 0.35 + (hv(n, x >> 2) - 0.5) * 1.5) < 0.9;
      buf[(cy + y) * FW + cx + x] = d > r - 2 ? c[0] : d > r - 5 || crack ? c[1] : e % 6 < 1.7 ? c[2] : x + y < -8 ? c[4] : c[3];
    }
  }
  PG.FINE = { K, W: FW, H: FH, develop, cells, tiles, light, logs, isSide };
})(window.PG);
