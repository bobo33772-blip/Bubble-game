# 목욕탕 배경: 테마 5개를 서로 다른 장소로 (12-23)

Ask: "해당스킬써서 게임 디자인 퀄리티를 확 높이고싶은데 가능해" -> shown 지금 / A 동네 목욕탕 / B 눈 오는 노천탕 on the
real battle frame -> "응 시작해주고 뭐 어떻게 할 건지 구조 먼저 짜고 알려줘 단계별로".

Why: the animals and bubbles read well; behind them there is only a dark grid, so the game does not look like a
bathhouse. One flat tile is used for walls and platforms alike, and the steam is a smooth gradient in a pixel game.

## Approaches
1. One picture for every map (A or B). Cheapest, but 33 maps still look alike.
2. **One place per theme (picked).** Every map already has a theme 0-4, so five scenes cover all 24 rounds, 4 battle
   arenas and 5 party stages with no change to maps or netcode.
3. A picture per map (33). Most variety, far more work, and heavier to load.

## The five scenes
| theme | place | battle / party maps on it |
|---|---|---|
| 0 민트 | 때밀이방: 세신 침대, 초록 때수건, 물바가지 | 때밀이 링, 거품 축구장 |
| 1 분홍 | 대욕장: 높은 창, 기둥, 꽃잎 (was 탈의실; both party maps on it are a bath and a corridor) | 물 차는 대욕장, 살금살금 복도 |
| 2 하늘 | 눈 오는 노천탕 (mock B) | 냉온탕 대결, 무대 목욕탕 |
| 3 노랑 | 사우나: 나무 벽, 달군 돌, 모래시계 | 사우나 계단, 비누 평상 |
| 4 대리석 | 동네 목욕탕: 타일 벽화, 거울, 수도꼭지 (mock A) | 대중탕 한판 |

## Structure
- `src/scenes.js` (new, before game.js in build.js ORDER): `PG.SCENES[theme] = { paint(buf), tiles: ramp }`.
  - `paint` writes colours into one W x PF_H pixel buffer (Uint32Array -> putImageData), never fillRect per pixel.
  - `PG.sceneCanvas(theme)`: painted once, kept. Warmed up one theme at a time while a menu is open.
- `buildRoundCanvas(L)` = kept scene + pool shade + joined tiles for this map + drain and shower (as now).
- Joined tiles: lit top lip, shaded underside, end caps, 16 px slabs, a few variants. Frame walls: a darker ramp than
  the platforms, so what you can stand on is always the brightest solid thing.
- `drawWisps`: hard-edged pixel puffs instead of radial gradients.
- Drawing only: maps, collision, snapshots, NET_V and PARTY_V stay as they are.

## Rules (from the pixel-art skill, checked by a test)
- Nothing in a scene may look standable or swimmable: no bright top lip (platforms only), no water where the map has
  none (A's ledges are dark, B's spring lies behind a rim of stones). `tools/check-scenes.js` checks it on every map.
- Scene brightness stays under the platforms and under every animal's ring; bubbles must read on the lightest spot
  (moon, lamps). Red / pink stays low: the 열탕 water and hits use it.
- One ramp per scene (about 24 colours), shadows toward blue, light toward yellow; one ordered dither; whole pixels.

## Speed (measured on the mocks, CPU slowed 6x)
now 16-22 ms per round start; mock A 130-264 ms, mock B 224-295 ms. Target: at most 30 ms at round start with the
scene kept, and no change to the frame rate during play. Built (themes 2 and 4): 5-13 ms, all scenes ready before the
first round (`warmScenes`).

## Steps
1. PR 1 배경 + 발판: structure -> A and B for real -> a look by the user -> the other three -> all 33 maps on one sheet.
2. PR 2 첫 화면 + 메뉴: pixel frames for panels and buttons.
3. PR 3 움직임: snow, water shimmer, lamp flicker, landing dust. Off with reduced motion; frame rate measured again.
4. Toss .ait and new listing pictures (the old ones would show the old backgrounds).

Non-goals: redrawing animals or bubbles, new maps, rule changes, image files.
