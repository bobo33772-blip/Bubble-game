// 뽀득뽀득 목욕탕 — the menus' pixel pictures (design/pixel-menu.md): the open-air bath behind every menu, the wooden boards,
// navy plates and soap-bar buttons, the logo, and the animals sitting in the water. All drawn here, no picture files.
//   PG.menuFrames()           { name: canvas } - pictures with corners that page.html stretches (border-image, --art-<name>)
//   PG.menuLogo()             the name of the game, a snow-capped picture 768 x 128 cells
//   PG.menuBath(cv, w, h, o)  paints cv as the bath: w x h art px, o = { rim, deck, lamp, px (canvas pixels an art px, 2) }
//   PG.menuSoak(cv, frame, o) paints cv (96 x 84 art px) as that animal in the water, or the rings it left (frame null)
// Grid: a "cell" is one pixel of the game's canvas (768 across the screen); the bath and the animals use art pixels of two
// cells, the frames and the words single cells.
window.PG = window.PG || {};
(function (PG) {
  'use strict';
  const INK = '#0b1420';
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  let X = null, seed = 1;
  // everything below draws on X; on(canvas, fn) points it somewhere for the length of fn
  function on(c, fn) { const old = X; X = c.getContext('2d'); X.imageSmoothingEnabled = false; try { fn(); } finally { X = old; } return c; }
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  function R(x, y, w, h, c) { X.fillStyle = c; X.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function faint(a, fn) { X.save(); X.globalAlpha = a; fn(); X.restore(); }
  // a round-cornered box / a disc, whole pixels, no smoothing
  const cut = (r, j) => (j >= r ? 0 : Math.round(r - Math.sqrt(Math.max(0, r * r - (r - j - 0.5) * (r - j - 0.5)))));
  function rr(x, y, w, h, r, c) { X.fillStyle = c; for (let j = 0; j < h; j++) { const i = Math.max(cut(r, j), cut(r, h - 1 - j)); X.fillRect(x + i, y + j, w - 2 * i, 1); } }
  function disc(cx, cy, rx, ry, c) {
    X.fillStyle = c;
    for (let j = -Math.ceil(ry); j < ry; j++) { const q = 1 - ((j + 0.5) / ry) ** 2; if (q <= 0) continue; const i = Math.round(rx * Math.sqrt(q)); X.fillRect(Math.round(cx - i), Math.round(cy + j), 2 * i, 1); }
  }

  // ------------------------------------------------------------------ frames
  // a raised plate: ink edge e, a light line t on top, a foot d below, a shadow sh under it all
  function plate(x, y, w, h, o) {
    const e = o.e || 2, r = o.r, d = o.d, t = o.t === undefined ? 2 : o.t;
    if (o.sh) rr(x, y + o.sh, w, h, r, o.shc || 'rgba(4, 10, 18, 0.45)');
    rr(x, y, w, h, r, o.ink || INK);
    rr(x + e, y + e, w - 2 * e, h - 2 * e, r - e, o.lo);
    rr(x + e, y + e, w - 2 * e, h - 2 * e - d, r - e, o.hi);
    rr(x + e, y + e + t, w - 2 * e, h - 2 * e - d - t, r - e, o.c);
  }
  // [face, light, foot]
  const SOAP = { y: ['#ffd447', '#fff3b0', '#d98512'], p: ['#f8a5bd', '#ffdbe6', '#c95f82'], m: ['#7fdcc8', '#d6fff4', '#3a9e8b'], g: ['#e9d3a6', '#fff6dc', '#b48a52'] };
  const TAG = { ...SOAP, r: ['#ff8f7a', '#ffd0c4', '#c8513c'] };
  const WET = '#17304f';
  // a bar of soap: a thick foot, a pressed line round the face, a shine; down = held (it sinks, its foot goes)
  function soapBar(q, down) {
    return on(mk(84, 76), () => {
      const y = down ? 7 : 0, d = down ? 4 : 11, h = 70 - y, f = h - 34 + (11 - d);
      plate(0, y, 84, h, { c: q[0], hi: q[1], lo: q[2], r: 26, d, t: 4, e: 3, ink: WET, sh: down ? 0 : 6, shc: 'rgba(23, 48, 79, 0.35)' });
      for (const [a, b, w, k] of [[26, 13, 32, 2], [26, 13 + f, 32, 2], [16, 23, 2, f - 18], [66, 23, 2, f - 18]]) R(a, y + b, w, k, q[2]);
      R(22, y + 8, 20, 4, '#ffffff');
    });
  }
  const soapSmall = (q, down) => on(mk(44, 46), () => {
    const y = down ? 4 : 0;
    plate(0, y, 44, 42 - y, { c: q[0], hi: q[1], lo: q[2], r: 15, d: down ? 2 : 6, t: 3, e: 2, ink: WET, sh: down ? 0 : 4, shc: 'rgba(23, 48, 79, 0.35)' });
    R(13, y + 6, 12, 3, '#ffffff');
  });
  const box = (w, h, o) => on(mk(w, h + (o.sh || 0)), () => plate(0, 0, w, h, o));
  // a sunken place in a board: what is written or picked there lies lower than the wood
  const sunk = (c, dark, edge) => on(mk(26, 26), () => { rr(0, 0, 26, 26, 8, edge); rr(2, 2, 22, 22, 6, dark); rr(2, 5, 22, 19, 6, c); });
  function foam(list) {
    for (const [x, y, r] of list) disc(x, y, r + 2, r + 2, INK);
    for (const [x, y, r] of list) disc(x, y, r, r, '#dcecf8');
    for (const [x, y, r] of list) disc(x - 1, y - 2, r - 2, r - 2, '#ffffff');
  }
  PG.menuFrames = function () {
    const f = {
      board: box(30, 40, { c: '#fbe7bd', hi: '#fffbe6', lo: '#d9a866', r: 10, d: 6, e: 3, ink: '#3a1c10', sh: 4 }),
      navy: box(26, 32, { c: '#17304f', hi: '#2d5580', lo: '#0e1e36', r: 10, d: 5, ink: INK }),
      plum: box(22, 26, { c: '#2a1c2c', hi: '#4b3346', lo: '#170e1c', r: 8, d: 4, ink: '#0c0814' }),
      cell: box(26, 32, { c: '#f1d6a0', hi: '#fbe7bd', lo: '#c99a5c', r: 8, d: 5, ink: '#7a4a26' }),
      'cell-on': box(26, 32, { c: '#ffe89a', hi: '#fffbe0', lo: '#e89a17', r: 8, d: 5, e: 4, ink: '#c0561a' }),
      well: sunk('#f3dba8', '#dcb87c', '#b98a54'),
      field: sunk('#fffaf0', '#e8d7b2', '#7a4a26'),
      spot: on(mk(136, 24), () => { faint(0.35, () => disc(68, 12, 68, 12, '#ffe08a')); faint(0.4, () => disc(68, 10, 44, 6, '#3a1c10')); }),
      'foam-a': on(mk(56, 44), () => foam([[28, 16, 10], [44, 9, 7], [11, 30, 6]])),
      'foam-b': on(mk(36, 26), () => foam([[24, 12, 8], [9, 17, 6]])),
    };
    for (const k of Object.keys(SOAP)) { f['soap-' + k] = soapBar(SOAP[k], false); f['soap-' + k + '-on'] = soapBar(SOAP[k], true); f['bar-' + k] = soapSmall(SOAP[k], false); f['bar-' + k + '-on'] = soapSmall(SOAP[k], true); }
    for (const k of Object.keys(TAG)) f['tag-' + k] = box(22, 26, { c: TAG[k][0], hi: TAG[k][1], lo: TAG[k][2], r: 8, d: 4, ink: '#3a1c10' });
    return f;
  };

  // ------------------------------------------------------------------ the logo
  // by hand, 44 x 42 art px a letter, a stroke 5-6 thick; e = a ring [cx, cy, rx, ry, hole rx, hole ry]
  const LETTERS = {
    '뽀': [[0, 0, 6, 24], [14, 0, 5, 24], [0, 8, 19, 5], [0, 19, 19, 5], [25, 0, 5, 24], [38, 0, 6, 24], [25, 8, 19, 5], [25, 19, 19, 5], [19, 27, 6, 8], [0, 35, 44, 7]],
    '득': [[4, 0, 36, 6], [4, 0, 6, 18], [4, 12, 36, 6], [0, 21, 44, 6], [5, 30, 34, 5], [33, 30, 6, 12]],
    '목': [[7, 0, 30, 5], [7, 13, 30, 5], [7, 0, 6, 18], [31, 0, 6, 18], [19, 17, 6, 6], [0, 22, 44, 5], [5, 30, 34, 5], [33, 30, 6, 12]],
    '욕': [{ e: [22, 9, 15, 9, 8, 4] }, [11, 16, 6, 7], [27, 16, 6, 7], [0, 22, 44, 5], [5, 30, 34, 5], [33, 30, 6, 12]],
    '탕': [[0, 0, 27, 5], [0, 9, 26, 5], [0, 18, 27, 5], [0, 0, 6, 23], [31, 0, 7, 28], [36, 10, 8, 6], { e: [20, 34, 16, 8, 9, 3] }],
  };
  function letters(s, gap, space) {
    const step = [...s].map((c) => (c === ' ' ? space : 44 + gap)), w = step.reduce((a, b) => a + b, 0) - gap, h = 42, a = new Uint8Array(w * h);
    let x0 = 0;
    [...s].forEach((c, n) => {
      for (const g of LETTERS[c] || []) {
        if (g.e) {
          const [cx, cy, rx, ry, hx, hy] = g.e;
          for (let j = 0; j < h; j++) for (let i = 0; i < 44; i++) { const u = i + 0.5 - cx, v = j + 0.5 - cy; if ((u / rx) ** 2 + (v / ry) ** 2 <= 1 && (u / hx) ** 2 + (v / hy) ** 2 > 1) a[j * w + x0 + i] = 1; }
        } else for (let j = 0; j < g[3]; j++) for (let i = 0; i < g[2]; i++) a[(g[1] + j) * w + x0 + g[0] + i] = 1;
      }
      x0 += step[n];
    });
    // (every outer corner loses a pixel)
    const o = a.slice(), at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!at(x - p, y) && !at(x, y - q)) o[y * w + x] = 0;
    return { w, h, a: o };
  }
  function grow(m, n) {
    const w = m.w + 2 * n, h = m.h + 2 * n, a = new Uint8Array(w * h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.a[y * m.w + x]) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= n * n + n * 0.6) a[(y + n + j) * w + x + n + i] = 1;
    return { w, h, a };
  }
  function stamp(m, x, y, c) {
    for (let j = 0; j < m.h; j++) {
      X.fillStyle = typeof c === 'function' ? c(j / m.h) : c;
      for (let i = 0; i < m.w;) { if (!m.a[j * m.w + i]) { i++; continue; } let k = i; while (k < m.w && m.a[j * m.w + k]) k++; X.fillRect(x + i, y + j, k - i, 1); i = k; }
    }
  }
  PG.menuLogo = function () {
    const small = on(mk(384, 64), () => {
      const m = letters('뽀득뽀득 목욕탕', 5, 13), x = Math.round(192 - m.w / 2), y = 9, g = grow(m, 3);
      for (let k = 5; k > 0; k--) stamp(g, x - 3, y - 3 + k, '#160a20');
      stamp(g, x - 3, y - 3, '#4a1626');
      stamp(m, x, y, (t) => (t < 0.36 ? '#ffe989' : t < 0.7 ? '#ffd23c' : '#f7a81f'));
      for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.a[j * m.w + i] && (j + 1 >= m.h || !m.a[(j + 1) * m.w + i])) R(x + i, y + j, 1, 1, '#c9660f');
      // snow on whatever faces the sky
      for (let i = 0; i < m.w; i++) {
        let j = 0; while (j < m.h && !m.a[j * m.w + i]) j++;
        if (j > 14) continue;
        const h = 3 + Math.round(1.5 * Math.sin(i * 0.55) + 1.1 * Math.sin(i * 0.21 + 1));
        R(x + i, y + j - 2, 1, h + 1, '#ffffff'); R(x + i, y + j - 1 + h, 1, 1, '#b8c8f0');
      }
    });
    return on(mk(768, 128), () => X.drawImage(small, 0, 0, 768, 128));
  };

  // ------------------------------------------------------------------ the bath
  const WATER = ['#8fd6d8', '#6cc0cb', '#4fa6bb', '#3b8cab', '#2d7399'], FOAM = '#d8f6ee';
  function rock(cx, cy, rx, ry) {
    disc(cx, cy, rx, ry, INK); disc(cx, cy + 1, rx - 1, ry - 1, '#2b3358'); disc(cx - 2, cy - 1, rx - 3, ry - 3, '#434e7e'); disc(cx - 4, cy - 3, rx - 8, ry - 6, '#5d6a9c');
    for (let i = 3 - rx; i < rx - 3; i++) {
      const q = Math.sqrt(1 - (i / rx) ** 2), t = Math.round(cy - ry * q), h = 2 + Math.round(3 * q + Math.sin(i * 0.9) * 1.2);
      R(cx + i, t, 1, h, '#e8f0ff'); R(cx + i, t + h - 1, 1, 1, '#aebbe6');
    }
  }
  function water(w, y0, h) {
    R(0, y0, w, h, WATER[4]);
    for (const [a, q, c] of [[0, 3, 0], [3, 10, 1], [13, 20, 2], [33, 30, 3]]) if (h > a) R(0, y0 + a, w, Math.min(q, h - a), WATER[c]);
    for (let i = 0; i < w * h / 230; i++) { const y = y0 + 4 + rnd() * (h - 6), q = 4 + rnd() * 22; R(rnd() * w, y, q, 1, rnd() < 0.2 ? FOAM : WATER[Math.max(0, Math.min(3, ((y - y0) / 22) | 0))]); }
  }
  function lantern(x, y) {
    for (const [r, a] of [[62, 0.1], [44, 0.14], [28, 0.2]]) faint(a, () => disc(x + 14, y + 16, r, r * 0.8, '#ffb45a'));
    for (const [a, b, w, h, c] of [[0, 0, 28, 3, INK], [-4, 3, 36, 4, INK], [-2, 3, 32, 3, '#6c78a8'], [2, 1, 24, 2, '#e8f0ff'], [10, -4, 8, 5, INK], [11, -3, 6, 3, '#8f9bc6'], [2, 7, 24, 20, INK], [4, 7, 20, 18, '#4d5988'],
      [7, 9, 14, 13, '#7a3414'], [8, 10, 12, 11, '#ffb347'], [11, 12, 6, 7, '#fff0b0'], [13, 9, 2, 13, '#7a3414'], [-2, 26, 32, 4, INK], [0, 26, 28, 3, '#6c78a8'], [8, 30, 12, 20, INK], [10, 30, 8, 20, '#4d5988']]) R(x + a, y + b, w, h, c);
  }
  function planks(w, y0, h) {
    R(0, y0 - 2, w, 2, INK); R(0, y0, w, h, '#8a5230'); R(0, y0, w, 3, '#ffdc9a'); R(0, y0 + 3, w, 2, '#d99a55');
    for (let k = 0; k * 22 + 5 < h; k++) {
      const y = y0 + 5 + k * 22, q = k % 4;
      R(0, y, w, 21, ['#b87840', '#ad6e3a', '#a26535', '#965c30'][q]); R(0, y, w, 1, ['#d39455', '#c5864a', '#b87a42', '#aa6f3c'][q]); R(0, y + 21, w, 1, '#5b3120');
      seed = 30 + k; for (let i = 0; i < w / 24; i++) R(rnd() * w, y + 3 + rnd() * 15, 10 + rnd() * 40, 1, k % 2 ? '#8d552d' : '#9b6034');
      for (let j = (k * 97 + 60) % 190; j < w; j += 190) R(j, y, 1, 21, '#5b3120');
    }
  }
  let sky = null;
  // the night behind the rocks: map 2's own scene once it is made (o.ready), plain night until then
  function night(w, h) {
    R(0, 0, w, h, '#2b2752');
    if (!PG.FINE || !PG.sceneReady(2)) return false;
    if (!sky) {
      const buf = PG.sceneBuf(2), c = mk(PG.FINE.W, PG.FINE.H), x = c.getContext('2d'), d = x.createImageData(c.width, c.height);
      new Uint32Array(d.data.buffer).set(buf); x.putImageData(d, 0, 0); sky = c;
    }
    // (from its column 120 on, and never as far as its own wall at 720; a wider page goes on with the mountains, there and back: one moon only)
    const top = Math.max(0, 308 - h);
    for (let x = 0, k = 0; x < w; k++) {
      const a = k ? 300 : 120, q = (w <= 600 ? 720 : 660) - a;
      X.save(); if (k % 2) { X.translate(x + q, 0); X.scale(-1, 1); } else X.translate(x, 0);
      X.drawImage(sky, a, top, q, h, 0, 0, q, h); X.restore(); x += q;
    }
    return true;
  }
  // returns whether the scene was there; without it the caller paints again later
  PG.menuBath = function (cv, w, h, o) {
    const a = mk(w, h), rim = o.rim, deck = o.deck;
    let full = false;
    on(a, () => {
      full = night(w, rim + 8);
      const lx = Math.round(w * 0.8125), ly = rim - 48;
      if (o.lamp !== false) lantern(lx, ly);
      for (let i = 0; i * 46 < w + 30; i++) rock(8 + i * 46 + (i % 2) * 7, rim - 2 - (i % 3) * 3, 27, 15 + (i * 5) % 6);
      seed = 11; water(w, rim, Math.max(4, deck - rim));
      if (o.lamp !== false) for (let i = 0; rim + 6 + i * 3 < deck - 2 && i < 40; i++) R(lx - 26 + rnd() * 54, rim + 6 + i * 3, 6 + rnd() * 18, 1, i % 3 ? '#e8a35a' : '#ffd88a');
      seed = 5;
      for (let i = 0; i < w / 30; i++) {   // steam
        const x = rnd() * w, y = rim - 10 + rnd() * 46, p = 16 + rnd() * 16, q = 6 + rnd() * 5;
        faint(0.1, () => disc(x, y, p, q, '#f4fbff')); faint(0.09, () => disc(x + 4, y - 2, p / 2, 4, '#ffffff'));
      }
      if (deck < h) planks(w, deck, h - deck);
      seed = 3; for (let i = 0; i < w * rim / 860; i++) { const s = rnd() < 0.25 ? 2 : 1; R(rnd() * w, rnd() * (rim - 10), s, s, rnd() < 0.5 ? '#ffffff' : '#b9c6ee'); }
    });
    const k = o.px || 2; if (cv.width !== w * k || cv.height !== h * k) { cv.width = w * k; cv.height = h * k; }
    on(cv, () => X.drawImage(a, 0, 0, w * k, h * k));
    return full;
  };

  // ------------------------------------------------------------------ in the water
  // the animals' soaking picture: 96 x 84 art px, the water line at row 73 (their last 17 rows are under it)
  const SOAK_W = 96, SOAK_H = 84, LINE = 73;
  function ring(cx, y, rx, ry, c, front) { for (let a = 0; a < 360; a++) { const t = a * Math.PI / 180; if (front && Math.sin(t) < -0.25) continue; R(cx + rx * Math.cos(t), y + ry * Math.sin(t), 1, 1, c); } }
  PG.menuSoak = function (cv, f, o) {
    o = o || {};
    const a = on(mk(SOAK_W, SOAK_H), () => {
      if (f) {
        const w = f.c.width, h = f.c.height, x = (SOAK_W - w) >> 1, top = LINE - (h - 17);
        X.save(); if (o.flip) { X.translate(SOAK_W, 0); X.scale(-1, 1); }
        X.drawImage(f.c, 0, 0, w, h - 17, x, top, w, h - 17);
        X.globalAlpha = 0.5; X.drawImage(f.c, 0, h - 17, w, 10, x, LINE, w, 10); X.restore();
        faint(0.55, () => R(24, LINE, 48, 11, '#4fa6bb'));
        ring(48, LINE, 27, 7, FOAM, true); R(18, LINE, 8, 1, FOAM); R(70, LINE, 8, 1, FOAM);
      } else if (o.tub) {   // (nobody here: a wooden tub drifts)
        ring(48, LINE, 27, 7, FOAM, true);
        disc(48, 65, 24, 7, INK); disc(48, 64, 23, 6, '#c98a4a'); disc(48, 64, 19, 4, '#7a4a26'); rr(26, 66, 44, 14, 6, INK); rr(27, 66, 42, 12, 5, '#e2a45c'); R(28, 71, 40, 2, '#7a4a26'); R(28, 67, 40, 1, '#ffd08a');
        faint(0.55, () => R(24, 76, 48, 7, '#4fa6bb'));
      } else { ring(48, 65, 19, 6.5, FOAM); ring(48, 65, 12, 4, '#a9e4e2'); }
    });
    if (cv.width !== SOAK_W * 2) { cv.width = SOAK_W * 2; cv.height = SOAK_H * 2; }
    on(cv, () => { X.clearRect(0, 0, cv.width, cv.height); X.drawImage(a, 0, 0, SOAK_W * 2, SOAK_H * 2); });
  };
})(window.PG);
