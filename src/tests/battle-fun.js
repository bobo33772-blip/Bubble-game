// 배틀 재미 (12-20, design/battle-fun.md): 복수 표시 + 연속 KO 배너, 막판 30초 열탕. One engine, four local players,
// driven through PG.debug (virtual time). Built to C:/Temp/bogeul/test-battle-fun.html.
// Prints "FUN PASS/FAIL <name>", "FUN INFO ..." and "FUN DONE pass=N fail=M".
(function () {
  'use strict';
  let pass = 0, fail = 0;
  window.addEventListener('error', (e) => console.log('FUN page error: ' + e.message + ' @' + e.lineno));
  const log = (s) => console.log(s);
  function t(name, fn) {
    let r;
    try { r = fn(); } catch (e) { r = 'exception ' + (e && e.message) + ' @ ' + String((e && e.stack) || '').split('\n')[1]; }
    if (r === undefined || r === true) { pass++; log('FUN PASS ' + name); } else { fail++; log('FUN FAIL ' + name + ': ' + r); }
  }

  function run() {
    const D = PG.debug, G = D.G;
    const P = (slot) => G.players.find((p) => p.slot === slot);
    const step = (n) => D.step(n === undefined ? 1 : n);
    const until = (cond, max) => { for (let i = 1; i <= max; i++) { step(1); if (cond()) return i; } return -1; };
    const park = (e) => { e.state = 'descend'; e.delay = 1e9; e.startY = -300; e.t = 0; e.y = -300; };
    const B4 = ['duck', 'cat', 'frog', 'penguin'];
    function battle(opts) {
      D.seed(40); D.local.battle(B4, Object.assign({ arena: 0, time: 3, intrusion: false }, opts || {})); D.setInvincible(true);
      G.enemies.forEach(park); G.battle.enemyT = 1e9; G.battle.powerT = 1e9;
      for (const p of G.players) p.invuln = 0;
      step(30);
    }
    // everyone apart on the top shelves / floor corners, then v caught in trapper's bubble and popped by popper
    function spread() { D.setPlayer(20, 196, 0); D.setPlayer(220, 196, 1); D.setPlayer(20, 30, 2); D.setPlayer(220, 30, 3); step(20); }
    function ko(v, trapper, popper) {
      for (const p of G.players) { if (p.koT) until(() => !p.koT, 120); p.invuln = 0; }
      spread();
      if (!D.trapPlayer(v, trapper)) return 'could not trap ' + v;
      const b = P(v).trap.b;
      let n = 0;
      while (!P(v).koT && n < 40) { D.setPlayer(b.x, b.y, popper); step(1); n++; }
      return P(v).koT ? true : 'no KO of ' + v + ' by ' + popper;
    }

    // ---------------------------------------------------------------- 복수 / 연속 KO
    t('a KO marks the popper on the victim (nem), starts the popper\'s streak, pays 500', () => {
      battle();
      const s2 = P(2).score;
      const r = ko(1, 0, 2); if (r !== true) return r;
      if (P(1).nem !== 2 || P(2).streak !== 1 || P(1).streak !== 0) return JSON.stringify({ nem: P(1).nem, st2: P(2).streak });
      if (P(2).score - s2 !== 500) return 'paid ' + (P(2).score - s2);
      if (!G.words.some((w) => w.txt === '뽀득 KO!')) return 'no 뽀득 KO! word';
    });
    t('복수 성공: KO-ing the one who KO\'d you pays 500 + 300, says so, clears your mark and marks you on them', () => {
      G.words = [];
      const s1 = P(1).score;
      const r = ko(2, 0, 1); if (r !== true) return r;
      if (P(1).score - s1 !== 800) return 'paid ' + (P(1).score - s1);
      if (!G.words.some((w) => w.txt === '복수 성공!')) return 'no 복수 성공! word: ' + G.words.map((w) => w.txt).join(',');
      if (P(1).nem !== -1 || P(2).nem !== 1) return JSON.stringify({ n1: P(1).nem, n2: P(2).nem });
      if (P(2).streak !== 0 || P(1).streak !== 1) return 'streaks ' + P(1).streak + ' ' + P(2).streak;
    });
    t('연속 KO: the 2nd KO in a row brings 더블 뽀득!, the 3rd 트리플 뽀득!, then 뽀득 폭주! (name + count)', () => {
      const seen = [];
      const grab = () => { if (G.banner) seen.push(G.banner.main + '|' + G.banner.sub); for (const q of G.bannerQ) seen.push(q.main + '|' + q.sub); };
      let r = ko(0, 3, 1); if (r !== true) return r; grab(); step(80); grab();
      r = ko(3, 0, 1); if (r !== true) return r; grab(); step(80); grab();
      r = ko(2, 0, 1); if (r !== true) return r; grab(); step(80); grab();
      const has = (m, k) => seen.some((x) => x.indexOf(m + '|') === 0 && x.indexOf(k + '연속 KO') > 0);
      log('FUN INFO banners ' + [...new Set(seen)].join(' / '));
      if (P(1).streak !== 4) return 'streak ' + P(1).streak;
      if (!has('더블 뽀득!', 2) || !has('트리플 뽀득!', 3) || !has('뽀득 폭주!', 4)) return 'banners ' + [...new Set(seen)].join(' / ');
    });
    t('a fresh match forgets marks and streaks', () => {
      battle();
      if (G.players.some((p) => p.nem !== -1 || p.streak !== 0)) return JSON.stringify(G.players.map((p) => [p.nem, p.streak]));
    });

    // ---------------------------------------------------------------- 막판 30초 열탕
    t('열탕 starts at 0:30 left: banner, hurry music, pink clock state; not before', () => {
      battle();
      D.setTimeLeft(31); step(30);
      if (G.battle.hot) return 'hot at ' + G.battle.left;
      const n = until(() => !!G.battle.hot, 60);
      if (n < 0) return 'never hot';
      if (!(Math.abs(G.battle.left - 1800) <= 1)) return 'hot at ' + G.battle.left;
      if (!G.banner || G.banner.main !== '열탕!') return 'banner ' + (G.banner && G.banner.main);
      if (G.music !== 'hurry') return 'music ' + G.music;
    });
    t('the water rises for 3 s without burning, then a player on the floor is stunned and a player on a shelf is not', () => {
      D.setInvincible(false);
      for (const p of G.players) p.invuln = 0;
      // P1 on the floor, P2 on the left side shelf (row 21: feet y 184), P3 / P4 up top
      D.setPlayer(60, 196, 0); D.setPlayer(20, 160, 1); D.setPlayer(20, 30, 2); D.setPlayer(220, 30, 3);
      step(60);
      if (P(0).stunT > 0) return 'stunned while it was still rising';
      if (!(P(0).onGround && P(1).onGround)) return 'not standing ' + P(0).y + ' ' + P(1).y;
      const n = until(() => P(0).stunT > 0, 150);
      if (n < 0) return 'the floor player was never burned (left ' + G.battle.left + ', y ' + P(0).y + ')';
      log('FUN INFO burned at ' + (1800 - G.battle.left) + ' frames into the 열탕');
      if (!(1800 - G.battle.left >= 180)) return 'burned before it rose: ' + (1800 - G.battle.left);
      if (P(1).stunT > 0) return 'the shelf player was burned at y ' + P(1).y;
      D.setInvincible(true);
    });
    t('during the 열탕 a KO pays double (1000) and the KO\'d one comes back on a dry spot', () => {
      for (const p of G.players) p.stunT = 0;
      const s3 = P(3).score;
      const r = ko(0, 1, 3); if (r !== true) return r;
      if (P(3).score - s3 !== 1000) return 'paid ' + (P(3).score - s3);
      if (until(() => !P(0).koT, 120) < 0) return 'no respawn';
      if (!(P(0).y + 16 <= 206 + 0.5)) return 'respawned under the water at feet ' + (P(0).y + 16);
    });
    t('a stun still costs 100 (not doubled)', () => {
      P(2).score = 1000; P(2).invuln = 0; P(2).stunT = 0;
      D.hitPlayer(2);
      if (P(2).score !== 900) return 'score ' + P(2).score;
    });
    t('no 열탕 in a battle under a minute', () => {
      battle({ time: 0.5 });
      D.setTimeLeft(29); step(30);
      if (G.battle.hot) return 'hot in a 30 s battle';
    });
    log('FUN DONE pass=' + pass + ' fail=' + fail);
  }
  // screenshot scene #hot: 0:25 left (the water boiling), P2 KO'd by P3 (its mark over P3, in P2's colour), a 연속 KO banner
  function shot() {
    const D = PG.debug, G = D.G, P = (slot) => G.players.find((p) => p.slot === slot);
    D.seed(40); D.local.battle(['duck', 'cat', 'frog', 'penguin'], { arena: 0, time: 3, intrusion: false }); D.setInvincible(true);
    D.step(30);
    P(1).nem = 2; P(2).streak = 1;
    D.setTimeLeft(25.5);
    D.setPlayer(52, 160, 0); D.setPlayer(196, 160, 1); D.setPlayer(132, 100, 2); D.setPlayer(150, 60, 3);
    D.step(40);
    console.log('FUN SHOT READY hot ' + JSON.stringify({ hot: !!G.battle.hot, left: G.battle.left }));
  }
  function go() {
    if (!window.PG || !PG.debug || !PG.debug.G || !PG.debug.local) return setTimeout(go, 30);
    setTimeout(() => { try { if (location.hash === '#hot') shot(); else run(); } catch (e) { console.log('FUN FAIL exception ' + e.message); console.log('FUN DONE pass=' + pass + ' fail=' + (fail + 1)); } }, 60);
  }
  go();
})();
