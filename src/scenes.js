// 뽀득뽀득 목욕탕 — the places behind the maps (design/bath-scenes.md): one scene per theme, and the solid tiles joined
// to their neighbours. Everything is painted into pixel buffers (W x H), never per-pixel fillRect: a scene is painted once
// and kept, a round start only copies it and paints its map's tiles on top.
//   PG.SCENES[theme]          { name, paint(studio) -> frame(), tiles }
//   PG.sceneBuf(theme)        the kept buffer of a scene (painted at the first call)
//   PG.paintRound(theme, map) a fresh buffer: scene + tiles, ready for putImageData
// Rules (tools/check-scenes.js): whole pixels, no thin bright ledge (only platforms have a bright top lip), no water that
// could be taken for the map's own, everything well under the platforms' brightness.
window.PG = window.PG || {};
(function (PG) {
  'use strict';
  const W = 256, H = 208, TS = 8, COLS = 32, ROWS = 26;

  // '#rrggbb' -> 0xffbbggrr (little-endian RGBA bytes)
  const HEX = new Map();
  function rgb(s) {
    let v = HEX.get(s);
    if (v === undefined) { const n = parseInt(s.slice(1), 16); v = ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; HEX.set(s, v); }
    return v;
  }
  function mix(a, b, t) {
    const f = (k) => { const p = (a >>> k) & 255, q = (b >>> k) & 255; return Math.round(p + (q - p) * t) << k; };
    return ((255 << 24) | f(16) | f(8) | f(0)) >>> 0;
  }

  // ------------------------------------------------------------------ the studio
  // A pixel is a ramp (a row of hand-picked colours, dark to light, hue-shifted) and a level on it. Lamps and shadows move
  // the level, never the colour, so light stays inside the palette and falls in clean steps with one checker row between.
  // ramp(cool, warm?): lamplight moves a pixel to a middle row, then to the warm one. glow(..) ramps are not lit by lamps.
  function studio(seed) {
    const n = W * H, M = new Uint8Array(n), L = new Float32Array(n), K = new Float32Array(n), ramps = [], twins = [], lit = [];
    let x0 = 0, y0 = 0, x1 = W, y1 = H, s = seed;
    const R = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const cols = (t) => t.split(' ').map((c) => rgb('#' + c)), rd = Math.round;
    const ramp = (cool, warm) => { ramps.push(cols(cool)); const c = cols(cool), h = warm && cols(warm); twins.push(h ? [h.map((v, i) => mix(c[i], v, 0.5)), h] : null); lit.push(1); return ramps.length - 1; };
    const glow = (c) => { const i = ramp(c); lit[i] = 0; return i; };
    function clip(X, Y, w, h) { if (X === undefined) { x0 = y0 = 0; x1 = W; y1 = H; } else { x0 = X; y0 = Y; x1 = X + w; y1 = Y + h; } }
    function p(X, Y, m, l) { X = rd(X); Y = rd(Y); if (X >= x0 && X < x1 && Y >= y0 && Y < y1) { const k = Y * W + X; M[k] = m; L[k] = l; K[k] = 0; } }
    // every pixel of a box: fn(index, x, y)
    function each(X, Y, w, h, fn) { X = rd(X); Y = rd(Y); const a = Math.max(x0, X), b = Math.min(x1, X + rd(w)), d = Math.min(y1, Y + rd(h)); for (let y = Math.max(y0, Y); y < d; y++) for (let x = a; x < b; x++) fn(y * W + x, x, y); }
    function r(X, Y, w, h, m, l) { each(X, Y, w, h, (k) => { M[k] = m; L[k] = l; K[k] = 0; }); }
    function add(X, Y, w, h, d) { each(X, Y, w, h, (k) => { if (lit[M[k]]) L[k] += d; }); }
    // a lamp: an ellipse of light, a levels up at its heart, warm = how strongly it colours
    function light(cx, cy, rx, ry, a, warm) {
      each(cx - rx, cy - ry, rx * 2 + 1, ry * 2 + 1, (k, x, y) => {
        const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2); if (d >= 1 || !lit[M[k]]) return;
        const f = 1 - d, g = f * f * (3 - 2 * f); L[k] += a * g; K[k] += (warm || 0) * g;
      });
    }
    // a shaft: rows from Y, X..X+w at the top, sliding dx and widening dw a row
    function shaft(X, Y, w, h, dx, dw, a, warm) {
      for (let j = 0; j < h; j++) each(X + dx * j - dw * j / 2, Y + j, w + dw * j, 1, (k) => { if (lit[M[k]]) { const f = 1 - 0.45 * j / h; L[k] += a * f; K[k] += (warm || 0) * f; } });
    }
    // text art: map = { char: [ramp, level] }
    function art(X, Y, rows, map, flip) { for (let j = 0; j < rows.length; j++) { const t = rows[j]; for (let i = 0; i < t.length; i++) { const c = map[t[i]]; if (c) p(X + (flip ? t.length - 1 - i : i), Y + j, c[0], c[1]); } } }
    function line(X, Y, X2, Y2, m, l) { const q = Math.max(1, Math.abs(X2 - X), Math.abs(Y2 - Y)); for (let i = 0; i <= q; i++) p(X + (X2 - X) * i / q, Y + (Y2 - Y) * i / q, m, l); }
    // smooth value noise 0..1
    const hv = (i, j) => { let h = Math.imul(i + 911, 374761393) ^ Math.imul(j + 577, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hv(i, j) * (1 - a) + hv(i + 1, j) * a) * (1 - b) + (hv(i, j + 1) * (1 - a) + hv(i + 1, j + 1) * a) * b; };
    // ---- materials
    // laid tiles / stone blocks: lit top and left edge, dark joint, every piece a touch different
    function tiles(X, Y, w, h, tw, th, m, base, o) {
      o = o || {}; const vary = o.vary === undefined ? 0.5 : o.vary, edge = o.edge === undefined ? 0.8 : o.edge, joint = o.joint === undefined ? 1.4 : o.joint;
      each(X, Y, w, h, (k, x, y) => {
        const j = Math.floor((y - Y) / th), q = x - X + (o.brick && j & 1 ? tw >> 1 : 0), i = Math.floor(q / tw), u = q - i * tw, v = y - Y - j * th, a = hv(i + X, j + Y);
        let l = base + (a - 0.5) * vary * 2;
        if (u === tw - 1 || v === th - 1) l = base - joint; else if (v === 0 || u === 0) l += edge;
        else if (o.glint && a > 1 - o.glint && v >= 1 && v <= 2 && u >= 1 && u <= 4 - v) l += 1.6;
        M[k] = m; L[k] = l; K[k] = 0;
      });
    }
    // boards ph thick (o.up = standing): lit edge, dark gap, grain, knots, butt joints
    function boards(X, Y, w, h, ph, m, base, o) {
      o = o || {}; const up = !!o.up, len = up ? h : w, n2 = Math.ceil((up ? w : h) / ph);
      const put = (a, b, c, l, over) => { const xx = up ? X + b : X + a, yy = up ? Y + a : Y + b; if (up ? b >= w : b >= h) return; for (let i = 0; i < c && a + i < len; i++) { const px = up ? xx : xx + i, py = up ? yy + i : yy; if (px >= x0 && px < x1 && py >= y0 && py < y1) { const k = py * W + px; if (over) L[k] += l; else { M[k] = m; L[k] = l; K[k] = 0; } } } };
      for (let i = 0; i < n2; i++) {
        const b0 = i * ph, v = (R() - 0.5) * 0.9;
        for (let q = 0; q < ph; q++) put(0, b0 + q, len, base + v + (q === 0 ? 0.9 : q === ph - 1 ? -1.9 : q === ph - 2 ? -0.5 : 0));
        for (let g = 0; g < len / 14; g++) put(Math.floor(R() * len), b0 + 1 + Math.floor(R() * (ph - 3)), 5 + Math.floor(R() * 16), R() < 0.65 ? -0.75 : 0.6, 1);
        if (R() < 0.45) { const a = Math.floor(R() * (len - 8)), q = b0 + 2 + Math.floor(R() * Math.max(1, ph - 6)); put(a, q, 4, -1.1, 1); put(a - 1, q + 1, 6, -1.3, 1); put(a, q + 2, 4, -0.7, 1); }
        const jt = o.joints === 0 ? 0 : (o.joints || 64); if (jt) for (let a = Math.floor(R() * jt); a < len; a += jt + Math.floor(R() * 20)) for (let q = 0; q < ph - 1; q++) { put(a, b0 + q, 1, -1.6, 1); put(a + 1, b0 + q, 1, 0.5, 1); if (ph > 6 && (q === 2 || q === ph - 4)) { put(a - 3, b0 + q, 1, -1.4, 1); put(a + 4, b0 + q, 1, -1.4, 1); } }
      }
    }
    // a standing round thing, lit from the upper left, with a little bounce light on the far edge
    function cyl(X, Y, w, h, m, lo, hi) { each(X, Y, w, h, (k, x) => { const u = (x - rd(X) + 0.5) / rd(w), t = u < 0.32 ? u / 0.32 : 1 - (u - 0.32) / 0.68; M[k] = m; L[k] = lo + (hi - lo) * Math.max(0, t) + (u > 0.9 ? 0.6 : 0); K[k] = 0; }); }
    function ball(cx, cy, q, m, lo, hi, ry) {
      ry = ry || q; each(cx - q, cy - ry, q * 2 + 1, ry * 2 + 1, (k, x, y) => { const u = (x - cx) / (q + 0.35), v = (y - cy) / (ry + 0.35), d = u * u + v * v; if (d > 1) return; const z = Math.sqrt(1 - d), t = Math.max(0, z * 0.62 - u * 0.45 - v * 0.62); M[k] = m; L[k] = lo + (hi - lo) * Math.min(1, t); K[k] = 0; });
    }
    // a boulder cut into flat facets; snow = [ramp, level, depth]
    function rock(cx, by, w, h, m, lo, hi, ink, snow) {
      const f = [], a = w / 2; for (let i = 0; i < 6 + w / 7; i++) { const u = R() * 2 - 1, v = R(); f.push([u, v, Math.max(0, Math.min(1, 0.42 - u * 0.34 - (v - 0.5) * 0.95 + (R() - 0.5) * 0.34))]); }
      const bump = R() * 50, topAt = (u) => { const q = Math.abs(u); return q >= 1 ? 0 : h * Math.pow(1 - Math.pow(q, 2.5), 0.55) * (0.84 + 0.24 * noise(u * 2.4 + bump, 3)); };
      each(cx - a - 1, by - h * 1.1 - 1, w + 2, h * 1.1 + 2, (k, x, y) => {
        const u = (x - cx) / a, t = topAt(u), v = (by - y) / h; if (y > by) return;
        if (by - y > t) { if (ink !== undefined && (by - y <= t + 1 || by - y <= topAt((x + 1 - cx) / a) || by - y <= topAt((x - 1 - cx) / a))) { M[k] = ink; L[k] = 0; K[k] = 0; } return; }
        let b = 9, q = 0; for (const c of f) { const d = (c[0] - u) ** 2 + ((1 - c[1]) - v) ** 2 * 1.5; if (d < b) { b = d; q = c[2]; } }
        const dep = t - (by - y); M[k] = m; K[k] = 0; L[k] = rd(lo + (hi - lo) * q) - (v < 0.14 ? 1 : 0);
        if (snow && dep < snow[2] * (0.5 + noise(x * 0.35 + bump, 9)) && Math.abs(u) < 0.8) { M[k] = snow[0]; L[k] = snow[1] - (dep > snow[2] * 0.7 ? 1 : 0); }
      });
    }
    // a mountain: a broken ridge down from the peak, lit to its left, spurs on both faces; snow = [ramp, lit, shaded, depth]
    function peak(px, py, base, lw, rw, m, a, d, snow) {
      let xl = px, xr = px + 1, xm = px; const h = base - py, sd = R() * 90;
      for (let j = 0; j < h; j++) {
        const y = py + j; xl -= lw / h * (0.5 + noise(j * 0.22, sd) ); xr += rw / h * (0.5 + noise(j * 0.22, sd + 9)); xm += (noise(j * 0.16, sd + 20) - 0.47) * 2.1;
        xm = Math.max(xl + 1, Math.min(xr - 1, xm));
        each(xl, y, xr - xl, 1, (k, x) => {
          const left = x < xm, q = noise(x * 0.17 + j * (left ? 0.13 : -0.13) + sd, j * 0.07), spur = q > 0.66 ? (left ? -1 : 1) : 0;
          M[k] = m; L[k] = (left ? a : d) + spur * 0.9; K[k] = 0;
          if (snow && j < snow[3] * (0.45 + 1.1 * noise(x * 0.24 + sd, 2)) + (spur && left ? -4 : 0)) { M[k] = snow[0]; L[k] = (left ? snow[1] : snow[2]) + spur * 0.8; }
        });
      }
    }
    // heaped cloud: discs on a flat base
    function cloud(cx, y, w, m, l) {
      const c = []; for (let i = 0; i < 3 + w / 9; i++) { const u = R() * 2 - 1; c.push([cx + u * w * 0.42, (1 - u * u) * w * 0.15 + 2]); }
      for (const [x, q] of c) for (let j = -Math.ceil(q); j <= 0; j++) { const g = Math.sqrt(Math.max(0, q * q - j * j)); r(x - g * 1.5, y + j, g * 3, 1, m, l + (j < -q * 0.45 ? 1 : 0)); }
      r(cx - w / 2, y, w, 1, m, l); r(cx - w * 0.34, y + 1, w * 0.6, 1, m, l - 1);
    }
    // a fir in tiers, lit on the left; snow = [ramp, level]
    function fir(cx, base, h, m, l, snow) {
      cx = rd(cx); r(cx, base - 3, 2, 3, m, l - 1); const tiers = Math.max(3, rd(h / 8)); let y = rd(base - h);
      for (let t = 0; t < tiers; t++) {
        const th = rd((h - 3) / tiers) + 2, wide = 2 + (t + 1) * h * 0.24 / tiers * 1.25;
        for (let j = 0; j < th; j++) { const g = Math.max(0, wide * (j + 1) / th + (R() - 0.5) * 1.2); each(cx - g, y + j, g * 2 + 1, 1, (k, x) => { M[k] = m; K[k] = 0; L[k] = l + (x < cx - g * 0.25 ? 1 : 0) - (j === th - 1 ? 0.7 : 0) - (j < 2 && t ? 1 : 0); if (snow && t + j > 0 && j >= th - 4 && j < th - 1 && x < cx + g * 0.45 && noise(x * 0.5, y + j + t) > 0.42) { M[k] = snow[0]; L[k] = snow[1] - (x > cx ? 1 : 0); } }); }
        y += th - 2;
      }
    }
    // a dry stone wall; snow = a ramp for the caps lying on some of the stones
    function stones(X, Y, w, h, cs, m, lo, hi, snow) {
      each(X, Y, w, h, (k, x, y) => {
        const ch = cs * 0.72, gi = Math.floor(x / cs), gj = Math.floor(y / ch); let a = 1e9, b = 1e9, sx = 0, sy = 0, id = 0;
        for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) { const px = (i + 0.5 + (hv(i, j) - 0.5) * 0.7 + (j & 1 ? 0.25 : -0.25)) * cs, py = (j + 0.5 + (hv(i + 60, j) - 0.5) * 0.5) * ch, d = Math.sqrt((x - px) ** 2 + ((y - py) * 1.3) ** 2); if (d < a) { b = a; a = d; sx = px; sy = py; id = hv(i + 9, j + 31); } else if (d < b) b = d; }
        const t = 0.5 - (y - sy) / ch * 0.75 - (x - sx) / cs * 0.4; M[k] = m; K[k] = 0; L[k] = b - a < 1.5 ? 0.3 : lo + (hi - lo) * Math.max(0, Math.min(1, t)) + (id - 0.5) * 0.9;
        if (snow !== undefined && b - a >= 1.5 && id > 0.42 && (y - sy) / ch < -0.2) { M[k] = snow; L[k] = 3; }
      });
    }
    function mirror() { for (let y = 0; y < H; y++) for (let x = 0; x < 16; x++) { const a = y * W + x, b = y * W + W - 1 - x; M[b] = M[a]; L[b] = L[a]; K[b] = K[a]; } }
    // levels to colours: a checker row only where two steps meet. back = a picture that must stay behind the play: its light
    // colours are held down, so a platform, an animal or a bubble is always the brightest thing near it
    function develop(back) {
      const out = new Uint32Array(n), lum = (a, g, b) => 0.299 * a + 0.587 * g + 0.114 * b;
      const hold = (v) => {   // (darker the painter's way: yellow falls toward orange, white toward blue)
        const a = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255, l = lum(a, g, b); if (!back || l <= 98) return v;
        const to = 98 + (l - 98) * 0.6, q = to / l, w = Math.max(0, Math.min(1, (a - b) / 90)), A = a * Math.pow(q, 1.1 - 0.5 * w), G = g * Math.pow(q, 1.05), B = b * Math.pow(q, 0.6 + 0.75 * w), z = to / lum(A, G, B);
        return ((255 << 24) | (Math.min(255, Math.round(B * z)) << 16) | (Math.min(255, Math.round(G * z)) << 8) | Math.min(255, Math.round(A * z))) >>> 0;
      };
      const rows = ramps.map((c) => c.map(hold)), mids = twins.map((t) => t && t.map((c) => c.map(hold)));
      for (let k = 0; k < n; k++) {
        const odd = ((k & 255) + (k >> 8)) & 1, w = K[k] + (odd ? 0.05 : 0), t = mids[M[k]], c = !t || w < 0.24 ? rows[M[k]] : w < 0.62 ? t[0] : t[1], v = L[k], i = Math.floor(v), f = v - i;
        const q = f > 0.55 || (f > 0.46 && odd) ? i + 1 : i; out[k] = c[q < 0 ? 0 : q >= c.length ? c.length - 1 : q];
      }
      return out;
    }
    return { R, ramp, glow, clip, p, each, r, add, light, shaft, art, line, noise, hv, tiles, boards, cyl, ball, rock, stones, peak, cloud, fir, mirror, develop, M, L, K };
  }

  // ------------------------------------------------------------------ 민트: 때밀이방 (the scrub room)
  function paintScrub(s) {
    const { R, r, p, add, light, shaft, art, line, noise, hv, each } = s;
    const TL = s.ramp('0a1826 0f2935 163e47 205a5a 33786c 5a9e88 98ccae', '121824 1f2a30 31403c 4c5844 757850 a89e6c dccf98'), ST = s.ramp('0f1626 1e2f42 35506a 5a7c92 90b2be d0e6e8'), GL = s.glow('10303f 184a5a 266672 3f8890 6cb0ac a8d8c8');
    const INK = s.glow('0a1220 122030'), BED = s.ramp('24122c 43203e 6c3452 98526a c08088 e4b4ac'), CLOTH = s.ramp('2c3a48 566a74 8a9c9c bccac0 eef0dc'), RUB = s.ramp('241020 451a28 6e2a30 98443c c0705a'), LAMP = s.glow('8a6a44 d8a85c f8dc90 fff8d8'), GOLD = s.ramp('2c2030 5c4038 947040 cca458 f0d888');
    const MIT = [s.ramp('0c2c2c 14503c 257a48 4ca45c 90cc7c'), s.ramp('3a1c38 6e2e50 a84a68 d47c8a f0b0ac'), s.ramp('3a2a28 74502c b08038 dcb050 f4dc90'), s.ramp('14204a 26407a 4068a4 6c98c8 a8c8e0')];
    s.tiles(0, 0, 256, 108, 8, 8, TL, 2.3, { vary: 0.35, edge: 0.75, joint: 1.1, glint: 0.1 });
    s.tiles(0, 108, 256, 100, 16, 8, TL, 1.7, { brick: 1, vary: 0.35, edge: 0.6, joint: 1, glint: 0.06 });
    // the band between them
    r(16, 105, 224, 9, INK, 0); r(16, 106, 224, 7, TL, 1.4); r(16, 106, 224, 1, TL, 3.6); for (let x = 17; x < 240; x += 9) { art(x, 107, ['..#..', '.#o#.', '#ooo#', '.#o#.', '..#..'], { '#': [MIT[0], 1.7], o: [MIT[0], 3] }); p(x + 6, 109, GOLD, 2.4); }
    // ---- glass bricks: the pale outside
    r(66, 29, 124, 42, INK, 0); r(67, 30, 122, 40, ST, 1.8); r(67, 30, 122, 1, ST, 3); add(66, 71, 124, 4, -0.9);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 10; i++) {
      const x = 69 + i * 12, y = 32 + j * 12, a = hv(i, j + 70), l = 1.7 + (2 - j) * 0.45 - Math.abs(i - 3.5) * 0.12 + (a - 0.5) * 0.9; r(x, y, 11, 11, INK, 1); r(x + 1, y + 1, 9, 9, GL, l); r(x + 1, y + 1, 9, 1, GL, l + 1); r(x + 1, y + 1, 1, 9, GL, l + 1); r(x + 9, y + 2, 1, 8, GL, l - 1); r(x + 2, y + 9, 8, 1, GL, l - 1);
      for (let q = 0; q < 5; q++) { p(x + 7 - q, y + 3 + q, GL, l + 1.4); if (q < 3) p(x + 8 - q, y + 5 + q, GL, l + 1); }
    }
    // ---- pipes under the ceiling
    each(16, 11, 224, 9, (k, x, y) => { s.M[k] = ST; s.L[k] = [0.8, 2.6, 3.8, 3.2, 2.6, 2.1, 1.6, 1.1, 0.5][y - 11]; }); r(16, 10, 224, 1, INK, 0); r(16, 20, 224, 1, INK, 0);
    each(16, 23, 224, 4, (k, x, y) => { s.M[k] = RUB; s.L[k] = [2.4, 3.2, 1.8, 0.8][y - 23]; }); r(16, 27, 224, 1, INK, 0);
    for (const x of [40, 104, 146, 212]) { r(x - 1, 8, 9, 14, INK, 0); each(x, 9, 7, 12, (k, X, y) => { s.M[k] = ST; s.L[k] = 4.2 - (y - 9) * 0.3 - (X > x + 4 ? 0.8 : 0); }); p(x + 1, 11, ST, 1); p(x + 5, 11, ST, 1); p(x + 1, 18, ST, 0.6); p(x + 5, 18, ST, 0.6); }
    for (const x of [27, 223]) { r(x - 1, 20, 7, 40, INK, 0); s.cyl(x, 20, 5, 40, ST, 0.8, 4); r(x - 2, 38, 9, 5, INK, 0); s.cyl(x - 1, 39, 7, 3, ST, 1.4, 4.6); s.ball(x + 2, 52, 8, INK, 0, 0); each(x - 5, 45, 15, 15, (k, X, y) => { const d = Math.sqrt((X - x - 2) ** 2 + (y - 52) ** 2), a = Math.atan2(y - 52, X - x - 2); if (d < 7.3 && (d > 4.8 || d < 1.9 || Math.abs(Math.sin(a * 1.5)) < 0.32)) { s.M[k] = RUB; s.L[k] = 2.4 - (X - x - 2) * 0.12 - (y - 52) * 0.17 + (d < 1.9 ? 1 : 0); } }); }
    // ---- the line of scrub mitts
    const sag = (x) => 78 + 5 * (1 - ((x - 128) / 112) ** 2); for (let x = 16; x < 240; x++) p(x, sag(x), INK, 1);
    const mitt = ['.kkkkkkkkkk.', 'kLWWWWWWWWdk', 'kWWWWWWWWWdk', 'kkkkkkkkkkkk', 'kLhhhhhhhhdk', 'kLhmhmhmhmdk', 'kLhhhhhhhhdk', 'kLmhmhmhmhdk', 'kLhhhhhhhhdk', 'kLhmhmhmhmdk', 'kLhhhhhhhhdk', 'kLmhmhmhmhdk', 'khhhhhhhhddk', '.kdddddddkk.', '..kkkkkkkk..'];
    [[22, 0], [42, 1], [80, 2], [164, 0], [202, 3], [222, 1]].forEach(([x, m], i) => {
      const y = Math.round(sag(x + 6)), c = MIT[m]; art(x, y + (i % 3 === 1 ? 1 : 0), mitt, { k: [INK, 0], W: [CLOTH, 2.4], L: [c, 3.3], h: [c, 2.4], m: [c, 1.8], d: [c, 1.2] }, i & 1);
      r(x + 2, y - 3, 2, 5, GOLD, 2.6); r(x + 8, y - 3, 2, 5, GOLD, 2.6); p(x + 3, y - 2, GOLD, 1); p(x + 9, y - 2, GOLD, 1);
    });
    // ---- the lit sign: 세신
    r(107, 86, 42, 20, INK, 0); r(108, 87, 40, 18, ST, 2.6); r(108, 87, 40, 1, ST, 4); r(110, 89, 36, 14, INK, 1); r(111, 90, 34, 12, LAMP, 1); r(111, 90, 34, 6, LAMP, 1.6);
    const G = { '#': [RUB, 1] }; art(114, 90, ['......#.#', '..#...#.#', '..#...#.#', '..#.###.#', '..#...#.#', '.#.#..#.#', '.#.#..#.#', '#...#.#.#', '......#.#', '......#.#', '......#.#'], G);
    art(131, 90, ['..#....#.', '..#....#.', '..#....#.', '.#.#...#.', '#...#..#.', '.......#.', '.........', '.#.......', '.#.......', '.#.......', '.#######.'], G);
    // ---- the steel rack: bottles, towels, soap
    r(110, 117, 36, 82, INK, 0); r(111, 118, 34, 80, TL, 0.6);
    for (const y of [137, 157, 177]) { r(111, y, 34, 3, ST, 2); r(111, y, 34, 1, ST, 3); r(111, y + 3, 34, 1, INK, 0); }
    for (const x of [109, 144]) { r(x, 115, 3, 85, INK, 0); r(x + 1, 115, 1, 84, ST, 3.6); }
    r(108, 114, 40, 3, INK, 0); r(109, 114, 38, 2, ST, 2); r(109, 114, 38, 1, ST, 2.8);
    const bottle = ['..kkk..', '..kck..', '.kkkkk.', 'kLbbbdk', 'kLbbbdk', 'kWWWWWk', 'kWaaaWk', 'kWWWWWk', 'kLbbbdk', 'kLbbbdk', 'kLbbbdk', 'kkkkkkk'];
    [[113, 125, 0], [121, 125, 2], [129, 125, 1], [137, 125, 3]].forEach(([x, y, m]) => art(x - 1, y, bottle, { k: [INK, 0], c: [CLOTH, 3], L: [MIT[m], 3.6], b: [MIT[m], 2.6], d: [MIT[m], 1.4], W: [CLOTH, 2.6], a: [MIT[m], 1.6] }));
    for (const [x, y, m] of [[113, 152, 1], [113, 147, 0], [113, 142, 3], [129, 152, 0], [129, 147, 1]]) { r(x, y - 1, 15, 6, INK, 0); r(x + 1, y, 13, 4, MIT[m], 1.6); r(x + 1, y, 13, 1, MIT[m], 2); r(x + 1, y + 2, 12, 1, MIT[m], 1.3); r(x + 12, y + 1, 2, 2, MIT[m], 1.5); }
    for (const [x, y] of [[114, 172], [123, 172], [118, 167], [133, 172]]) { r(x, y, 9, 5, INK, 0); r(x + 1, y + 1, 7, 3, CLOTH, 2.6); r(x + 1, y + 1, 7, 1, CLOTH, 3.6); r(x + 3, y + 2, 3, 1, MIT[0], 2.6); }
    const pail = ['.kkkkkkkkkkkkkk.', 'kLLbbbbbbbbbbddk', 'kkkkkkkkkkkkkkkk', '.kLbbbbbbbbbbdk.', '.kLbbbbbbbbbbdk.', '.kLbbbbbbbbbddk.', '..kLbbbbbbbbdk..', '..kLbbbbbbbbdk..', '..kLbbbbbbbddk..', '..kkkkkkkkkkkk..'];
    art(112, 188, pail, { k: [INK, 0], L: [MIT[2], 3.4], b: [MIT[2], 2.2], d: [MIT[2], 1.2] }); art(128, 188, pail, { k: [INK, 0], L: [MIT[1], 3], b: [MIT[1], 1.9], d: [MIT[1], 1] });
    // ---- the floor, small wet tiles
    r(16, 189, 94, 11, INK, 0); r(148, 189, 92, 11, INK, 0); for (const [x, w] of [[16, 93], [149, 91]]) s.tiles(x, 190, w, 10, 5, 5, TL, 1.4, { vary: 0.7, edge: 0.5, joint: 0.8 });
    // ---- two scrub beds with a rolled towel and a pillow
    for (const [X, f] of [[30, 0], [158, 1]]) {
      const w = 68; r(X + 3, 181, w - 6, 18, INK, 0); for (const x of [X + 6, X + w - 10]) { s.cyl(x, 178, 4, 20, ST, 0.8, 4); r(x - 1, 197, 6, 2, ST, 1.6); } r(X + 10, 190, w - 20, 2, ST, 1.8); r(X + 10, 190, w - 20, 1, ST, 2.8);
      each(X, 164, w, 17, (k, x, y) => { const e = y < 166 ? 2 - (y - 164) : y > 178 ? y - 178 : 0; if (x < X + e || x >= X + w - e) return; if (y === 164 || y === 180 || x === X + e || x === X + w - 1 - e) { s.M[k] = INK; s.L[k] = 0; s.K[k] = 0; return; } const v = y - 165, b = (x - X) % 11; s.M[k] = BED; s.K[k] = 0; s.L[k] = v < 4 ? 2.2 - (v === 3 ? 0.8 : 0) : v === 4 ? 0.3 : 1.6 - (v - 5) * 0.1 - (b === 0 ? 1.1 : b === 1 ? -0.5 : 0) - (v > 12 ? 0.8 : 0); });
      const px = f ? X + 47 : X + 4; art(px, 157, ['..kkkkkkkkkkkkk..', '.kLLWWWWWWWWWWdk.', 'kLWWWWWWWWWWWWWdk', 'kWWWWWWWWWWWWWddk', 'kWWwWWwWWwWWwWddk', '.kddddddddddddkk.', '..kkkkkkkkkkkkk..'], { k: [INK, 0], L: [CLOTH, 1.2], W: [CLOTH, 0.9], w: [CLOTH, 0.4], d: [CLOTH, 0.1] });
      const tx = f ? X + 10 : X + 42; art(tx, 156, ['...kkkkkkkkk....', '.kkLLLLLLLLLkk..', 'kLhhhhhhhhhhhhk.', 'khhkkhhhhhhhhhk.', 'khkhhkhhhhhhhdk.', 'khkkhkhhhhhhhdk.', 'khhhhkhhhhhhddk.', '.kkkkkdddddddkk.', '....kkkkkkkkk...'], { k: [INK, 0], L: [MIT[f ? 3 : 0], 2.6], h: [MIT[f ? 3 : 0], 1.9], d: [MIT[f ? 3 : 0], 1] });
    }
    // ---- the big rubber tub and its dipper, a round mirror
    for (const [cx, cy] of [[34, 132], [222, 132]]) { s.ball(cx, cy, 13, INK, 0, 0); s.ball(cx, cy, 12, GOLD, 0.8, 3.6); s.ball(cx, cy, 10, INK, 0, 0); each(cx - 9, cy - 9, 19, 19, (k, x, y) => { if ((x - cx) ** 2 + (y - cy) ** 2 > 86) return; const d = x - cx + y - cy; s.M[k] = GL; s.L[k] = 1.5 - (y - cy) * 0.05 + (d > -7 && d < -2 ? 1.3 : d === 0 ? 1.2 : 0); }); }
    // ---- light: two enamel lamps on long cords
    light(128, 96, 44, 24, 1, 0.2); light(128, 48, 96, 46, 0.7);
    for (const x of [64, 192]) {
      shaft(x - 11, 104, 23, 92, 0, 0.56, 0.75, 0.66); light(x, 112, 46, 40, 1.1, 0.8); light(x, 172, 48, 20, 0.7, 0.4);
      r(x, 28, 1, 64, INK, 0); art(x - 13, 91, ['...........kkkkk...........', '..........kLLLddk..........', '........kkLLSSSddkk........', '......kkLLSSSSSSSddkk......', '....kkLLSSSSSSSSSSSddkk....', '..kkLLSSSSSSSSSSSSSSSddkk..', '.kLLSSSSSSSSSSSSSSSSSSSddk.', 'kkkkkkkkkkkkkkkkkkkkkkkkkkk', '.....kooooyyyYyyyooook.....', '......kooooyyyyyooook......', '........kkooooookkk........'], { k: [INK, 0], L: [MIT[0], 4], S: [MIT[0], 2.6], d: [MIT[0], 1.4], o: [LAMP, 0.4], y: [LAMP, 1.6], Y: [LAMP, 3] });
    }
    each(0, 0, 256, 208, (k, x, y) => { if (s.M[k] !== GL && s.M[k] !== LAMP) s.L[k] -= Math.max(0, 34 - y) / 34 * 0.6 + Math.max(0, Math.abs(x - 128) - 88) / 24 * 0.4; });
    return () => {   // the frame: glazed pillars with a steel guard
      s.tiles(0, 0, 16, 208, 8, 8, TL, 3.1, { vary: 0.4, edge: 0.8, joint: 1.3, glint: 0.2 }); for (let y = 24; y < 208; y += 64) { r(0, y, 16, 8, INK, 0); r(0, y + 1, 16, 6, MIT[0], 1.6); r(0, y + 1, 16, 1, MIT[0], 3); for (const x of [2, 10]) art(x, y + 2, ['.#.', '###', '.#.'], { '#': [GOLD, 3] }); }
      r(12, 0, 4, 208, ST, 2.4); r(12, 0, 1, 208, ST, 3.8); r(11, 0, 1, 208, INK, 0); for (let y = 12; y < 208; y += 32) p(13, y, ST, 1);
      s.mirror(); s.tiles(16, 0, 224, 8, 8, 8, TL, 3, { vary: 0.4, edge: 0.7, joint: 1.3, glint: 0.2 });
    };
  }

  // ------------------------------------------------------------------ 분홍: 대욕장 (the grand bath at sunset)
  function paintHall(s) {
    const { R, r, p, add, light, shaft, art, line, noise, hv, each } = s;
    const ST = s.ramp('170f2c 251839 382449 50345a 6e4a6a 93687c b89090 dcbca8'), GOLD = s.ramp('2c1a36 5a3440 8c5a48 bc8a54 e8c47c'), INK = s.glow('130c26 1e1436');
    const SKY = s.glow('332660 4e3370 703f78 935079 b46a78 cc8878 f0c890'), FAR = s.glow('46336c 5f4078 7e5080'), LEAF = s.ramp('121a30 1b2e3e 284a48 40704e 6c985a a0bc70'), PET = s.ramp('5a3056 8c4a6c bc7088 e4a4a8'), WAT = s.ramp('1f1a44 2a2c5c 3b4676 587296 88a8b8');
    // ---- the wall in big blocks
    s.tiles(0, 0, 256, 208, 20, 12, ST, 2.1, { brick: 1, vary: 0.45, edge: 0.55, joint: 1 });
    // ---- three arched windows on the evening
    const arch = (cx, sy, q, bot, fn) => each(cx - q - 1, sy - q - 1, q * 2 + 3, bot - sy + q + 1, (k, x, y) => { const dx = x - cx, dy = Math.min(0, y - sy), d = Math.sqrt(dx * dx + dy * dy); if (d <= q + 0.3) fn(k, x, y, d, Math.atan2(-dy, dx)); });
    for (const cx of [64, 128, 192]) {
      arch(cx, 56, 30, 126, (k, x, y, d, a) => { const g = y < 56 ? Math.floor(a / 3.1416 * 11) : 20 + Math.floor((y - 56) / 10), e = y < 56 ? Math.abs((a / 3.1416 * 11) % 1) * 8 < 1 : (y - 56) % 10 === 0; s.M[k] = ST; s.L[k] = d > 29.3 ? 0.6 : e ? 2.2 : 3.6 + (hv(g, cx) - 0.5) * 0.8 + (d > 28 ? 0.8 : 0) - (x > cx ? 0.5 : 0); });
      arch(cx, 56, 24, 122, (k, x, y, d) => { s.M[k] = GOLD; s.L[k] = d > 23.2 ? 0.4 : x < cx ? 1.7 : 2.7; });
      arch(cx, 56, 22, 121, (k) => { s.M[k] = INK; s.L[k] = 0; });
      arch(cx, 56, 21, 120, (k, x, y) => { s.M[k] = SKY; s.L[k] = Math.max(0, (y - 34) / 74 * 5.4); });
      s.clip(cx - 21, 34, 43, 86);
      const inWin = (fn) => { const keep = new Map(); each(cx - 21, 34, 43, 86, (k, x, y) => { const dy = Math.min(0, y - 56); if (Math.sqrt((x - cx) ** 2 + dy * dy) > 21.3) keep.set(k, [s.M[k], s.L[k]]); }); fn(); for (const [k, v] of keep) { s.M[k] = v[0]; s.L[k] = v[1]; } };
      inWin(() => {
        if (cx === 192) { s.ball(200, 88, 9, SKY, 6, 6); s.cloud(184, 74, 30, SKY, 2.4); s.cloud(206, 62, 22, SKY, 1.3); }
        if (cx === 128) { s.cloud(118, 60, 28, SKY, 1.4); s.cloud(140, 80, 30, SKY, 3); }
        if (cx === 64) { s.cloud(74, 84, 34, SKY, 3); s.cloud(54, 64, 20, SKY, 1.5); }
        for (let x = cx - 21; x <= cx + 21; x++) { const h = 14 + noise(x * 0.07, 1) * 16; r(x, 120 - h, 1, h, FAR, 2); const g = 6 + noise(x * 0.13, 4) * 11; r(x, 120 - g, 1, g, FAR, 0.6 + (noise(x * 0.4, 7) > 0.55 ? 0.5 : 0)); }
        if (cx === 128) art(116, 82, ['............k............', '...........kkk...........', '..........kkkkk..........', '.....k..kkkkkkkkk..k.....', '......kkkkkkkkkkkkk......', '..........kkkkk..........', '..........kykyk..........', '...k..kkkkkkkkkkkkk..k...', '....kkkkkkkkkkkkkkkkk....', '.........kkkkkkk.........', '.........kykykyk.........', '.k..kkkkkkkkkkkkkkkkk..k.', '..kkkkkkkkkkkkkkkkkkkkk..', '........kkkkkkkkk........', '........kykkykkyk........', '........kykkykkyk........', '........kkkkkkkkk........'], { k: [FAR, 0], y: [SKY, 5] });
        if (cx === 64) { line(42, 44, 62, 54, INK, 1); line(42, 45, 58, 53, INK, 0); line(54, 50, 66, 48, INK, 1); line(48, 47, 54, 60, INK, 1); line(62, 54, 72, 62, INK, 1); for (const [X, Y, q] of [[45, 44, 4], [52, 42, 4], [58, 48, 5], [66, 47, 4], [70, 60, 4], [55, 60, 4], [48, 52, 3], [76, 63, 3]]) for (let i = 0; i < q * 7; i++) { const a = R() * 6.28, d = R() * q, x = X + Math.cos(a) * d * 1.2, y = Y + Math.sin(a) * d; r(x, y, 2, 2, PET, 2.2 - Math.sin(a) * d * 0.3 + (R() - 0.5)); } for (const [X, Y] of [[60, 76], [72, 92], [52, 98], [66, 104]]) p(X, Y, PET, 3); }
      });
      s.clip();
      r(cx, 35, 1, 85, INK, 0); for (const y of [56, 78, 100]) r(cx - 21, y, 43, 1, INK, 0); for (const a of [0.8, 1.2, 1.94, 2.34]) line(cx, 56, cx + Math.cos(a) * 20.5, 56 - Math.sin(a) * 20.5, INK, 0); s.ball(cx, 56, 5, INK, 0, 0); s.ball(cx, 56, 4, GOLD, 1.4, 3.6);
      r(cx - 27, 121, 55, 6, INK, 0); r(cx - 26, 121, 53, 4, ST, 2.7); r(cx - 26, 121, 53, 1, ST, 3.6); add(cx - 26, 127, 53, 4, -0.9);
    }
    // ---- cornice
    r(16, 0, 224, 21, ST, 1.6); r(16, 13, 224, 2, GOLD, 1.8); r(16, 13, 224, 1, GOLD, 2.8); r(16, 15, 224, 1, INK, 0); for (let x = 18; x < 240; x += 8) { r(x, 17, 5, 4, ST, 3); r(x, 17, 5, 1, ST, 4); r(x + 5, 17, 1, 4, INK, 0); } r(16, 21, 224, 1, INK, 0); add(16, 22, 224, 4, -1);
    // ---- the lower wall: a band of waves in mosaic
    r(16, 134, 224, 1, GOLD, 2.4); r(16, 135, 224, 1, INK, 0); s.tiles(16, 136, 224, 14, 4, 4, WAT, 1.2, { vary: 0.5, edge: 0.3, joint: 0.8 });
    for (let x = 16; x < 240; x += 16) art(x, 138, ['.....####.......', '...##....#......', '..#...##..#.....', '.#...#..#.#....#', '#....#...#....#.', '......#.....##..', '.......#####....'], { '#': [WAT, 3.2] });
    r(16, 150, 224, 1, INK, 0); r(16, 151, 224, 1, GOLD, 1.7);
    // ---- fluted columns
    const column = (x, w) => {
      r(x - 1, 34, w + 2, 144, INK, 0); s.cyl(x, 44, w, 126, ST, 1.7, 5); for (let i = 2; i < w - 1; i += 3) { add(x + i, 46, 1, 120, -1.3); add(x + i + 1, 46, 1, 120, 0.35); }
      r(x - 4, 30, w + 8, 4, INK, 0); r(x - 3, 30, w + 6, 3, ST, 4); r(x - 3, 30, w + 6, 1, ST, 5.4);
      each(x - 3, 34, w + 6, 10, (k, X, y) => { const u = (X - x - w / 2 + 0.5) / (w / 2 + 3), j = y - 34; if (Math.abs(u) > 1 - j * 0.045) { s.M[k] = INK; s.L[k] = 0; return; } s.M[k] = GOLD; s.L[k] = 2.3 - u * 0.9 - (j % 5 === 4 ? 1.4 : 0) + ((X + (j > 4 ? 2 : 0)) % 4 === 0 ? 1 : 0); });
      r(x - 1, 44, w + 2, 2, GOLD, 1.4); r(x - 1, 44, w + 2, 1, GOLD, 2.9);
      for (const [d, y, h, l] of [[1, 166, 4, 4], [3, 170, 4, 3.4], [5, 174, 8, 3]]) { r(x - d - 1, y, w + d * 2 + 2, h + 1, INK, 0); s.cyl(x - d, y, w + d * 2, h, ST, 1.8, l + 1.2); r(x - d, y, w + d * 2, 1, ST, l + 1); }
      add(x + w + 1, 46, 4, 120, -0.9);
    };
    column(89, 14); column(153, 14); column(17, 8); column(231, 8);
    // ---- the lion spout and its bowl
    r(112, 129, 33, 32, INK, 0); r(113, 130, 31, 30, ST, 2.4); r(113, 130, 31, 1, ST, 4); r(114, 131, 29, 28, INK, 0); r(115, 132, 27, 26, ST, 1.6);
    art(117, 132, ['.....mmmmmmmmm.....'.padEnd(23, '.'), '...mmMmMMMMMmMmm...'.padEnd(23, '.'), '..mMmMmmMMMmmMmMm..'.padEnd(23, '.')].slice(0, 0), {});
    art(116, 133, ['......mMmMmMmMmMm......'.slice(0, 25), '...mMmMMMMmMmMMMMmMm...', '..mMMmMhhhhhhhhhMmMMm..', '.mMmMhhHHhhhhhHHhhMmMm.', '.mMMhhHhhhhHhhhhHhhMMm.', 'mMmMhhkkkhhHhhkkkhhMmMm', 'mMMhhhkykhhHhhkykhhhMMm', 'mmMhhhhhhhHHHhhhhhhhMmm', 'mMmMhhhhhHHHHHhhhhhMmMm', '.mMMhhhhhhkkkhhhhhhMMm.', '.mMmhhhHhhhkhhhHhhhmMm.', 'mMMmMhhHHkkkkkHHhhMmMMm', '.mmMMhhhkkkkkkkhhhMMmm.', '..mMmMhhhkkkkkhhhMmMm..', '...mMMMhhhkkkhhhMMMm...', '....mmMMMhhhhhMMMmm....', '......mmMMMMMMMmm......', '........mmmmmmm........'], { m: [GOLD, 0.8], M: [GOLD, 2.2], h: [GOLD, 2.7], H: [GOLD, 3.8], k: [INK, 0], y: [SKY, 6] });
    for (let j = 0; j < 29; j++) { const w = 5 + (j > 20 ? 1 : 0); for (let i = 0; i < w; i++) p(125 + i, 146 + j, WAT, 2 + ((i * 3 + j) % 5 < 2 ? 1.6 : 0) - (i === w - 1 ? 0.8 : 0)); }
    // ---- the floor: polished squares in perspective, then the bowl on it
    r(16, 181, 224, 19, INK, 0);
    for (let y = 182; y < 200; y++) { const t = (y - 181) / 19, wide = 12 + t * 22, row = y < 185 ? 0 : y < 190 ? 1 : 2, first = y === 182 || y === 185 || y === 190; each(16, y, 224, 1, (k, x) => { const q = (x - 128) / wide + 40, i = Math.floor(q), e = (q - i) * wide < 1; s.M[k] = ST; s.L[k] = ((i + row) & 1 ? 2.7 : 1.5) + (first ? 0.7 : 0) - (e ? 0.8 : 0); s.K[k] = 0; }); }
    each(70, 166, 117, 34, (k, x, y) => {
      const u = (x - 128) / 57, rim = y < 176; if (rim) { const d = u * u + ((y - 172) / 5) ** 2; if (d > 1.06) return; s.K[k] = 0; if (d > 0.98) { s.M[k] = INK; s.L[k] = 0; } else if (d > 0.72 && !(y > 172 && d < 0.8)) { s.M[k] = ST; s.L[k] = 4 - u * 0.8 + (y > 173 ? 0.6 : -0.6); } else { s.M[k] = WAT; s.L[k] = 1.3 + ((x * 3 + y * 7) % 11 < 3 ? 0.8 : 0) + (Math.abs(x - 128) < 9 ? 1 : 0); } return; }
      const t = (y - 176) / 23, w = 56 * Math.sqrt(Math.max(0, 1 - t * t * 0.72)), q = (x - 128) / w; if (Math.abs(q) > 1) return; s.K[k] = 0;
      if (Math.abs(q) > 0.975 || y === 199) { s.M[k] = INK; s.L[k] = 0; return; }
      const g = Math.asin(q) / 1.5708 * 9, f = Math.abs(g - Math.round(g)); s.M[k] = ST; s.L[k] = 3.6 - q * 1.1 - t * 1.9 - (f > 0.42 ? 1.3 : f < 0.12 ? -0.5 : 0) + (y < 178 ? -1.4 : 0);
    });
    // ---- ferns in urns
    for (const X of [42, 214]) {
      for (let i = 0; i < 13; i++) { const a = -2.9 + i * 0.216, n = 21 + (i * 7) % 8; for (let q = 0; q < n; q++) { const t = q / n, x = X + Math.cos(a) * q * 0.95, y = 172 + Math.sin(a) * q * 1.15 + t * t * 15; p(x, y, LEAF, 2.4 + (a < -1.6 ? 0.9 : 0) - t * 0.4); if (q > 3 && q % 2) { p(x - 1, y + 1, LEAF, 1.6); p(x + 1, y + 1, LEAF, 2.6); p(x, y + 2, LEAF, 1); } } }
      art(X - 9, 171, ['kkkkkkkkkkkkkkkkkkk', 'kLGGGGGGGGGGGGGGgdk', 'kkkkkkkkkkkkkkkkkkk', '.kLSSSSSSSSSSSssdk.', '.kLSSSSSSSSSSSssdk.', '.kGLGGLGGLGGLGgggk.', '..kLSSSSSSSSSssdk..', '..kLSSSSSSSSSssdk..', '...kLSSSSSSSssdk...', '....kLSSSSSssdk....', '.....kkkkkkkkk.....', '....kLSSSSSssdk....', '...kLSSSSSSSssdk...', '...kkkkkkkkkkkkk...'], { k: [INK, 0], L: [ST, 5.6], S: [ST, 4], s: [ST, 3], d: [ST, 2], G: [GOLD, 2.8], g: [GOLD, 1.4] });
    }
    // ---- ivy down the columns, petals on the floor
    for (const [X, n] of [[84, 34], [106, 26], [150, 30], [171, 38]]) for (let q = 0; q < n; q++) { const x = X + Math.sin(q * 0.5 + X) * 2; r(x, 36 + q, 2, 1, LEAF, 1.4); if (q % 3 === 0) { r(x - 2, 36 + q, 3, 2, LEAF, 2.8); p(x - 2, 36 + q, LEAF, 4); r(x + 2, 37 + q, 2, 2, LEAF, 2); } if (q % 9 === 4) { r(x - 1, 37 + q, 2, 2, PET, 1.6); p(x - 1, 37 + q, PET, 3); } }
    // ---- sunset through the glass: long shafts to the lower right
    for (const cx of [64, 128, 192]) for (const o of [-20, 1]) shaft(cx + o + 2, 78, 18, 122, 0.52, 0.02, 1.05);
    light(200, 90, 60, 50, 0.7); light(128, 170, 60, 30, 0.6);
    for (const [x, y] of [[58, 188], [63, 193], [84, 186], [196, 190], [203, 186], [186, 195], [224, 194], [30, 190], [118, 171], [138, 173], [110, 172]]) { r(x, y, 2, 1, PET, 2.4); p(x, y, PET, 3); }
    each(16, 8, 224, 192, (k, x, y) => { if (s.M[k] !== SKY && s.M[k] !== FAR) s.L[k] -= Math.max(0, 40 - y) / 40 * 0.7 + Math.max(0, Math.abs(x - 128) - 84) / 28 * 0.5; });
    return () => {   // the frame: a fluted column on each side, a cornice above
      s.cyl(0, 0, 16, 208, ST, 2, 5); for (let x = 2; x < 15; x += 4) { add(x, 0, 1, 208, -1.5); add(x + 1, 0, 1, 208, 0.4); }
      for (let y = 26; y < 208; y += 60) { r(0, y - 1, 16, 10, INK, 0); s.cyl(0, y, 16, 8, GOLD, 0.8, 3); r(0, y, 16, 1, GOLD, 3.4); r(0, y + 3, 16, 1, GOLD, 1); for (let x = 2; x < 15; x += 4) p(x, y + 5, PET, 3); }
      s.mirror(); r(16, 0, 224, 8, ST, 3); r(16, 0, 224, 1, ST, 4); r(16, 4, 224, 1, GOLD, 2.8); r(16, 5, 224, 1, GOLD, 1.4); for (let x = 16; x < 240; x += 16) r(x + 15, 0, 1, 4, ST, 1.4);
    };
  }

  // ------------------------------------------------------------------ 하늘: 눈 오는 노천탕 (the open-air spring in the snow)
  function paintSnow(s) {
    const { R, r, p, add, light, art, line, noise, hv, each } = s;
    const SKY = s.glow('0b0d2a 13153c 1c1e50 2a2a64 3e3876 584a88 78609a 9c7ca8'), STAR = s.glow('4a4c8c 8486c4 d4d6f4'), MOON = s.glow('6e6a9c 9490b4 bab4c6 dcd6d4'), INK = s.glow('090b22 111434');
    const MT = s.ramp('171b46 1f2658 2a356c 3a4882 5464a0'), SN = s.ramp('242b5c 38427a 525f98 727fb2 98a4cc c8d0ea', '33244a 56385a 885a62 b88068 dca87c f4d8a8'), FIR = s.ramp('0a1130 101b3c 18284a 24395a 365070', '1c1530 2c2438 46383e 6a5444 947852');
    const WD = s.ramp('120d24 20172f 32263f 48374e 645066', '1e1022 3a1f2a 623630 8f5738 c08a50'), RK = s.ramp('121330 1f2146 30345e 474c7a 646b98 8890b6', '241630 43293a 6c4440 98684a c4965e e4c48c'), TILE = s.ramp('0d1030 181c44 262c58 383f70 505a8c');
    const PAP = s.glow('5a2c38 8e4a3a ba703e d89a50 f0cc80'), RED = s.glow('3c1430 6c2038 a03840 c86048 eca060'), WT = s.glow('0d1434 142048 1e3060 2f4680 5068a4 8c9cc8'), REF = s.glow('4a2c48 7a4648 a87050');
    each(0, 0, 256, 208, (k, x, y) => { s.M[k] = SKY; s.L[k] = Math.min(6.6, y / 128 * 6.4) + (noise(x * 0.03 - y * 0.035, y * 0.05 + 4) > 0.6 ? 0.55 : 0); });
    for (let i = 0; i < 74; i++) { const x = 17 + R() * 222, y = 9 + R() * R() * 84, q = R(); p(x, y, STAR, q < 0.55 ? 0 : q < 0.9 ? 1 : 2); if (q > 0.965) { p(x - 1, y, STAR, 0); p(x + 1, y, STAR, 0); p(x, y - 1, STAR, 0); p(x, y + 1, STAR, 0); } }
    // ---- the moon in its ring
    const mx = 70, my = 52; each(mx - 40, my - 40, 81, 81, (k, x, y) => { const d = Math.sqrt((x - mx) ** 2 + (y - my) ** 2); if (d < 40 && s.M[k] === SKY) s.L[k] += d < 22 ? 1.6 : d < 30 ? 1 : 0.5; });
    s.ball(mx, my, 15, MOON, 1, 1); s.ball(mx - 1, my - 1, 13, MOON, 2, 2); s.ball(mx - 3, my - 3, 9, MOON, 2.6, 3); for (const [x, y, q] of [[-6, -4, 3], [4, 3, 4], [-3, 7, 2], [6, -7, 2]]) { s.ball(mx + x, my + y, q, MOON, 1.4, 1.4); s.ball(mx + x + 1, my + y + 1, q - 1, MOON, 2, 2); }
    s.cloud(92, 62, 40, SKY, 4.6); s.cloud(46, 44, 26, SKY, 3.6); s.cloud(196, 44, 46, SKY, 2.9); s.cloud(150, 28, 28, SKY, 2);
    // ---- mountains, far to near
    s.peak(28, 84, 150, 60, 66, MT, 3, 2, [SN, 3, 1.6, 24]); s.peak(214, 72, 150, 66, 70, MT, 3, 2, [SN, 3, 1.6, 28]); s.peak(136, 50, 150, 84, 88, MT, 3.2, 1.7, [SN, 3.6, 1.8, 48]);
    each(0, 112, 256, 40, (k, x, y) => { if (s.M[k] === MT) s.L[k] += (y - 112) / 40 * 0.9; });
    for (let i = 0; i < 40; i++) s.fir(4 + i * 6.6 + R() * 3, 150 + R() * 5, 15 + R() * 16, FIR, 1.2 + (i & 1) * 0.5, [SN, 1.3]);
    r(0, 150, 256, 58, SN, 1.4); for (let x = 0; x < 256; x++) { const h = 146 + noise(x * 0.05, 8) * 9; r(x, h, 1, 154 - h, SN, 1.8); p(x, h, SN, 2.6); }
    each(0, 152, 256, 24, (k, x, y) => { if (noise(x * 0.07, y * 0.24 + 3) > 0.57) s.L[k] -= 0.8; });
    // ---- the bathhouse: tiled roof under snow, paper doors lit from inside
    const bx = 134, bw = 98, mid = bx + bw / 2;
    r(bx + 7, 119, bw - 14, 48, INK, 0); s.boards(bx + 8, 120, bw - 16, 46, 7, WD, 2, { joints: 0 });
    for (let i = 0; i < 4; i++) {
      const x = bx + 11 + i * 20; r(x, 126, 17, 37, INK, 0); each(x + 1, 127, 15, 35, (k, X, y) => { const u = X - x - 1, v = y - 127; s.M[k] = PAP; s.K[k] = 0; s.L[k] = v > 25 ? 0.6 - ((v - 26) % 4 === 0 ? 0.8 : 0) : 2.9 - Math.abs(v - 13) * 0.1 - Math.abs(X - mid) * 0.017; if (v <= 25 && (u % 4 === 3 || v % 6 === 5)) { s.M[k] = WD; s.L[k] = 1; } });
    }
    art(bx + 33, 134, ['...hh....', '..hhhh...', '..hhhh...', '...hh....', '.hhhhhh..', 'hhhhhhhh.', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhhh'], { h: [PAP, 1.2] });
    for (let i = 0; i <= 4; i++) { const x = bx + 8 + i * 20; r(x - 1, 119, 5, 48, INK, 0); s.cyl(x, 119, 3, 48, WD, 1.4, 3.6); }
    r(bx + 5, 163, bw - 10, 9, INK, 0); s.tiles(bx + 6, 164, bw - 12, 7, 15, 7, RK, 2, { vary: 0.8 });
    for (let x = bx - 9; x < bx + bw + 9; x++) {
      const u = (x - mid) / (bw / 2 + 9), a = Math.abs(u), eave = Math.round(121 - Math.pow(a, 5) * 9), top = a < 0.62 ? 95 - (a > 0.56 ? 2 : 0) : Math.round(95 + (a - 0.62) / 0.38 * 19), c = ((x - bx + 90) % 5); if (top >= eave) continue;
      r(x, top - 1, 1, eave - top + 4, INK, 0); each(x, top, 1, eave - top, (k, X, y) => { s.M[k] = TILE; s.L[k] = [1, 2.6, 3.4, 2.2, 0.6][c] - ((y - top) % 6 === 5 ? 0.9 : 0); });
      r(x, eave, 1, 2, TILE, c === 0 || c === 4 ? 0 : 3.2); const d = 9 + noise(x * 0.13, 12) * 15 - a * 4; r(x, top - 3, 1, 1, INK, 0); each(x, top - 2, 1, Math.min(d, eave - top), (k, X, y) => { s.M[k] = SN; s.L[k] = (y < top ? 2.8 : 2.3) - (u > 0 ? 0.6 : 0) - (y - top > d - 5 ? 0.9 : 0); s.K[k] = 0; });
      if (noise(x * 0.3, 21) > 0.52) r(x, eave - 1, 1, 2 + (x % 3 === 0 ? 2 : 0), SN, 3);
    }
    for (let x = mid - 34; x < mid + 34; x++) { const q = Math.abs(x - mid) > 30 ? 2 : 0, h = 1 + noise(x * 0.17, 40) * 3; r(x, 88 - q, 1, 5, INK, 0); r(x, 89 - q, 1, 5, TILE, (x & 3) === 0 ? 1 : 2.6); r(x, 89 - q, 1, 1 + h, SN, 2.4); p(x, 89 - q, SN, 3); }
    // ---- the spring: night water, the lit doors and the moon lying in it
    each(0, 172, 256, 36, (k, x, y) => { const v = y - 172; s.M[k] = WT; s.K[k] = 0; s.L[k] = 2.7 - v * 0.07 + (noise(x * 0.06, y * 0.6) > 0.62 ? 0.9 : 0) - (noise(x * 0.09 + 30, y * 0.7) > 0.68 ? 0.9 : 0); });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 17; j++) { const w = 13 - j * 0.35 + (hv(i, j) - 0.5) * 5, x = bx + 13 + i * 20 + (hv(i + 9, j) - 0.5) * 4; if (hv(i, j + 50) > 0.22) r(x, 173 + j, w, 1, REF, 1.7 - j * 0.11 + (hv(j, i) > 0.7 ? 0.8 : 0)); }
    for (let j = 0; j < 12; j++) { const w = 15 - j * 0.9; if (j % 3 !== 2) r(mx - w / 2 + (j & 1 ? 2 : -2), 174 + j, w, 1, WT, 5 - j * 0.12); }
    // ---- firs and boulders round it
    s.fir(27, 178, 96, FIR, 1.5, [SN, 2.6]); s.fir(47, 181, 62, FIR, 1.9, [SN, 2.8]); s.fir(231, 184, 74, FIR, 1.2, [SN, 2.4]);
    const S = [SN, 2.6, 6]; for (const [x, y, w, h] of [[24, 185, 30, 15], [48, 184, 24, 12], [236, 186, 26, 16]]) s.rock(x, y, w, h, RK, 0.6, 4, INK, S);
    // ---- a stone lantern on the bank
    for (const [x, y] of [[104, 184]]) {
      art(x - 11, y - 38, ['..........kkk..........', '.........kSSsk.........', '.........kaabk.........', '.......kkkkkkkkk.......', '.....kkSSSSSSSsskk.....', '...kkSSSSSSSSSSssskk...', '.kkSSSSaaaaaaaabbbsskk.', 'kSSaaaaaaaaaaaabbbbbbsk', '.kkkkkkkkkkkkkkkkkkkkk.', '.....kaakoooookbbk.....', '.....kaakoyYyokbbk.....', '.....kakoyYYYyokbk.....', '.....kakoyYYYyokbk.....', '.....kaakoyYyokbbk.....', '.....kaakoooookbbk.....', '....kkkkkkkkkkkkkkk....', '...kSaaaaaaaaaabbbbk...', '....kkkkkkkkkkkkkkk....', '........kaaabbk........', '........kaaabbk........', '........kaaabbk........', '........kaaabbk........', '.......kaaaabbbk.......', '.....kkkkkkkkkkkkk.....', '....kSSaaaaaaabbbbk....', '...kSaaaaaaaaaabbbbk...', '...kkkkkkkkkkkkkkkkk...'].slice(0, 27),
        { k: [INK, 0], S: [SN, 3.6], s: [SN, 2.6], a: [RK, 3.2], b: [RK, 1.9], o: [PAP, 1.4], y: [PAP, 3], Y: [PAP, 4] });
    }
    for (const [x, y, w, h] of [[84, 188, 26, 11], [112, 189, 34, 14], [142, 190, 24, 10]]) s.rock(x, y, w, h, RK, 0.6, 4, INK, S);
    for (const [x, y, w, h] of [[18, 204, 36, 17], [56, 205, 34, 14], [84, 205, 24, 11], [184, 206, 28, 13], [212, 205, 32, 17], [240, 204, 26, 20], [118, 207, 30, 11], [152, 206, 32, 13]]) s.rock(x, y, w, h, RK, 0.2, 3.4, INK, S);
    // ---- red paper lanterns on a rope
    const rope = (x) => 13 + 17 * (1 - ((x - 128) / 114) ** 2); for (let x = 14; x < 243; x++) p(x, rope(x), INK, 0);
    for (const x of [34, 112, 150, 188, 224]) {
      const y = Math.round(rope(x)); each(x - 17, y - 10, 35, 35, (k, X, Y) => { const d = Math.sqrt((X - x) ** 2 + (Y - y - 8) ** 2); if (d < 17 && s.M[k] === SKY) s.L[k] += d < 11 ? 1.6 : 0.8; });
      art(x - 6, y + 1, ['....kkkkk....', '....kyyyk....', '..kkRRRrrkk..', '.kRROORRRrrk.', 'kRROOYORRRrdk', 'kRROYYYORRrdk', 'kRROYYYORRrdk', 'kRROYYYORRrdk', 'kRROOYORRRrdk', '.kRROORRRrdk.', '..kkRRrrdkk..', '....kyyyk....', '....kkkkk....', '......y......', '......y......', '.....yyy.....'], { k: [INK, 0], R: [RED, 2.4], r: [RED, 1.6], d: [RED, 1], O: [RED, 3], Y: [RED, 4], y: [PAP, 2] });
    }
    light(104, 160, 46, 28, 1.5, 0.95); light(mid, 156, 76, 32, 1.1, 0.75);
    each(0, 0, 256, 208, (k, x, y) => { if (s.M[k] === FIR || s.M[k] === RK) s.L[k] -= Math.max(0, y - 190) / 20; });
    return () => {   // the frame: a dry stone wall with snow lying on it
      s.stones(0, 0, 16, 208, 13, RK, 1.2, 3.7, SN); s.mirror(); s.stones(16, 0, 224, 8, 13, RK, 1.4, 3.6, SN);
    };
  }

  // ------------------------------------------------------------------ 노랑: 불가마 사우나 (the clay kiln room)
  function paintSauna(s) {
    const { R, r, p, add, light, art, line, noise, hv, each } = s;
    const WOOD = s.ramp('170d20 26152a 3b2030 552f33 744538 97623f b98650'), CLAY = s.ramp('170d20 28162a 3e2532 57363a 744b42 966a50 bc9266');
    const FIRE = s.glow('2a0d1e 5c1a22 962f22 cc5a26 ec9438 fccf68 fff3b4'), INK = s.glow('120a1a 1d1024'), NITE = s.glow('16204a 22356a 3a5a90 6c94b8 b8d4d8');
    const HERB = s.ramp('16161f 23272a 374032 566040 7c8452'), CLOTH = s.ramp('2c1d38 54405a 86707e b89c98 e0ccb4'), IRON = s.ramp('140f20 25203a 3e3a54 625e74 9490a0'), TAN = s.ramp('3a1c28 6a3a34 9c6240 cc9454 f0cc84');
    s.boards(0, 0, 256, 208, 11, WOOD, 2.4, { joints: 70 });
    // ---- a small round window: the only cold light in the room
    for (const [cx, cy] of [[36, 62]]) {
      s.ball(cx, cy, 14, WOOD, 1, 5); s.ball(cx, cy, 11, INK, 0, 0.3);
      s.clip(cx - 10, cy - 10, 21, 21);
      each(cx - 9, cy - 9, 19, 19, (k, x, y) => { if ((x - cx) ** 2 + (y - cy) ** 2 < 88) { s.M[k] = NITE; s.L[k] = 0.3 + (y - cy + 9) / 13; } });
      each(cx - 9, cy - 9, 9, 9, (k, x, y) => { if ((x - cx + 5) ** 2 + (y - cy + 5) ** 2 < 10 && (x - cx + 3) ** 2 + (y - cy + 6) ** 2 > 7) { s.M[k] = NITE; s.L[k] = 4; } });
      p(cx + 5, cy - 4, NITE, 3); p(cx + 3, cy + 3, NITE, 3); p(cx - 4, cy + 4, NITE, 3); s.clip(); r(cx, cy - 9, 1, 19, INK, 0); r(cx - 9, cy, 19, 1, INK, 0);
    }
    // ---- posts and the big beam
    for (const x of [58, 188]) { r(x - 1, 8, 12, 192, INK, 0); s.boards(x, 8, 10, 192, 10, WOOD, 3, { up: 1, joints: 0 }); add(x + 7, 8, 3, 192, -1.2); add(x, 8, 2, 192, 0.6); add(x + 11, 8, 3, 192, -0.9); }
    r(16, 21, 224, 13, INK, 0); s.boards(16, 22, 224, 11, 11, WOOD, 3.1, { joints: 0 }); add(16, 33, 224, 4, -1);
    for (const x of [63, 193]) { r(x - 4, 25, 8, 5, IRON, 1); r(x - 4, 25, 8, 1, IRON, 3); p(x - 2, 27, IRON, 4); p(x + 1, 27, IRON, 4); }
    // ---- the chimney and the dome of clay-set stones
    s.cyl(115, 8, 26, 92, CLAY, 0.6, 3.4); for (let y = 18; y < 96; y += 9) { add(115, y, 26, 1, -1.4); add(115, y + 1, 26, 1, 0.6); for (let q = 0; q < 3; q++) add(118 + ((y * 7 + q * 9) % 22), y + 1, 1, 8, -1.2); }
    r(114, 8, 1, 92, INK, 0); r(141, 8, 1, 92, INK, 0); add(142, 34, 5, 60, -0.9);
    r(16, 21, 224, 1, INK, 0); s.boards(112, 22, 32, 11, 11, WOOD, 3.1, { joints: 0 }); r(16, 33, 224, 1, INK, 0);
    const cx = 128, by = 186, rx = 57, ry = 93;
    each(cx - rx - 8, by - ry - 2, rx * 2 + 17, ry + 2, (k, x, y) => {   // its shadow on the wall, then the dome
      const u = (x - cx) / rx, v = (by - y) / ry, d = u * u + v * v; if (d >= 1) { if (((x - cx - 5) / (rx + 3)) ** 2 + v * v < 1) s.L[k] -= 1; if (d < 1.045) { s.M[k] = INK; s.L[k] = 0; } return; }
      const z = Math.sqrt(1 - d), row = Math.floor((Math.asin(Math.min(1, v)) / 1.5708) * 11 + 0.0001), rr = Math.sqrt(Math.max(0.02, 1 - v * v)), th = Math.asin(Math.max(-1, Math.min(1, u / rr))) / 1.5708;
      const nb = Math.max(3, Math.round(11 * rr)), q = (th + 1) * nb / 2 + (row & 1 ? 0.5 : 0) + noise(x * 0.12, y * 0.12) * 0.25, i = Math.floor(q), fu = q - i, fv = (Math.asin(Math.min(1, v)) / 1.5708) * 11 - row;
      const a = hv(i + 40, row + 7); let l = 1.1 + z * 1.6 - u * 0.75 + v * 0.55 + (a - 0.5) * 1.3;
      const px = 2 / (nb * 1), ex = Math.min(fu, 1 - fu) * (rr * rx * 3.14159 / nb) * Math.max(0.35, z), ey = fv * ry * 1.5708 / 11 * Math.max(0.4, Math.sqrt(1 - v * v));
      if (ex < 0.85 || ey < 1) l -= 1.7; else if ((1 - fv) * ry * 1.5708 / 11 * Math.max(0.4, Math.sqrt(1 - v * v)) < 1.7) l += 0.9;
      s.M[k] = CLAY; s.L[k] = l; s.K[k] = 0;
    });
    // ---- the mouth: a ring of wedge stones, fire inside
    const mx = 128, my = 164, mr = 17;
    each(mx - mr - 9, my - mr - 9, (mr + 9) * 2 + 1, 23 + mr + 9, (k, x, y) => {
      const dx = x - mx, dy = Math.min(0, y - my), d = Math.sqrt(dx * dx + dy * dy); if (d >= mr + 8.2 || y > 185) return;
      if (d >= mr + 7.3) { s.M[k] = INK; s.L[k] = 0; return; }
      if (d >= mr) { const q = y >= my ? 20 + Math.floor((y - my) / 7) + (dx > 0 ? 9 : 0) : Math.floor((Math.atan2(-dy, dx) / 3.14159) * 9), g = y >= my ? ((y - my) % 7 === 0 ? 1 : 0) : Math.abs(((Math.atan2(-dy, dx) / 3.14159) * 9) % 1 - 0.02) * 6.4 < 0.9 ? 1 : 0; s.M[k] = CLAY; s.L[k] = g ? 1.2 : 3 + (hv(q, 3) - 0.5) + (d < mr + 1.5 ? 1.6 : d > mr + 5.8 ? -0.8 : 0); return; }
      s.M[k] = FIRE; s.K[k] = 0; const h = (185 - y) / 38, u = dx / mr; s.L[k] = 1.6 - h * 1.7 - u * u * 0.8 + noise(x * 0.3, y * 0.3) * 0.6;
    });
    for (let x = mx - 14; x <= mx + 14; x++) { const u = (x - mx) / 15, h = 21 * (1 - u * u) * (0.45 + 0.85 * noise(x * 0.33, 5)) + 2; for (let j = 0; j < h; j++) { const t = j / h; p(x + (j > 9 ? 1 : 0), 181 - j, FIRE, 5.6 - t * 3.4 - Math.abs(u) * 1.8); } }
    for (const [x, y, w] of [[113, 180, 30], [118, 177, 21]]) { r(x, y, w, 4, INK, 0); r(x, y, w, 1, FIRE, 2.7); for (let i = 2; i < w; i += 5) p(x + i, y + 2, FIRE, 3); }
    // ---- the plinth and a floor of worn slabs
    r(60, 185, 136, 15, INK, 0); s.tiles(61, 186, 134, 7, 17, 7, CLAY, 1.7, { vary: 0.8, edge: 0.4 }); s.tiles(61, 193, 134, 7, 19, 7, CLAY, 1.3, { vary: 0.8, edge: 0.4 });
    // ---- the board over the mouth
    r(103, 111, 50, 20, INK, 0); s.boards(104, 112, 48, 18, 18, WOOD, 4, { joints: 0 }); add(104, 128, 48, 2, -1); r(110, 104, 1, 8, INK, 0); r(145, 104, 1, 8, INK, 0);
    const G = { '#': [INK, 0] };
    art(108, 115, ['.#.....#.', '.#######.', '.#.....#.', '.#######.', '.........', '#########', '....#....', '.#######.', '.......#.', '.#######.', '.#.......', '.#######.'], G);
    art(123, 115, ['......#..', '#####.#..', '....#.#..', '....#.#..', '....#.###', '...#..#..', '...#..#..', '..#...#..', '.#....#..', '#.....#..', '......#..', '......#..'], G);
    art(138, 115, ['......#..', '#####.#..', '#...#.#..', '#...#.#..', '#...#.###', '#...#.#..', '#...#.#..', '#####.#..', '......#..', '......#..', '......#..', '......#..'], G);
    // ---- firewood stacked in the right bay
    r(203, 132, 37, 68, INK, 0);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
      const x = 210 + i * 13 - (j & 1 ? 6 : 0), y = 193 - j * 11, q = 6; s.clip(203, 130, 37, 70); s.ball(x, y, q, WOOD, 0, 2.4);
      each(x - 5, y - 5, 11, 11, (k, a, b) => { const d = Math.sqrt((a - x) ** 2 + (b - y) ** 2); if (d < 5) { s.M[k] = TAN; s.L[k] = 1.6 + (hv(i, j) - 0.5) * 0.9 + (Math.round(d) % 2 ? -0.7 : 0.35) - (b > y + 1 ? 0.4 : 0); } });
      const a = hv(i, j + 30) * 6.28; line(x, y, x + Math.cos(a) * 4, y + Math.sin(a) * 4, TAN, 0.4); s.clip();
    }
    r(201, 128, 39, 4, INK, 0); r(201, 128, 39, 3, WOOD, 3); r(201, 128, 39, 1, WOOD, 4);
    // ---- thermometer and hourglass on the wall
    s.ball(220, 62, 14, INK, 0, 0); s.ball(220, 62, 13, WOOD, 2, 5.4); s.ball(220, 62, 10, CLOTH, 2.4, 3.6); for (let i = 0; i < 9; i++) { const a = 2.6 + i * 0.52; p(220 + Math.cos(a) * 8, 62 + Math.sin(a) * 8, i > 6 ? FIRE : INK, i > 6 ? 2.6 : 1); } line(220, 62, 225, 57, FIRE, 2.4); p(220, 62, INK, 0);
    art(29, 92, ['kkkkkkkkkkkkk', 'kWwwwwwwwwwdk', 'kkkkkkkkkkkkk', '.kd.ggggg.dk.', '.kw.gsssg.dk.', '.kw.gsssg.dk.', '.kw..gSg..dk.', '.kw..gSg..dk.', '.kw...S...dk.', '.kw..gSg..dk.', '.kw..gSg..dk.', '.kw.g.S.g.dk.', '.kw.gsSsg.dk.', '.kd.gSSSg.dk.', 'kkkkkkkkkkkkk', 'kWwwwwwwwwwdk', 'kkkkkkkkkkkkk'], { k: [INK, 0], W: [WOOD, 6], w: [WOOD, 4.8], d: [WOOD, 3], g: [IRON, 3.4], s: [TAN, 2.4], S: [TAN, 3.8] });
    // ---- the bench in the left bay, towels with sheep ears, a pail and a ladle
    for (const [y, x2, d] of [[146, 40, 1], [168, 57, 0]]) { r(16, y, x2 - 16, 200 - y, INK, 0); s.boards(16, y, x2 - 17, 5, 5, WOOD, 3.6 - d * 0.4, { joints: 0 }); s.boards(16, y + 7, x2 - 17, 193 - y, 7, WOOD, 2.2 - d * 0.3, { up: 1, joints: 0 }); add(16, y + 6, x2 - 17, 4, -1); }
    art(19, 134, ['..kkk....kkk..', '.kCCck..kCCck.', '.kCdcCkkCcdck.', '.kkCCCCCCCdkk.', '..kCcccccddk..', '..kCCCCCCCdk..', '..kCccccccdk..', '...kCCCCCdk...', '....kkkkkk....'].slice(0, 9).concat(['.kkkkkkkkkkkk.', 'kCCCCCCCCCCddk', 'kkkkkkkkkkkkkk']), { k: [INK, 0], C: [CLOTH, 3.4], c: [CLOTH, 2.5], d: [CLOTH, 1.6] });
    art(38, 155, ['.....kkkkk.....', '...kk.....kk...', '..k.........k..', 'kkkkkkkkkkkkkkk', 'kWwwwwwwwwwwddk', 'kmmmmmmmmmmmmmk', 'kWwkwwwkwwwkddk', 'kWwkwwwkwwwkddk', '.kwkwwwkwwwkdk.', '.kmmmmmmmmmmmk.', '.kwwkwwkwwkwdk.', '..kkkkkkkkkkk..'], { k: [INK, 0], W: [TAN, 2.8], w: [TAN, 2], d: [TAN, 1], m: [IRON, 2] });
    // ---- a basket of roasted eggs by the kiln
    art(168, 178, ['....kk.kk....', '..kkEekEekkk.', '.kEekEeekEeek', 'kkEeekeekEeek', 'kWwWwWwWwWwdk', 'kwdwdwdwdwddk', 'kWwWwWwWwWwdk', '.kdwdwdwdwdk.', '..kkkkkkkkk..'], { k: [INK, 0], E: [TAN, 3.4], e: [TAN, 1.8], W: [WOOD, 5], w: [WOOD, 3.6], d: [WOOD, 2.2] });
    // ---- mugwort hung to dry from the beam, two paper lamps
    for (const [x, y, q] of [[78, 34, 0], [92, 34, 3], [164, 34, 1], [178, 34, 2]]) {
      r(x, y, 1, 7, INK, 1); for (let i = -6; i <= 6; i++) { const n = 20 - Math.abs(i) * 1.1 + ((i * 5 + q * 7 + 40) % 6); for (let j = 0; j < n; j++) { const t = j / n; p(x + i * (0.22 + t * 0.95), y + 8 + j, HERB, 2.6 - Math.abs(i + 2) * 0.16 - t * 0.6 + ((i + j * 3 + q) % 4 === 0 ? 0.9 : 0) - ((i * 3 + j) % 5 === 0 ? 1 : 0)); } }
      r(x - 2, y + 9, 5, 3, TAN, 1.7); r(x - 2, y + 9, 5, 1, TAN, 2.8);
    }
    light(128, 168, 96, 80, 1.7); light(128, 192, 128, 34, 0.5); light(36, 62, 40, 34, 0.6);
    for (const x of [44, 212]) { r(x, 34, 1, 3, INK, 0); }
    each(0, 0, 256, 208, (k, x, y) => { const d = Math.max(0, Math.abs(x - 128) - 70) / 42, u = Math.max(0, 60 - y) / 60; if (s.M[k] !== FIRE && s.M[k] !== NITE) s.L[k] -= d * 0.5 + u * 0.7; });
    return () => {   // the frame: a wall of round logs
      const LOG = [0, 2.8, 4, 4.5, 4.2, 3.8, 3.3, 2.9, 2.5, 2, 1.5, 0.8, 0]; const log = (X, Y, w, h) => each(X, Y, w, h, (k, x, y) => { s.M[k] = WOOD; s.K[k] = 0; s.L[k] = LOG[Math.floor((y - Y) * 13 / h)] + (noise(x * 0.12 + Y, y * 1.1) > 0.68 ? -0.9 : 0); });
      for (let y = -5, i = 0; y < 208; y += 13, i++) { log(0, y, 16, 13); if (i & 1) { s.ball(10, y + 6, 6, INK, 0, 0); each(4, y + 1, 12, 12, (k, x, q) => { const d = Math.sqrt((x - 10) ** 2 + (q - y - 6) ** 2); if (d < 5.4) { s.M[k] = TAN; s.L[k] = d > 4.4 ? 0.5 : 1.9 - (Math.round(d) % 2 ? 0.7 : 0) - (q > y + 8 ? 0.4 : 0); } }); } }
      s.mirror(); log(16, 0, 224, 8); for (let x = 60; x < 240; x += 72) r(x, 0, 1, 8, WOOD, 0.6);
    };
  }

  // ------------------------------------------------------------------ 대리석: 동네 목욕탕 (the neighbourhood bathhouse)
  function paintBath(s) {
    const { R, r, p, add, light, shaft, art, line, noise, hv, each } = s;
    const TL = s.ramp('0a1426 0f2038 16304c 20445f 2f5e76 4c8092 84b0b4', '141430 221f38 372e42 544450 7e6858 b09068 e0c890'), WD = s.ramp('180e20 301a2c 502c36 784642 a46c50 d0a06c'), INK = s.glow('0a0e20 121a32'), ST = s.ramp('12162a 24304a 42566e 6c8698 a4bcc4 e0eef0');
    const SKY = s.glow('1c2050 2a2c66 443878 684682 8e5682 b46c78 d08c74 e8b888'), MT = s.glow('1e2856 283668 364a7e 506896 7c90b4 b4c0d6 dce0ec'), FIR = s.glow('101a3a 182848 243c58 34566a 4e7878'), WT = s.glow('202c5e 2e3c74 46508a 6c629a 9a7ca0 d09c90');
    const LAMP = s.glow('9a6a48 d8a060 f8d890 fff8d8'), RED = s.ramp('260e22 4a1830 742a3c 9c4648 c87860'), CLOTH = s.ramp('342c40 685c68 a09488 d8ccb0'), PINK = s.ramp('341a3a 643050 985070 c88090 ecb4b0'), YEL = s.ramp('342020 6a4028 a47034 d4a448 f4d880'), BLU = s.ramp('101c44 1e3870 34609c 5c90c0 9cc4dc'), GRN = s.ramp('0c2430 154438 287048 509c5c 90c880');
    s.tiles(0, 0, 256, 208, 8, 8, TL, 2.1, { vary: 0.35, edge: 0.7, joint: 1.1, glint: 0.07 });
    r(16, 8, 224, 5, WD, 1.6); r(16, 8, 224, 1, WD, 3); r(16, 13, 224, 1, INK, 0); add(16, 14, 224, 3, -0.8);
    // ---- the tiled mural: a lake under the mountains
    const X = 44, Y = 20, w = 168, h = 74;
    r(X - 6, Y - 6, w + 12, h + 12, INK, 0); r(X - 5, Y - 5, w + 10, h + 10, WD, 2.6); r(X - 5, Y - 5, w + 10, 1, WD, 4); r(X - 5, Y - 5, 1, h + 10, WD, 3.4); r(X - 5, Y + h + 4, w + 10, 1, WD, 1); r(X - 3, Y - 3, w + 6, h + 6, WD, 1.4); r(X - 1, Y - 1, w + 2, h + 2, INK, 0); add(X - 6, Y + h + 6, w + 12, 4, -0.9);
    for (const [x, y] of [[X - 5, Y - 5], [X + w, Y - 5], [X - 5, Y + h], [X + w, Y + h]]) { r(x, y, 5, 5, YEL, 1.8); r(x + 1, y + 1, 3, 3, YEL, 2.8); p(x + 1, y + 1, YEL, 4); }
    s.clip(X, Y, w, h);
    each(X, Y, w, h, (k, x, y) => { s.M[k] = SKY; s.L[k] = Math.min(6.2, (y - Y) / 46 * 6); });
    s.ball(X + 126, Y + 27, 9, SKY, 7, 7); for (const [x, y, n, l] of [[22, 12, 34, 2.4], [66, 7, 26, 1.6], [104, 16, 40, 3.2], [150, 10, 30, 2.4], [140, 31, 34, 4.4], [30, 27, 30, 3.6]]) s.cloud(X + x, Y + y, n, SKY, l);
    s.peak(X + 22, Y + 26, Y + 50, 26, 34, MT, 3, 2, [MT, 5, 3.4, 6]); s.peak(X + 150, Y + 30, Y + 50, 34, 30, MT, 3, 2, [MT, 5, 3.4, 5]); s.peak(X + 72, Y + 9, Y + 50, 46, 48, MT, 3, 1.4, [MT, 6, 4, 20]);
    for (let x = 0; x < w; x++) { const q = 3 + noise(x * 0.1, 5) * 6; r(X + x, Y + 50 - q, 1, q, FIR, 1.4 + (noise(x * 0.5, 2) > 0.55 ? 0.8 : 0)); }
    each(X, Y + 50, w, h - 50, (k, x, y) => { const v = y - Y - 50; s.M[k] = WT; s.L[k] = 3.6 - v * 0.14 + (noise(x * 0.07, y * 0.7) > 0.6 ? 0.8 : 0) - (noise(x * 0.09 + 40, y * 0.7) > 0.66 ? 0.8 : 0); });
    for (let j = 0; j < 13; j++) { const n = 17 - j; r(X + 126 - n / 2 + (j & 1 ? 2 : -1), Y + 51 + j, n, 1, WT, 5 - (j % 3 === 2 ? 1.4 : 0)); } for (let j = 0; j < 9; j++) r(X + 60 + (j & 1) * 3, Y + 52 + j * 2, 22 - j * 2, 1, WT, 1);
    art(X + 86, Y + 47, ['............k....', '...........kk....', '..........kkkk...', '.........kkkkk...', '........kkkkkk...', '.......kkkkkkk...', '............k....', '.kkkkkkkkkkkkkkk.', '..kkkkkkkkkkkkk..', '...kkkkkkkkkkk...'], { k: [FIR, 0.4] });
    for (let i = 0; i < 9; i++) { const y = Y + h - 14 + i; r(X, y, 52 - i * i * 0.2 - (i < 3 ? (3 - i) * 9 : 0), 9, FIR, i === 0 ? 2.6 : 1.2); r(X + w - 40 - i, y + 1, 50, 9, FIR, i === 0 ? 2.6 : 1.2); }
    for (const [x, y, n] of [[4, 66, 46], [15, 68, 54], [27, 67, 34], [38, 70, 24], [154, 68, 44], [164, 69, 54], [143, 70, 26]]) s.fir(X + x, Y + y, n, FIR, 1.7);
    art(X + 58, Y + 50, ['...rr..........', '..kWWw.........', 'yyWkWw.........', '...WWw.........', '....Ww.........', '....Ww....kkk..', '...WWWWWWWwkkk.', '..WWWWWWWWWwkkk', '..WWWWWWWWwwkk.', '...wWWWWWww....', '....wwwwww.....', '.....k..k......', '.....k..k......', '.....k..k......', '.....kk.kk.....'], { W: [MT, 6], w: [MT, 4.6], k: [FIR, 0], r: [RED, 3], y: [SKY, 6] });
    art(X + 98, Y + 12, ['k...k', '.k.k.', '..k..'], { k: [SKY, 0] }); art(X + 107, Y + 9, ['k...k', '.k.k.', '..k..'], { k: [SKY, 0] });
    each(X, Y, w, h, (k, x, y) => { if ((x - X) % 8 === 7 || (y - Y) % 8 === 7) s.L[k] -= 0.75; else if ((x - X) % 8 === 0 && (y - Y) % 8 === 0) s.L[k] += 0.5; }); s.clip();
    // ---- a band of lotus tiles
    r(16, 103, 224, 10, INK, 0); r(16, 104, 224, 8, TL, 1.4); r(16, 104, 224, 1, TL, 3.4); r(16, 111, 224, 1, TL, 2.6); for (let x = 18; x < 240; x += 10) { art(x, 105, ['...o...', '.#ooo#.', '##ooo##', '.##o##.', '...#...'], { '#': [BLU, 2.2], o: [YEL, 2.4] }); }
    // ---- wash stations
    for (const x of [22, 62, 164, 204]) {
      r(x - 1, 117, 32, 34, INK, 0); r(x, 118, 30, 32, ST, 2.2); r(x, 118, 30, 1, ST, 2.8); r(x, 118, 1, 32, ST, 3.2); r(x + 2, 120, 26, 28, INK, 0);
      each(x + 3, 121, 24, 26, (k, a, y) => { const d = a - x + (y - 121); s.M[k] = TL; s.L[k] = 1.9 + (147 - y) * 0.035 + (d > 12 && d < 20 ? 1.2 : d === 22 || d === 23 ? 1.2 : 0); s.K[k] = 0; });
      r(x - 3, 159, 36, 6, INK, 0); r(x - 2, 159, 34, 4, ST, 1.7); r(x - 2, 159, 34, 1, ST, 2.6); add(x - 3, 165, 36, 4, -0.8);
      art(x + 1, 148, ['..kkk..', '..kWk..', '.kkkkk.', 'kLbbbdk', 'kLbbbdk', 'kWWWWdk', 'kWWWWdk', 'kLbbbdk', 'kLbbbdk', 'kLbbbdk', 'kkkkkkk'], { k: [INK, 0], W: [CLOTH, 2.4], L: [PINK, 3.4], b: [PINK, 2.3], d: [PINK, 1.2] });
      art(x + 20, 152, ['.kkkkkkkk.', 'kLhhhhhhdk', 'khmhmhmhdk', 'kkkkkkkkkk', 'kLWWWWWWdk', 'kWWWWWWddk', 'kkkkkkkkkk'], { k: [INK, 0], L: [GRN, 3.6], h: [GRN, 2.4], m: [GRN, 1.5], d: [GRN, 1.2], W: [CLOTH, 2.4] });
      art(x + 8, 153, ['..kkkkkkkk..', '.kRRkSSkBBk.', '.kkkkSSkkkk.', '....kSSk....', '...kkSskk...', '...kSSssk...', '....kSsk....', '....kSsk....', '....kssk....', '....kkkk....'], { k: [INK, 0], S: [ST, 4], s: [ST, 2.6], R: [RED, 3], B: [BLU, 2.8] });
    }
    // ---- the doorway to the hot bath
    r(98, 113, 60, 60, INK, 0); r(100, 115, 56, 58, WD, 2.4); r(100, 115, 56, 1, WD, 4); r(100, 115, 1, 58, WD, 3.6); r(105, 119, 46, 54, INK, 0); each(106, 120, 44, 53, (k, x, y) => { s.M[k] = WD; s.K[k] = 0; s.L[k] = (x - 106) % 9 === 8 ? -0.6 : 0.2 + (y - 140) * 0.02; }); light(128, 172, 26, 24, 1.6, 0);
    r(101, 119, 54, 3, INK, 0); r(101, 119, 54, 2, WD, 4); p(100, 119, YEL, 3); p(155, 119, YEL, 3);
    for (let c = 0; c < 3; c++) { const x = 105 + c * 16; each(x, 122, 15, 26, (k, a, y) => { const u = a - x, v = y - 122, wave = Math.sin((u + c * 5) * 0.75) * 0.7; if (v > 24 + (u % 7 < 3 ? 0 : 1)) return; s.M[k] = RED; s.L[k] = 2.2 + wave - (u === 14 ? 1.3 : 0) - (v < 2 ? 0.9 : 0) - v * 0.015; }); }
    art(116, 125, ['.......#....#....#.......', '......#....#....#........', '......#....#....#........', '.......#....#....#.......', '........#....#....#......', '..###...#....#....#..###.', '.###...#....#....#....###', '###...#....#....#......##', '##....#....#....#......##', '###....#....#....#....###', '.###..................##.', '..####.............####..', '....#################....', '........#########........'], { '#': [CLOTH, 2.8] });
    // ---- the big tub: mosaic front, a dark rim, steam-dark water behind it
    r(66, 170, 124, 30, INK, 0); each(70, 171, 116, 5, (k, x, y) => { s.M[k] = TL; s.L[k] = 2.4 + (noise(x * 0.12, y * 0.8) > 0.55 ? 0.9 : 0) - (y - 171) * 0.15; s.K[k] = 0; });
    r(67, 176, 122, 5, ST, 1.7); r(67, 176, 122, 1, ST, 2.5); r(67, 180, 122, 1, ST, 0.7); s.tiles(68, 182, 120, 18, 6, 6, TL, 2, { vary: 0.8, edge: 0.6, joint: 1 });
    for (let x = 74; x < 186; x += 18) art(x, 185, ['....#....', '..##o##..', '.##ooo##.', '#ooooooo#', '.##ooo##.', '..##o##..', '....#....'], { '#': [BLU, 2.3], o: [BLU, 3.2] });
    // ---- the floor
    for (const [x, n] of [[16, 50], [190, 50]]) { r(x, 188, n, 12, INK, 0); s.tiles(x, 189, n, 11, 10, 5, TL, 1.7, { brick: 1, vary: 0.6, edge: 0.5, joint: 0.9 }); }
    // ---- stools and basins
    const stool = ['.kkkkkkkkkkkkk.', 'kLLLLbbbbbbbbdk', 'kbbbbbbbbbbbddk', 'kkkkkkkkkkkkkkk', '.kLbbbkkkbbbdk.', '.kLbbk...kbbdk.', '.kLbbk...kbbdk.', '.kkkkk...kkkkk.'], basin = ['kkkkkkkkkkkkkk', 'kLLbbbbbbbbbdk', 'kkkkkkkkkkkkkk', '.kLbbbbbbbbdk.', '.kLbbbbbbbddk.', '..kLbbbbbbdk..', '...kkkkkkkk...'];
    const C = (m) => ({ k: [INK, 0], L: [m, 3.3], b: [m, 2.2], d: [m, 1.2] });
    art(20, 189, stool, C(BLU)); art(43, 190, basin, C(YEL)); art(43, 184, basin, C(YEL)); art(43, 178, basin, C(PINK)); art(197, 189, stool, C(PINK)); art(219, 190, basin, C(YEL)); art(221, 184, basin, C(YEL));
    // ---- globe lamps, the light of the room
    light(128, 160, 56, 40, 0.8, 0.5);
    for (const x of [28, 228]) { light(x, 50, 62, 70, 2, 1.1); light(x, 132, 40, 40, 0.5, 0.2); r(x, 14, 1, 20, INK, 0); r(x - 4, 33, 9, 5, INK, 0); r(x - 3, 34, 7, 3, YEL, 2.4); r(x - 3, 34, 7, 1, YEL, 3.8); s.ball(x, 46, 10, INK, 0, 0); s.ball(x, 46, 9, LAMP, 1, 1.2); s.ball(x, 46, 7, LAMP, 2, 2); s.ball(x - 2, 44, 3, LAMP, 3, 3); }
    each(0, 0, 256, 208, (k, x, y) => { if (s.M[k] !== LAMP) s.L[k] -= Math.max(0, y - 176) / 30 * 0.3; });
    return () => {   // the frame: long blue tiles with a lotus band
      s.tiles(0, 0, 16, 208, 16, 8, TL, 3.4, { brick: 1, vary: 0.5, edge: 0.7, joint: 1.4, glint: 0.2 });
      for (let y = 16; y < 208; y += 48) { r(0, y, 16, 16, INK, 0); r(0, y + 1, 16, 14, BLU, 1.3); r(0, y + 1, 16, 1, BLU, 3); r(0, y + 14, 16, 1, BLU, 0.6); art(3, y + 3, ['.....o....', '...#ooo#..', '..##ooo##.', '.###ooo###', '#oo##o##oo', '.oooo#oooo', '..#ooooo#.', '...##o##..', '....###...'].map((t) => t.slice(0, 10)), { '#': [BLU, 2.4], o: [ST, 4] }); }
      s.mirror(); s.tiles(16, 0, 224, 8, 16, 8, TL, 3.2, { vary: 0.5, edge: 0.7, joint: 1.4, glint: 0.2 });
    };
  }

  // ------------------------------------------------------------------ the solid tiles
  // Platforms are drawn by hand, 16 px a repeat: top = a cell you can stand on (row 0 is the bright lip), fill = one with a
  // solid cell above. J = a joint, drawn on every other repeat. The frame round the map comes from the scene's own picture.
  const TILES = [
    { pal: { W: '#f8fff4', L: '#c6f2d8', M: '#8cd4b6', m: '#66b69e', S: '#468e88', D: '#2c5e6a' }, joint: 'S', edge: 'L', ink: '#0a1626',
      top: ['WWWWWWWWWWWWWWWW', 'LLLLLLLmLLLLLLLm', 'LWWMMMMmLWWMMMMm', 'LWMMMMMmLWMMMMMm', 'LMMMMMmSLMMMMMmS', 'mmmmmmmSmmmmmmmS', 'SSSSSSSDSSSSSSSD', 'DDDDDDDDDDDDDDDD'],
      fill: ['MMMMMMMSMMMMMMMS', 'MmmmmmmSMmmmmmmS', 'MmmmmmmSMmmmmmmS', 'MmmmmmmSMmmmmmmS', 'MmmmmmSDMmmmmmSD', 'SSSSSSSDSSSSSSSD', 'DDDDDDDDDDDDDDDD', 'DDDDDDDDDDDDDDDD'] },
    { pal: { W: '#fff6f0', L: '#f8d2d0', M: '#e2a6b2', m: '#c47e9a', S: '#92567e', G: '#f4d084', g: '#b88048', D: '#5e3450' }, joint: 'S', edge: 'L', ink: '#170f2c',
      top: ['WWWWWWWWWWWWWWWW', 'LLLLLLLLLLLLLLLJ', 'LLMMMMMMmMMMMMMJ', 'MMMMmmMMMmMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSS', 'GGGgGGGgGGGgGGGg', 'DDDDDDDDDDDDDDDD'],
      fill: ['mmmmmmmmmmmmmmmJ', 'mmmmmmmmSmmmmmmJ', 'mmmSmmmmmSSmmmmJ', 'mmmmSmmmmmmmmmmJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSJ', 'DDDDDDDDDDDDDDDD', 'DDDDDDDDDDDDDDDD'] },
    { pal: { W: '#ffffff', L: '#e2eaff', s: '#aebce6', M: '#b8845c', m: '#94644e', S: '#6e4448', D: '#48283c', i: '#c8dcff' }, joint: 'D', edge: 'L', ink: '#100b24', ice: 1,
      top: ['WWWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWW', 'LLWWWLLLLLWWLLLL', 'ssLLLssMssLLssMs', 'MssLssMMMMssMMMJ', 'MMMssMMMmmMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSS'],
      fill: ['mmmmmmmmmmmmmmmJ', 'mmSSSmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSJ', 'DDDDDDDDDDDDDDDD', 'mmmmmmmJmmmmmmmm', 'mmmmmmmJmmSSSmmm', 'SSSSSSSJSSSSSSSS', 'DDDDDDDDDDDDDDDD'] },
    { pal: { W: '#fff6cc', L: '#fadc94', M: '#e2b064', m: '#c48a4a', S: '#925a3c', D: '#5c3432' }, joint: 'S', edge: 'L', ink: '#170d20',
      top: ['WWWWWWWWWWWWWWWW', 'LLLLLLLLLLLLLLLJ', 'MMMMLLLLMMMMMMMJ', 'MmmmmMMMMMMmmmMJ', 'MMMMMMMmmmMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSS', 'DDDDDDDDDDDDDDDD'],
      fill: ['MMMMMMMMMMMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'mmmSSSSmmmmmmmmJ', 'mmmmmmmmmmSSSmmJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSJ', 'DDDDDDDDDDDDDDDD', 'DDDDDDDDDDDDDDDD'] },
    { pal: { W: '#ffffff', L: '#e6eef8', M: '#c8d4ea', m: '#a4b2d4', S: '#7a86b4', D: '#4e5486' }, joint: 'S', edge: 'L', ink: '#0c1024',
      top: ['WWWWWWWWWWWWWWWW', 'LLLLLLLLLLLLLLLJ', 'LLMMMMMMMmMMMMMJ', 'MMMMMmmMMMmMMMMJ', 'MMMMMMMmMMMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSS', 'DDDDDDDDDDDDDDDD'],
      fill: ['MMMMMMMMMMMMMMMJ', 'mmmmmmmmmmmmmmmJ', 'mmmmSmmmmmmSmmmJ', 'mmmmmSSmmmmmSmmJ', 'mmmmmmmmmmmmmmmJ', 'SSSSSSSSSSSSSSSJ', 'DDDDDDDDDDDDDDDD', 'DDDDDDDDDDDDDDDD'] },
  ];
  const hash = (i, j) => (Math.imul(i + 7, 73856093) ^ Math.imul(j + 3, 19349663)) >>> 0;
  function paintTiles(buf, frame, map, T) {
    const at = (i, j) => i < 0 || i >= COLS || j < 0 || j >= ROWS || map[j][i] === '#', c = {}; for (const k in T.pal) c[k] = rgb(T.pal[k]);
    const ink = rgb(T.ink), dim = (x, y, t) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = mix(buf[y * W + x], ink, t); };
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      if (map[j][i] !== '#') continue;
      const X = i * TS, Y = j * TS, under = at(i, j + 1), top = !at(i, j - 1), lone = !at(i - 1, j), last = !at(i + 1, j), v = hash(i, j);
      if (i < 2 || i >= COLS - 2 || j === 0) {   // the frame
        for (let y = Y; y < Y + 8; y++) for (let x = X; x < X + 8; x++) buf[y * W + x] = (i === 1 && x === X + 7) || (i === COLS - 2 && x === X) || (!under && y === Y + 7) || (top && j && y === Y) ? ink : frame[y * W + x];
        if (!under) for (let x = X; x < X + 8; x++) { dim(x, Y + 8, 0.5); dim(x, Y + 9, 0.3); }
        continue;
      }
      const rows = top ? T.top : T.fill, o = (i & 1) * 8, joint = ((i >> 1) + j) & 1;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if (top && y === 0 && ((lone && x === 0) || (last && x === 7))) { dim(X + x, Y, 0.6); continue; }   // rounded ends
        let ch = rows[y][o + x]; if (ch === 'J') ch = joint ? T.joint : rows[y][o + x - 1];
        buf[(Y + y) * W + X + x] = (lone && x === 0) || (last && x === 7) || (!under && y === 7) ? ink : lone && x === 1 && y && y < 6 ? c[T.edge] : last && x === 6 && y && y < 6 ? c.S : c[ch];
      }
      if (under) continue;
      for (let x = X; x < X + 8; x++) { dim(x, Y + 8, 0.5); dim(x, Y + 9, 0.35); dim(x, Y + 10, 0.18); }
      if (T.ice && v % 3 && !lone && !last) { const x = X + 1 + v % 6, n = 2 + (v >> 4) % 2; for (let y = 0; y < n; y++) buf[(Y + 7 + y) * W + x] = c[y === n - 1 ? 's' : 'i']; }   // icicles
    }
  }

  const PLACES = ['때밀이방', '대욕장', '눈 오는 노천탕', '불가마 사우나', '동네 목욕탕'], PAINT = [paintScrub, paintHall, paintSnow, paintSauna, paintBath];
  PG.SCENES = PLACES.map((name, i) => ({ name, paint: PAINT[i], tiles: TILES[i] }));
  const kept = [];
  function keep(theme) {
    if (!kept[theme]) { const s = studio(77), frame = PG.SCENES[theme].paint(s), wall = s.develop(true); frame(); kept[theme] = { wall, frame: s.develop() }; }
    return kept[theme];
  }
  PG.sceneBuf = (theme) => keep(theme).wall;
  PG.paintRound = function (theme, map) {
    const k = keep(theme), buf = k.wall.slice(); paintTiles(buf, k.frame, map, PG.SCENES[theme].tiles);
    return buf;
  };
  PG.sceneReady = (theme) => !!kept[theme];
})(window.PG);
