# 목욕탕 배경: 테마 5개를 서로 다른 장소로 (12-23)

Since 12-29 the finished picture is cut to 768x624 cells and the platforms, the lamplight and the rules' numbers live in
`src/fine.js`: read design/fine-grid.md after this. What a place is and how it is painted is still as below.

Ask: "해당스킬써서 게임 디자인 퀄리티를 확 높이고싶은데 가능해" -> shown 지금 / A 동네 목욕탕 / B 눈 오는 노천탕 on the
real battle frame -> "응 시작해주고 뭐 어떻게 할 건지 구조 먼저 짜고 알려줘 단계별로". After the first two scenes: "응 나머지
3장도 그려줘, 그리고 이전보다 픽셀디자인이 퀄리티가 훨씬좋았으면 좋겠어" -> a new way of painting, and all five done again.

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
| 0 민트 | 때밀이방: 세신 침대, 때수건, 갓등, 배관과 밸브 | 때밀이 링, 거품 축구장 |
| 1 분홍 | 대욕장: 노을 창, 기둥, 사자 분수, 덩굴 (was 탈의실; both party maps on it are a bath and a corridor) | 물 차는 대욕장, 살금살금 복도 |
| 2 하늘 | 눈 오는 노천탕: 달, 산, 기와집, 등불, 돌담 | 냉온탕 대결, 무대 목욕탕 |
| 3 노랑 | 불가마 사우나: 돌 가마, 통나무 벽, 장작, 모래시계 | 사우나 계단, 비누 평상 |
| 4 대리석 | 동네 목욕탕: 타일 벽화, 거울, 수도꼭지, ♨ 포렴 | 대중탕 한판 |

## Structure
- `src/scenes.js` (before game.js in build.js ORDER): `PG.SCENES[theme] = { name, paint(studio) -> frame }`.
  - `PG.sceneBuf(theme)`: the scene painted once and kept. `warmScenes` paints them one at a time in idle moments after
    boot, so a round start only copies one.
  - `PG.paintRound(theme, map)`: a copy of the kept scene + this map's joined tiles, ready for putImageData.
- `buildRoundCanvas(L)` = `paintRound` + pool shade + drain and shower.
- **The studio.** A pixel holds a ramp (a row of hand-picked colours, dark to light, shifting hue), a level on it and a
  warmth. Lamps, shafts and shadows move the level and the warmth, never the colour itself: light always lands on a
  picked colour and falls in clean steps, with a checker only on the row where two steps meet. This is what the first
  version lacked: it had flat fills with a gradient dithered over them.
- **Hold-back.** When a scene is developed, a colour brighter than 98 is pulled down (yellow toward orange, white toward
  blue). Platforms, animals and bubbles stay the brightest things on every map.
- Tiles per theme, drawn by hand (16 px slabs, rounded ends, a 3 px shadow under them): glazed tile, pink marble with a
  gold line, snow on wood with icicles, planks, white marble. The side walls belong to the place: glazed pillars,
  columns, a dry-stone wall, round logs, lotus tiles.
- `drawWisps`: hard-edged pixel puffs instead of radial gradients.
- Party stages that drew see-through panels over the old grid are opaque now: the 매점 fridge and counter, the 수도꼭지
  panel, the glass dividers of 펑! 비눗방울.
- Drawing only: maps, collision, snapshots, NET_V and PARTY_V stay as they are.

## Rules (from the pixel-art skill, checked by `tools/check-scenes.js` on all 33 maps)
- Nothing in a scene may look standable: no bright run of 12 px or more that is dark both above and below. The check found the
  lamp bottoms, a towel and the pillows on the 세신 침대, all toned down.
- Every platform's top line stands out from what is behind it. Weakest now: +74 (theme 4), +85 to +117 on the others.
- Mean brightness 48-67; at most 2.5% of a scene is bright. 36-85 colours a scene.
- Red / pink stays low: the 열탕 water and hits use it. Whole pixels only.

## Speed (CPU slowed 6x)
- A round start: 6-11 ms (the old wall 16-22 ms, the mocks 130-295 ms).
- Painting a scene once: 74-163 ms (12-30 ms on this PC), in idle time. All five were ready before the first round.
- `src/scenes.js` is 70 KB of source; no image files.

## Steps
1. PR 1 배경 + 발판: structure -> A and B for real -> the other three, and all five in the new method -> all 33 maps on one sheet.
2. PR 2 첫 화면 + 메뉴: pixel frames for panels and buttons.
3. PR 3 움직임: snow, water shimmer, lamp flicker, landing dust. Off with reduced motion; frame rate measured again.
4. Toss .ait and new listing pictures (the old ones would show the old backgrounds).

Non-goals: redrawing animals or bubbles, new maps, rule changes, image files.
