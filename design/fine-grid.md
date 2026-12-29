# 화면 전체를 한 가지 픽셀 크기로 (12-29, 시안 B)

Ask: "픽셀스킬 ... 이거 보고 스킬 내역 검토한다음에 현재 디자인에 반영해서 디자인이 더 픽셀 게임처럼 자연스러운지 확인 및 비교해주고,
바로 반영하지말고 그려본다음에 나한테 검토 요청해줘" -> shown 현재 / A / B on real frames -> **"응 시안 B로 해주고, 참고할 픽셀 게임들
레퍼런스 디자인을 확인가능하면 해줘."**

Why: the animals and the monsters are drawn with 3 cells a game pixel (design/animals.md), but the places, the platforms and
the bubbles behind and among them still had cells three times as big. Two pixel sizes in one picture look pasted together.

## Approaches
1. Now: a fine animal on a coarse place.
2. A: the same sizes, only calmer colours behind and a contact shadow under the feet. Cheap, the two sizes stay.
3. **B (picked): one size.** Places, platforms and bubbles on the animals' grid, plus A's calmer background and shadows.

## What the reference games do (looked at on their store pages, 12-29; nothing copied)
| game | what it does | what we took |
|---|---|---|
| TowerFall Ascension | the edge you can stand on is bright, the inside of a wall is dark and nearly one colour | the top line is the brightest line of a platform; the frame round the map stays dark |
| Celeste | a whole background lives in a few close tones; only ledges carry bright snow | `AIR`: the place steps back toward its own dark |
| Owlboy | rich detail, but behind the hero it is greyer | `CALM`: joints and grain lose part of their contrast |
| Eastward | pools of light on the ground | a lamp in the picture throws its light on the platforms near it |

## How (src/fine.js)
- `develop`: a place is still painted at 256x208 as ramp + level + warmth (design/bath-scenes.md). Each pixel is then cut to
  3x3 cells: the level runs on between neighbours of the same surface, so shading gets finer without a new colour.
- **The staircase rule** (`cut`): only a step that goes on diagonally is rounded (Scale3x). A corner whose sides run straight
  is a corner of a tile, a pane or a board and stays square. Without this rule tiles and paper doors came out wobbly (the
  mock's worst flaw).
- A checker only on the one row where two levels meet. None on a level place.
- `tiles`: the five platform materials are drawn cell by cell, with a 5 px shade on the wall under them. `light`: the lamps.
- `cells`: bubbles, food, water, the crown, the shower and the like (`FINE_ART` in game.js) go through the same rule.
- `contactShade` (game.js): a soft patch on the platform under players, monsters, bosses and food, gone within a hop. Not
  on the podium or in previews.
- The wrestling stage (비누 씨름) is boards now; it was one flat brown.

Still coarse on purpose: score text, sparks and drops (1 game pixel). They change with the menus (step 2).

## Speed
CPU slowed 6x, the build before the new animals against this one:
- Battle, with a graphics chip as on a phone: 81-84 -> 99-102 frames a second. Without one: 60 -> 60 (a forced
  software frame costs more: 8-9 -> 12 ms).
- The start of a next round: 10-15 -> 1-2 ms. The first version of B took 31 ms on average and up to 90, so a round's picture is
  now made ahead, a slice (about a millisecond) at a time, while the round before is played; the last three are kept
  (`roundJob`, `warmRound`).

## Checks
- `tools/check-scenes.js` on all 33 maps, now on the fine picture: nothing in a place looks standable, every platform's top
  line stands out (weakest +85), few colours, the fine grid is really used, painted the same twice.
- Solo baseline (`test-distinction`): with only this look taken out again, the build gave the old three hashes exactly, so
  only the look moved. Maps, physics, hits and netcode are as they were.
