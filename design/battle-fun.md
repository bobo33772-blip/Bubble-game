# 배틀 재미: 복수 표시 + 연속 KO, 막판 30초 열탕 (12-20)

Ask (12-19): "추가로 배틀 재미 기능을 추가할 수 있을까 추천해줘. 배틀자체에서 좀 재미있게" -> picked
"복수 표시랑 막판 30초 열탕 둘 다 해줘". Battle only, never 파티 (`G.party`, `G.mini`).

## 1. 복수 (revenge)
- `p.nem`: the slot that last KO'd `p` (-1 none). Set in `knockOut(v, by)`: `v.nem = by.slot`.
- A KO of your `nem` is a revenge: `KO_PTS + REV_PTS` (500 + 300), the word "복수 성공!" instead of "뽀득 KO!",
  and your `nem` clears (the victim now has you as its `nem`).
- Mark: an anger mark (💢, 9x9 pixel rows `REV_MARK`) beside the nem's head, pulsing (`drawRevMarks`, after the tag
  arrows). Online: only my own nem, red. One screen: every animal's, in the victim's colour (stacked if several).
- Online: the host owns `nem`; it rides the player row as index 26 (after the ammo pair). An older host's row has no
  [26] -> -1 (no mark), an older guest ignores the extra element.

## 2. 연속 KO (streak)
- `p.streak`: KOs since `p` was last KO'd (a stun does not reset it). 2 -> "더블 뽀득!", 3 -> "트리플 뽀득!",
  4+ -> "뽀득 폭주!"; sub-line "<name> N연속 KO". `queueBanner(..., 75, 'ticket low')`, so it waits for a banner up.
- Cosmetic only (no points). Guests see it through the host's banner (`g.bn`).

## 3. 막판 30초 열탕 (hot water)
- Only in a battle whose length is at least `HOT_MIN` (1:00). At `left <= HOT_LEFT` (0:30) the host sets `bt.hot`:
  banner "열탕!" / "바닥이 끓어요 · 이제 점수 2배!" ('hurry'), sfx `scald_warn`, music 'hurry'. Snapshot flag `g.ht`.
- The water rises from the floor top (`HOT_FLOOR` = 216) to `HOT_Y` (206) over `HOT_RISE` (3 s) - harmless while
  rising. Once risen, `hitTest` counts feet below `HOT_Y + HOT_SLACK` as a hit -> the usual stun (-100, "어질!").
  Each page judges its own animals (a guest its own body, then its hit claim), from its battle clock.
- Every point won counts double while hot (`addScore`, and a number `popup` shows the doubled value). A stun's
  -100 is not doubled. Guests replay the host's popups as they are (no second doubling).
- `respawnBattle` skips spawn spots whose feet line sits below the surface (the floor spawns of every arena).
- Drawing (`hotDraw`, in front of the animals): a translucent pink band, a pale rolling surface line, bubbles rising
  and popping and steam wisps once it boils. The HUD clock turns pink.

## Tests
- `src/tests/battle-fun.js` (run-all `battle-fun`, screenshot `battle-fun-hot`): marks, revenge points, the three
  banners, reset on a new match, start at 0:30 and not before, no burn while rising, floor burned / shelf safe,
  double KO points, dry respawn, the stun still -100, no 열탕 in a 30 s battle.
- `src/tests/battle-net.js` `fun` room: the host's mark and 열탕 reach the guest; guest and host both burned.
