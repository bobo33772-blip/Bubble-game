// 뽀득뽀득 목욕탕 — the places behind the maps (design/bath-scenes.md): one scene per theme, and the solid tiles joined
// to their neighbours. Everything is painted into a pixel buffer (W x H, one Uint32 a pixel), never per-pixel fillRect:
// a scene is painted once and kept, a round start only copies it and paints its map's tiles on top.
//   PG.SCENES[theme]          { name, paint(brush), tiles } | null (game.js then draws the plain tile wall)
//   PG.sceneBuf(theme)        the kept buffer of a scene (painted at the first call)
//   PG.paintRound(theme, map) a fresh buffer: scene + tiles, ready for putImageData
// Rules (tools/check-scenes.js): whole pixels, no thin bright ledge (only platforms have a bright top lip), no water that
// could be taken for the map's own, everything well under the platforms' brightness.
window.PG = window.PG || {};
(function (PG) {
  'use strict';
  const W = 256, H = 208, TS = 8, COLS = 32, ROWS = 26;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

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
  // the drawing tools over one buffer
  function brush(buf, seed) {
    let cx0 = 0, cy0 = 0, cx1 = W, cy1 = H, s = seed || 77;
    const R = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    function r(X, Y, w, h, col) {
      const x0 = Math.max(cx0, Math.round(X)), y0 = Math.max(cy0, Math.round(Y)), x1 = Math.min(cx1, Math.round(X) + Math.round(w)), y1 = Math.min(cy1, Math.round(Y) + Math.round(h));
      if (x1 <= x0) return;
      const v = rgb(col);
      for (let y = y0; y < y1; y++) buf.fill(v, y * W + x0, y * W + x1);
    }
    function p(X, Y, col) { X = Math.round(X); Y = Math.round(Y); if (X >= cx0 && X < cx1 && Y >= cy0 && Y < cy1) buf[Y * W + X] = rgb(col); }
    // t of the colour over what is there
    function shade(X, Y, w, h, col, t) {
      const v = rgb(col);
      for (let y = Math.max(cy0, Y); y < Math.min(cy1, Y + h); y++) for (let x = Math.max(cx0, X); x < Math.min(cx1, X + w); x++) buf[y * W + x] = mix(buf[y * W + x], v, t);
    }
    const dith = (X, Y, t) => t * 16 > BAYER[(Y & 3) * 4 + (X & 3)] + 0.5;
    // flat bands of a ramp, each step crossed with the one ordered dither
    function sky(X, Y, w, h, cols) {
      for (let j = 0; j < h; j++) {
        const q = j / h * (cols.length - 1), i = Math.floor(q), f = q - i, t = f < 0.55 ? 0 : (f - 0.55) / 0.45;
        for (let k = 0; k < w; k++) p(X + k, Y + j, t && dith(X + k, Y + j, t) ? cols[i + 1] : cols[i]);
      }
    }
    function disc(cx, cy, rad, col) { for (let j = -rad; j <= rad; j++) { const w = Math.floor(Math.sqrt(rad * rad + rad * 0.6 - j * j)); r(cx - w, cy + j, w * 2 + 1, 1, col); } }
    // light: three flat rings, no gradient
    function glow(cx, cy, rad, col, k) {
      const v = rgb(col); k = k || 1;
      for (let y = Math.max(cy0, cy - rad); y <= Math.min(cy1 - 1, cy + rad); y++) for (let x = Math.max(cx0, cx - rad); x <= Math.min(cx1 - 1, cx + rad); x++) {
        const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / rad;
        if (d < 1) buf[y * W + x] = mix(buf[y * W + x], v, (d < 0.45 ? 0.36 : d < 0.75 ? 0.22 : 0.1) * k);
      }
    }
    function art(X, Y, rows, pal) { for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) { const c = pal[rows[j][i]]; if (c) p(X + i, Y + j, c); } }
    // a mountain line through control points; lit = the colour of the slopes facing left, cap = [snow line, lit, shaded]
    function ridge(X, w, base, pts, col, lit, cap) {
      for (let i = 0; i < w; i++) {
        let k = 0; while (k < pts.length - 2 && pts[k + 1][0] <= i) k++;
        const a = pts[k], b = pts[k + 1], y = Math.round(a[1] + (b[1] - a[1]) * (i - a[0]) / (b[0] - a[0]) + Math.sin(i * 0.9) * 0.8), up = b[1] < a[1];
        r(X + i, y, 1, base - y, col);
        if (up && lit) r(X + i, y, 1, Math.min(base - y, 5 + (i % 3)), lit);
        if (cap && y < cap[0]) r(X + i, y, 1, Math.min(base - y, cap[0] - y + ((i * 7) % 4)), up ? cap[1] : cap[2]);
      }
    }
    function pine(cx, base, h, col, lit) {
      cx = Math.round(cx); base = Math.round(base); r(cx, base - 2, 1, 2, col);
      for (let j = 0; j < h; j++) { const w = 1 + Math.floor((j % 5) * 0.8 + j * 0.28); r(cx - w, base - 2 - h + j, w * 2 + 1, 1, col); if (lit && j < 10 && j % 5 === 4) r(cx - w, base - 3 - h + j, 2, 1, lit); }
    }
    function clip(X, Y, w, h) { if (X === undefined) { cx0 = 0; cy0 = 0; cx1 = W; cy1 = H; } else { cx0 = X; cy0 = Y; cx1 = X + w; cy1 = Y + h; } }
    return { R, r, p, shade, sky, disc, glow, art, ridge, pine, clip };
  }

  const INK = '#14142c';
  // ------------------------------------------------------------------ 대리석: 동네 목욕탕 (the neighbourhood bathhouse)
  // a tiled mural of a lake at dusk over the big tub, wash stations with mirrors and taps, two globe lamps
  function paintBath(b) {
    const { R, r, shade, sky, disc, glow, art, ridge, pine } = b;
    const c = ['#0f1c30', '#142a40', '#1a354c', '#264a60', '#376076', '#4f7c8c'];
    for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) { const q = R(); r(x, y, 8, 8, c[0]); r(x + 1, y + 1, 7, 7, q < 0.1 ? c[2] : c[1]); if (q > 0.82) r(x + 2, y + 2, 2, 1, c[2]); }
    // ---- the mural
    const X = 40, Y = 14, w = 176, h = 80;
    r(X - 4, Y - 4, w + 8, h + 8, INK); r(X - 3, Y - 3, w + 6, h + 6, '#5b3440'); r(X - 3, Y - 3, w + 6, 1, '#7c4e4a'); r(X - 1, Y - 1, w + 2, h + 2, INK);
    b.clip(X, Y, w, h);
    sky(X, Y, w, 54, ['#262a58', '#363670', '#514079', '#784b78', '#9c5c6c']);
    disc(X + 128, Y + 25, 9, '#c99a80'); disc(X + 127, Y + 24, 7, '#dcbc94');
    art(X + 100, Y + 14, ['..#######...', '############', '...######...'], { '#': '#64508a' });
    art(X + 134, Y + 28, ['...######', '#########'], { '#': '#94607a' });
    art(X + 18, Y + 9, ['...#######..', '############'], { '#': '#4a4384' });
    ridge(X, w, Y + 54, [[0, Y + 38], [22, Y + 24], [40, Y + 34], [66, Y + 9], [92, Y + 33], [112, Y + 27], [140, Y + 42], [160, Y + 32], [176, Y + 40]], '#3a3c70', '#4d4c86', [Y + 20, '#b9bfdc', '#8288b8']);
    ridge(X, w, Y + 54, [[0, Y + 46], [30, Y + 38], [60, Y + 49], [100, Y + 41], [130, Y + 50], [156, Y + 41], [176, Y + 47]], '#26305a', '#313d69');
    sky(X, Y + 54, w, h - 54, ['#5e4c80', '#3a4676', '#2b3a66']);
    for (let i = 0; i < 26; i++) { const yy = Y + 56 + Math.floor(R() * 20), n = 4 + Math.floor(R() * 12), q = R(); r(X + 4 + q * (w - 24), yy, n, 1, R() < 0.5 ? '#525a8e' : '#26335c'); }
    for (let j = 0; j < 9; j++) { const n = 12 - j; r(X + 128 - n / 2 + (j % 2 ? 1 : -1), Y + 56 + j * 2, n, 1, j < 4 ? '#c0906e' : '#94606c'); }
    ridge(X, 58, Y + h, [[0, Y + 60], [26, Y + 64], [57, Y + 80]], '#1a2444', '#22345a');
    for (const [a, n] of [[6, 30], [16, 38], [27, 26], [37, 18]]) pine(X + a, Y + 68 + a / 6, n, '#17233f', '#2a4c58');
    ridge(X + 132, 44, Y + h, [[0, Y + 80], [20, Y + 68], [44, Y + 62]], '#1a2444', '#22345a');
    for (const [a, n] of [[158, 24], [168, 34]]) pine(X + a, Y + 70, n, '#17233f', '#2a4c58');
    art(X + 86, Y + 60, ['.kr......', 'yww......', '..w...kk.', '..wwwwwkk', '...wwwww.', '....www..', '....k.k..', '....k.k..'], { w: '#c4c9e0', k: '#1a1430', r: '#b04c58', y: '#c0906e' });
    b.clip();
    for (let i = 8; i < w; i += 8) shade(X + i, Y, 1, h, '#0c0c22', 0.22);
    for (let j = 8; j < h; j += 8) shade(X, Y + j, w, 1, '#0c0c22', 0.22);
    // ---- the patterned band under it
    for (let x = 16; x < 240; x += 8) { r(x, 104, 8, 8, INK); r(x + 1, 105, 7, 6, '#223c50'); art(x + 2, 105, ['..#..', '.#o#.', '#ooo#', '.#o#.', '..#..'], { '#': '#336064', o: '#8a6a50' }); }
    r(16, 103, 224, 1, c[3]); r(16, 112, 224, 1, c[0]);
    // ---- wash stations: mirror, soap and mitt on a dark ledge, tap, shower hose
    for (const x of [24, 62, 166, 204]) {
      r(x - 1, 119, 30, 32, INK); r(x, 120, 28, 30, c[4]); r(x + 1, 121, 26, 28, c[2]);
      for (let j = 0; j < 28; j++) { b.clip(x + 1, 121, 26, 28); r(x + 21 - j, 121 + j, 6, 1, c[3]); r(x + 30 - j, 121 + j, 2, 1, c[4]); }
      b.clip();
      art(x + 3, 149, ['..p..', '.ppp.', '.qpp.', '.qpp.', '.qpp.', '.qpp.', '.qpp.'], { p: '#8a5272', q: '#a8708a' });
      art(x + 20, 151, ['.tttt', 'tTTTt', 'tttt.', '.tttt', 'ttttt'], { t: '#2a6654', T: '#3f8468' });
      r(x - 2, 156, 32, 3, c[2]); r(x - 2, 156, 32, 1, c[3]); r(x - 2, 159, 32, 1, INK);
      art(x + 11, 159, ['.555555.', '.544445.', '...44...', '...43...', '..r..c..'], { 5: c[5], 4: c[4], 3: c[3], r: '#8f4650', c: '#3f7494' });
    }
    // ---- the big tub at the back: dark rim, dim water well under the map's own, tiles, a spout
    r(72, 175, 112, 25, INK); r(73, 176, 110, 4, c[4]); r(73, 179, 110, 1, c[3]);
    sky(76, 180, 104, 5, ['#24495f', '#1e3c54']); for (let i = 0; i < 9; i++) r(80 + i * 11 + (i % 2) * 3, 181 + (i % 3), 5, 1, '#35657a');
    for (let x = 73; x < 183; x += 10) for (const y of [186, 193]) { r(x, y, 9, 6, c[2]); r(x, y, 9, 1, c[3]); }
    // ---- the 온탕 doorway: a split curtain with the ♨ mark on a wooden rod
    r(102, 117, 52, 36, INK); r(103, 118, 50, 34, '#0c1424'); r(100, 116, 56, 3, INK); r(100, 116, 56, 2, '#6a4840');
    for (const [x, n] of [[104, 23], [129, 23]]) { r(x, 119, n, 22, '#7a3446'); r(x, 119, n, 1, '#92485a'); r(x + n - 2, 120, 2, 21, '#5c2640'); r(x + 8, 121, 1, 19, '#69293f'); r(x, 141, n, 1, '#4a1e36'); }
    for (const x of [110, 135]) art(x, 125, ['..#..#..#..', '.#..#..#...', '.#..#..#...', '..#..#..#..', '..#..#..#..', '...........', '##.......##', '##.......##', '.#########.', '...#####...'], { '#': '#b08c78' });
    // ---- buckets
    const bucket = ['.kkkkkkkkkk.', 'kLLYYYYYYyyk', 'kYLYYYYYYyyk', 'kaaaaaaaaaak', '.kYLYYYYyyk.', '.kYLYYYYyyk.', '.kYYYYYyyyk.', '..kkkkkkkk..'], BP = { k: INK, L: '#a8845c', Y: '#8a6848', y: '#644838', a: '#7e3848' };
    art(44, 192, bucket, BP); art(56, 192, bucket, BP); art(50, 185, bucket, BP); art(196, 192, bucket, BP);
    // ---- two globe lamps
    for (const x of [27, 229]) { glow(x, 34, 22, '#c0805c'); r(x, 8, 1, 18, INK); r(x - 3, 26, 7, 2, '#7a5046'); disc(x, 34, 6, INK); disc(x, 34, 5, '#d8a468'); disc(x - 1, 33, 3, '#f0d49c'); }
  }

  // ------------------------------------------------------------------ 하늘: 눈 오는 노천탕 (the open-air spring in the snow)
  function paintSnow(b) {
    const { R, r, p, sky, disc, glow, art, ridge, pine } = b;
    sky(0, 0, W, 112, ['#14143a', '#1e1f52', '#2c2a66', '#443a7a', '#684a86', '#8a5a80']);
    for (let i = 0; i < 46; i++) { const x = 18 + R() * 218, y = 9 + R() * 60; p(x, y, R() < 0.3 ? '#c8c6ea' : '#6c6aa8'); }
    glow(190, 42, 30, '#8078c0'); disc(190, 42, 14, '#aa9f86'); disc(189, 41, 12, '#c6bc9c');
    art(181, 34, ['..##......', '.####.....', '.###......', '......##..', '......##..', '...#......', '..###.....', '..##......'], { '#': '#aa9f86' });
    ridge(0, W, 150, [[0, 96], [44, 62], [68, 84], [108, 44], [144, 82], [172, 70], [202, 94], [222, 78], [256, 96]], '#383a74', '#474888', [64, '#b4b9da', '#8288b8']);
    ridge(0, W, 160, [[0, 108], [50, 92], [86, 110], [128, 96], [166, 112], [208, 98], [256, 110]], '#282d5e', '#32396e');
    for (let i = 0; i < 25; i++) pine(14 + i * 9.6 + (i % 3), 140, 20 + ((i * 13) % 19), '#1b2349', '#6f78a8');
    // ---- the fence: slats, two rails, rope ties, a little snow on every post
    for (let x = 14; x < 242; x += 6) {
      const h = ((x / 6) | 0) % 2;
      r(x, 132 + h, 6, 70, '#1c1530'); r(x, 132 + h, 5, 70, '#4c3244'); r(x, 132 + h, 1, 70, '#6a4850'); r(x + 4, 132 + h, 1, 70, '#3a253a');
      r(x + 1, 131 + h, 3, 1, '#a4abcc'); if ((x * 5) % 7 < 3) r(x, 146 + (x % 11), 5, 1, '#322036');
    }
    for (const y of [142, 164]) { r(16, y, 224, 3, '#1c1530'); r(16, y, 224, 2, '#5c404a'); r(16, y, 224, 1, '#70504e'); for (let x = 21; x < 240; x += 18) { r(x, y - 1, 3, 4, '#1c1530'); r(x + 1, y - 1, 1, 4, '#80706a'); } }
    // ---- the spring behind a rim of stones: dark night water, only the moon in it
    sky(16, 180, 224, 22, ['#2a3a62', '#22305a', '#1b284c']);
    for (let i = 0; i < 26; i++) { const x = 18 + R() * 212; r(x, 182 + R() * 10, 3 + R() * 6, 1, '#34487a'); }
    for (let j = 0; j < 5; j++) r(186 + (j % 2) * 3, 181 + j * 2, 9 - j, 1, '#8f8c9c');
    const rock = (x, y, w, h) => {
      for (let j = 0; j < h; j++) {
        const t = j / h, k = Math.round((1 - Math.sqrt(Math.min(1, t * 1.7 + 0.08))) * w * 0.42), q = Math.round(w * 0.24);
        r(x + k - 1, y + j, w - k * 2 + 2, 1, '#17142c'); r(x + k, y + j, w - k * 2, 1, t < 0.32 ? '#565c86' : t < 0.66 ? '#40456f' : '#2e3158'); r(x + w - k - q, y + j, q, 1, t < 0.32 ? '#40456f' : '#2e3158');
      }
      r(x + w * 0.34, y - 1, w * 0.32, 1, '#7a82ac'); r(x + w * 0.28, y, w * 0.44, 1, '#686f9a');
    };
    for (const [x, y, n, h] of [[10, 191, 26, 12], [58, 192, 24, 11], [102, 193, 22, 10], [150, 192, 26, 11], [196, 193, 22, 10], [34, 188, 28, 15], [80, 190, 27, 13], [122, 191, 32, 12], [172, 189, 28, 14], [214, 187, 32, 16]]) rock(x, y, n, h);
    // ---- stone lanterns
    for (const x of [48, 208]) {
      glow(x, 166, 22, '#c0705c');
      art(x - 7, 158, ['.....www.....', '...wwwwwww...', '.wwaaaaaabww.', 'kaaaaaaaabbbk', '..kkkkkkkkk..', '..kakLLLkbk..', '..kakLLLkbk..', '..kakYYYkbk..', '..kakYYYkbk..', '.kaaaaaabbbk.', '..kkkkkkkkk..', '....kaabk....', '....kaabk....', '....kaabk....', '....kaabk....', '....kaabk....', '....kaabk....', '....kaabk....', '...kaaabbk...', '..kaaaabbbk..', '.kaaaaaabbbk.', '.kkkkkkkkkkk.'],
        { w: '#b4b9da', a: '#5a6088', b: '#3f4470', k: '#17142c', L: '#f0d49c', Y: '#d09058' });
    }
    // ---- paper lanterns on a rope
    const rope = (x) => 14 + Math.round(17 * (1 - Math.pow((x - 128) / 112, 2)));
    for (let x = 16; x < 240; x++) p(x, rope(x), '#120f28');
    for (const x of [34, 64, 96, 128, 158, 224]) {
      const y = rope(x); glow(x, y + 7, 14, '#c0546c', 0.8);
      art(x - 4, y + 1, ['...kkk...', '..kkkkk..', '.kRRrrrk.', 'kROOrrrdk', 'kOLOOrrdk', 'kROOrrrdk', 'kRRrrrddk', '.kRrrrdk.', '..kkkkk..', '....y....', '....y....'], { k: '#1c1230', R: '#c0585a', r: '#a03e4c', d: '#742844', O: '#dc8a5c', L: '#f0d49c', y: '#a87c50' });
    }
  }

  // ------------------------------------------------------------------ the solid tiles
  // ramp: lip (the bright line you stand on), lt, md, sh, dk, ink; wall: lt, md, sh, dk (the frame, darker than any platform)
  const MARBLE = { lip: '#ffffff', lt: '#e2eaf6', md: '#bccae2', sh: '#8c98c2', dk: '#5b5f94', ink: '#1a1534', wall: ['#5f8494', '#4a6c80', '#3a546c', '#22344e'] };
  const SNOWY = { lip: '#ffffff', lt: '#eef2ff', md: '#a77a5c', sh: '#7d5350', dk: '#553548', ink: '#1a1230', snow: '#c4cdea', wall: ['#5e6490', '#4d517e', '#3f416e', '#292a52'] };
  const hash = (i, j) => (Math.imul(i + 7, 73856093) ^ Math.imul(j + 3, 19349663)) >>> 0;
  function paintTiles(b, map, T) {
    const { r, p, shade } = b;
    const at = (i, j) => i < 0 || i >= COLS || j < 0 || j >= ROWS || map[j][i] === '#';
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      if (map[j][i] !== '#') continue;
      const X = i * TS, Y = j * TS, under = at(i, j + 1);
      if (i < 2 || i >= COLS - 2 || j === 0) {   // the frame: 16 px blocks laid like bricks
        const w = T.wall, col = i >> 1, odd = col & 1, half = (j + odd) & 1, v = hash(col, (j + odd) >> 1) % 7;
        r(X, Y, 8, 8, v === 0 ? w[0] : v === 1 ? w[2] : w[1]);
        if (half) { r(X, Y + 6, 8, 1, w[2]); r(X, Y + 7, 8, 1, w[3]); } else r(X, Y, 8, 1, w[0]);
        if (i & 1) { r(X + 6, Y, 1, 8, w[2]); r(X + 7, Y, 1, 8, w[3]); } else r(X, Y, 1, 7, w[0]);
        if (v === 3 && !half && !(i & 1)) { r(X + 3, Y + 3, 2, 1, w[0]); p(X + 3, Y + 4, w[0]); }
        if (j === 0 && !under) { r(X, Y + 6, 8, 1, w[3]); r(X, Y + 7, 8, 1, T.ink); }
        if (i === 1) r(X + 7, Y, 1, 8, T.ink);
        if (i === COLS - 2) r(X, Y, 1, 8, T.ink);
        continue;
      }
      const top = !at(i, j - 1), v = hash(i, j) % 6;
      r(X, Y, 8, 8, T.md);
      if (T.snow) {   // wooden planks under a cap of snow
        r(X, Y, 8, 2, top ? T.lip : T.md);
        if (top) { r(X, Y + 2, 8, 1, T.snow); for (let k = 0; k < 8; k++) if ((k + v * 3 + i) % 5 < 2) p(X + k, Y + 3, T.snow); }
        r(X, Y + 5, 8, 1, T.sh); if (v === 1) r(X + 2, Y + 4, 4, 1, T.sh); r(X, Y + 6, 8, 1, T.dk); r(X, Y + 7, 8, 1, under ? T.dk : T.ink);
        if ((i & 3) === 3) r(X + 7, Y + 3, 1, 4, T.dk);
      } else {        // glazed slabs, a joint every 16 px
        if (top) { r(X, Y, 8, 1, T.lip); r(X, Y + 1, 8, 2, T.lt); } else r(X, Y, 8, 1, T.lt);
        r(X, Y + 5, 8, 1, T.sh); r(X, Y + 6, 8, 1, T.dk); r(X, Y + 7, 8, 1, under ? T.dk : T.ink);
        if (i & 1) r(X + 7, Y + 1, 1, 5, T.sh); else r(X, Y + 1, 1, 4, T.lip);
        if (v === 0) { p(X + 2, Y + 4, T.sh); r(X + 3, Y + 3, 2, 1, T.sh); } else if (v === 1) r(X + 4, Y + 4, 2, 1, T.lt);
      }
      if (!at(i - 1, j)) { r(X, Y, 1, 8, T.ink); r(X + 1, Y + 1, 1, 5, T.lt); }
      if (!at(i + 1, j)) { r(X + 7, Y, 1, 8, T.ink); r(X + 6, Y + 1, 1, 5, T.sh); }
      if (!under) shade(X, Y + 8, 8, 2, '#0a0820', 0.45);   // its shadow on the wall behind
    }
  }

  PG.SCENES = [null, null, { name: '눈 오는 노천탕', paint: paintSnow, tiles: SNOWY }, null, { name: '동네 목욕탕', paint: paintBath, tiles: MARBLE }];
  const kept = [];
  PG.sceneBuf = function (theme) {
    const s = PG.SCENES[theme]; if (!s) return null;
    if (!kept[theme]) { const buf = new Uint32Array(W * H).fill(rgb(INK)); s.paint(brush(buf, 77)); kept[theme] = buf; }
    return kept[theme];
  };
  PG.paintRound = function (theme, map) {
    const base = PG.sceneBuf(theme); if (!base) return null;
    const buf = base.slice(); paintTiles(brush(buf, 1), map, PG.SCENES[theme].tiles);
    return buf;
  };
  PG.sceneReady = (theme) => !PG.SCENES[theme] || !!kept[theme];
})(window.PG);
