// 앱인토스 콘솔 등록 이미지: the game's own frames, staged as scenes and scaled by whole numbers (nearest neighbour,
// every art pixel an exact block), drawn into one canvas that fills the viewport, for cdp-run's screenshot.
// Not a test (no pass / fail): tools/make-listing.js runs it and writes docs/listing/toss/.
//   #out=thumb  1932 x 828 썸네일 (게임 앱): the name, the six animals in the bath and 때 monsters caught in bubbles (the
//               console's rules: the core play, little text - the name only)
//   #out=og     1200 x 600 초대 링크 미리보기 (Share.createLink's ogImageUrl, the web deploy's og-invite.png): the thumbnail's
//               scene laid out at 1656 x 828 (its own height) and scaled down to fit
//   #out=card&scene=boss|battle|party   1504 x 741 가로 스크린샷: the game's frame at x3 beside the mode's name and one line
//               that says what it is
//   #out=page&scene=title|solo|battle|party   the Microsoft Store's desktop screenshots (docs/listing/ms/, 1920 x 1080):
//               the real page as it is laid out at that size, a scene staged on it, nothing drawn over it
// Prints "LISTING READY <out>" (or "LISTING FAIL <why>").
(function () {
  'use strict';
  const Q = new URLSearchParams(location.hash.slice(1));
  const OUT = Q.get('out') || 'thumb';
  const log = (s) => console.log(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const CHARS = ['duck', 'cat', 'frog', 'penguin'];

  function clean(G) { G.banner = null; G.bannerQ = []; G.words = []; for (const p of G.players) { p.invuln = 0; } }
  // a copy of the game canvas as it is drawn now (256 x 224)
  function grab(D) {
    D.step(0);
    const src = document.getElementById('pg-canvas'), c = document.createElement('canvas');
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  // a 4-animal battle on the bathhouse arena: the cat caught in the penguin's bubble, the duck blowing at the frog mid-hop
  function battle(D, G) { stageBattle(D, G); return grab(D); }
  function stageBattle(D, G) {
    D.seed(3); D.local.battle(CHARS, { perks: true, arena: 0, countdown: false }); G.manual = true;
    G.enemies = []; G.items = []; clean(G);
    const at = [[28, 196], [98, 196], [62, 196], [128, 196]];
    at.forEach(([x, y], s) => D.setPlayer(x, y, s));
    D.step(30); clean(G);
    const tap = (a, s, n) => { D.press(a, true, s); D.step(n || 1); D.press(a, false, s); };
    tap('right', 0); tap('left', 1); tap('left', 3); tap('right', 2);
    D.step(4); clean(G);
    D.party.catch(1, 3);
    tap('jump', 2, 8);
    tap('shoot', 0);
    D.step(7); tap('shoot', 3); D.step(5); clean(G);
  }
  // 거품 축구 (4 players, 2v2): everyone around the ball, a bubble flying at it
  async function soccer(D, G) { return (await stageSoccer(D, G)) ? grab(D) : null; }
  async function stageSoccer(D, G) {
    D.seed(4); D.local.party(CHARS, { plan: ['ball'] }); G.manual = true;
    const P = D.party;
    for (let i = 0; i < 400 && G.mode !== 'card'; i++) D.step(1);
    for (let i = 0; i < 40 && P.state().t < 12; i++) D.step(1);
    for (const p of G.players) P.ready(p.slot);
    for (let i = 0; i < 900 && G.mode !== 'playing'; i++) D.step(1);
    if (G.mode !== 'playing') return false;
    D.step(200); clean(G);
    // the ball up in the air between the teams, the duck jumping at it, the cat blowing a bubble at it
    const B = G.mini && G.mini.ball;
    if (B) { B.x = 128; B.y = 158; B.vx = 0.4; B.vy = -1.2; B.kick = 0; }
    [[92, 196], [150, 196], [176, 196], [72, 196]].forEach(([x, y], s) => D.setPlayer(x, y, s));
    D.step(20); clean(G);
    const tap = (a, s, n) => { D.press(a, true, s); D.step(n || 1); D.press(a, false, s); };
    tap('right', 0); tap('left', 1); tap('left', 2); tap('right', 3);
    if (B) { B.x = 128; B.y = 150; B.vx = 0.3; B.vy = -0.6; }
    tap('jump', 0, 7); tap('shoot', 1); D.step(6); clean(G);
    return true;
  }
  // a solo round in full swing: the duck under a ceiling of 때 monsters, most of them caught in bubbles, one more on the way
  function stageSolo(D, G) {
    D.seed(+(Q.get('seed') || 5)); D.start(+(Q.get('round') || 2), 'duck');
    for (let i = 0; i < 600 && G.mode !== 'playing'; i++) D.step(1);
    D.step(+(Q.get('settle') || 150)); G.banner = null; G.bannerQ = []; G.words = [];
    const free = G.enemies.filter((e) => e.state === 'active');
    // (catch all but one: the bubbles float with a monster inside each, one monster still roams)
    const keep = free[free.length - 1];
    if (keep) keep.state = 'hold';
    D.trapAll();
    if (keep) keep.state = 'active';
    D.step(40); G.banner = null; G.bannerQ = []; G.words = [];
    const tap = (a, n) => { D.press(a, true, 0); D.step(n || 1); D.press(a, false, 0); };
    tap('jump', 6); tap('shoot'); D.step(6); D.step(0);
  }
  // crop (x, y, w, h) of a frame at a whole-number scale k into ctx at (dx, dy)
  function blit(ctx, frame, x, y, w, h, k, dx, dy) { ctx.imageSmoothingEnabled = false; ctx.drawImage(frame, x, y, w, h, dx, dy, w * k, h * k); }

  // the first boss (왕때꼬마) half lathered, two of its minions caught, the duck blowing at it
  function stageBoss(D, G) {
    D.seed(+(Q.get('seed') || 7)); D.start(5, 'duck'); D.setInvincible(true);
    for (let i = 0; i < 900 && !(G.boss && G.boss.state === 'fight'); i++) D.step(1);
    const b = G.boss; if (!b) return false;
    D.step(+(Q.get('settle') || 175));               // (its minions are out)
    D.trapAll(); D.soapBoss(5); D.step(26);
    b.state = 'fight'; D.setPlayer(Math.max(20, b.x - 62), 196); D.step(14);
    const tap = (a, n) => { D.press(a, true, 0); D.step(n || 1); D.press(a, false, 0); };
    tap('right', 2); tap('shoot'); D.step(6);
    G.banner = null; G.bannerQ = []; G.words = []; for (const q of G.players) q.invuln = 0;
    return true;
  }
  // a sprite frame (PG.SPRITES, PG.PALETTE) at a whole-number scale
  function spr(ctx, name, i, k, x, y, flip) {
    const f = PG.SPRITES[name][i], w = f[0].length;
    f.forEach((row, r) => { for (let c = 0; c < w; c++) { const ch = row[flip ? w - 1 - c : c]; if (ch !== '.' && ch !== ' ' && PG.PALETTE[ch]) { ctx.fillStyle = PG.PALETTE[ch]; ctx.fillRect(x + c * k, y + r * k, k, k); } } });
  }
  const INK = '#1c1530', SIGN = '"Black Han Sans"', BODY = '"Do Hyeon"';
  function tiles(ctx, W, H, bg, line, sz) {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.fillStyle = line;
    for (let x = 0; x < W; x += sz) ctx.fillRect(x, 0, 4, H);
    for (let y = 0; y < H; y += sz) ctx.fillRect(0, y, W, 4);
  }
  function text(ctx, t, x, y, px, font, fill, ring) {
    ctx.font = px + 'px ' + font; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    if (ring) { ctx.strokeStyle = INK; ctx.lineWidth = ring * 2; ctx.strokeText(t, x, y); ctx.strokeText(t, x, y + ring * 0.7); }
    ctx.fillStyle = fill; ctx.fillText(t, x, y);
    return ctx.measureText(t).width;
  }
  const CARDS = {
    boss: { bg: '#9fe6d6', line: '#86d6c4', pill: '혼자 하기', head: ['보스전'], body: ['거품을 맞혀 비누칠하고', '커다란 거품에 가둬 톡!'], art: [['duck_shoot', 0], ['boss_grime_idle', 0, 6]] },
    battle: { bg: '#ffc4d4', line: '#f7adc2', pill: '친구와 하기', head: ['배틀'], body: ['최대 4명이 거품 대결!', '친구를 거품에 쏙 가둬요'], art: [['duck_idle', 0], ['cat_trapped', 0], ['penguin_idle', 0]] },
    party: { bg: '#ffe48a', line: '#f6d368', pill: '친구와 하기', head: ['파티'], body: ['거품 축구, 왕관 뺏기 등', '미니게임 10가지로 순위 대결!'], art: [['cat_jump', 0], ['frog_jump', 0], ['otter_idle', 0]] },
  };
  function card(ctx, W, H, C, frame) {
    tiles(ctx, W, H, C.bg, C.line, 94);
    const k = 3, fx = W - 256 * k - 34, fy = (H - 224 * k) >> 1;
    ctx.fillStyle = INK; ctx.fillRect(fx - 10, fy - 10, 256 * k + 20, 224 * k + 20);
    blit(ctx, frame, 0, 0, 256, 224, k, fx, fy);
    const x = 48;
    ctx.font = '40px ' + SIGN; const pw = ctx.measureText(C.pill).width + 56;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x, 76, pw, 70, 35); ctx.fill();
    text(ctx, C.pill, x + 28, 126, 40, SIGN, '#ffffff');
    text(ctx, C.head[0], x, 290, 150, SIGN, '#ffffff', 10);
    C.body.forEach((t, i) => text(ctx, t, x, 386 + i * 66, 50, BODY, INK));
    C.art.forEach(([n, i, z], j) => { const f = PG.SPRITES[n][i], s = z || 9; spr(ctx, n, i, s, x + j * 196 + (z ? 60 : (16 - f[0].length) * s >> 1), H - 68 - f.length * s, j === 2 || !!z); });
  }
  function thumb(ctx, W, H) {
    tiles(ctx, W, H, '#a9ebdd', '#92dccb', 138);
    const bub = (n, i, k, x, y, fl) => spr(ctx, n, i, k, x, y, fl);
    bub('grime_trapped', 0, 14, 60, 60); bub('mold_trapped', 0, 11, 300, 240); bub('sponge_trapped', 0, 14, W - 290, 50, true); bub('fly_trapped', 0, 11, W - 480, 250, true);
    for (const [x, y, k] of [[300, 40, 6], [60, 350, 7], [W - 420, 60, 5], [W - 170, 340, 7]]) bub('bubble', 0, k, x, y);
    const ids = ['duck', 'capy', 'otter', 'penguin', 'cat', 'frog'].map((c) => (PG.SPRITES[c + '_idle'] ? c : 'capybara'));
    const s = 15, gap = (W - 120 - 6 * 16 * s) / 5;
    ids.forEach((c, j) => { const f = PG.SPRITES[c + '_idle'][0]; spr(ctx, c + '_idle', 0, s, Math.round(60 + j * (16 * s + gap) + (16 - f[0].length) * s / 2), H - 78 - f.length * s + (j % 2 ? 14 : 0), j > 2); });
    // the bath water and its foam in front of them
    ctx.fillStyle = '#ffffff'; for (let x = 0; x < W; x += 14) { const h = 2 + Math.round(1.2 * Math.sin(x / 38) + 1.2 * Math.sin(x / 91)); ctx.fillRect(x, H - 92 - h * 7, 14, 60); }
    ctx.fillStyle = '#6fd3ee'; ctx.fillRect(0, H - 70, W, 70); ctx.fillStyle = '#3fbfe0'; ctx.fillRect(0, H - 28, W, 28);
    ctx.textAlign = 'center';
    text(ctx, '뽀득뽀득', W / 2, 218, 190, SIGN, '#ffffff', 16); text(ctx, '목욕탕', W / 2, 428, 220, SIGN, '#ffd447', 16);
    ctx.textAlign = 'left';
  }

  async function main() {
    for (let i = 0; i < 300 && !(window.PG && PG.debug && PG.debug.local); i++) await sleep(20);
    const D = PG.debug, G = D.G;
    if (!D) { log('LISTING FAIL no PG.debug'); return; }
    D.audio && D.audio.mute && D.audio.mute(true);
    if (OUT === 'page') {
      const scene = Q.get('scene') || 'title';
      if (scene === 'solo') stageSolo(D, G);
      else if (scene === 'battle') { stageBattle(D, G); D.step(0); }
      else if (scene === 'party') { if (!(await stageSoccer(D, G))) { log('LISTING FAIL soccer never played'); return; } D.step(0); }
      else if (scene !== 'title') { log('LISTING FAIL no scene ' + scene); return; }
      await sleep(scene === 'title' ? 1500 : 300);
      log('LISTING READY page ' + scene + ' ' + innerWidth + 'x' + innerHeight);
      return;
    }
    const W = innerWidth, H = innerHeight, cv = document.createElement('canvas');
    cv.width = W; cv.height = H; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;width:' + W + 'px;height:' + H + 'px;background:#0a2327';
    const ctx = cv.getContext('2d');
    // (the web fonts by their own sheet: without it canvas text silently falls back to a system font)
    await new Promise((r) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = r; l.href = 'https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Do+Hyeon&display=block'; document.head.appendChild(l); });
    const TX = '뽀득목욕탕' + JSON.stringify(CARDS);
    try { await Promise.all(['"Black Han Sans"', '"Do Hyeon"'].map((f) => document.fonts.load('60px ' + f, TX))); } catch (e) { /* checked below */ }
    if (![...document.fonts].some((f) => /Black Han/.test(f.family) && f.status === 'loaded') || ![...document.fonts].some((f) => /Do Hyeon/.test(f.family) && f.status === 'loaded')) { log('LISTING FAIL the web fonts did not load'); return; }
    if (OUT === 'thumb') thumb(ctx, W, H);
    else if (OUT === 'og') {
      const k = 828 / H, o = document.createElement('canvas'); o.width = Math.round(W * k); o.height = 828;
      thumb(o.getContext('2d'), o.width, o.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(o, 0, 0, W, H);
    }
    else if (OUT === 'card' && CARDS[Q.get('scene')]) {
      const sc = Q.get('scene');
      const f = sc === 'boss' ? (stageBoss(D, G) ? grab(D) : null) : sc === 'battle' ? battle(D, G) : await soccer(D, G);
      if (!f) { log('LISTING FAIL scene ' + sc); return; }
      card(ctx, W, H, CARDS[sc], f);
    } else { log('LISTING FAIL no such output'); return; }
    document.body.appendChild(cv);
    await sleep(100);
    log('LISTING READY ' + OUT + ' ' + W + 'x' + H);
  }
  main().catch((e) => log('LISTING FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)));
})();
