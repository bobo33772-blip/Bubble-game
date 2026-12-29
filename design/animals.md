# 동물 6마리: 받은 그림 그대로 (12-23)

Ask: "추가로 동물들 디자인 퀄리티도 높여줘" -> a first mock ("좀 더 별로인데? 더 귀엽게 바꿔줘") -> a second one -> the owner's own
picture of the six animals: **"동물 이거대로 다시 그려줘 그대로. 디자인 변함없이"**. Then a second picture with a real duck in
place of the chick: **"사진속오리로 바꿔주고 몬스터도 바꿔줘"**.

Why: at 16x16 there is no room for the tuft, the mandarin, the scarf or a face. The picture is the design, so nothing is
redrawn by hand: the game takes its cells, and only moves them.

## Approaches
1. Redraw the picture at 16x16. Keeps the engine as it was, but the design is gone (two mocks showed it).
2. Show the animals as smooth images. Faithful, but soft pictures among pixels.
3. **A finer canvas (picked).** 3 cells per game pixel (256x224 -> 768x672). The picture has about 50 cells per animal,
   so a cell of the picture is a cell of the canvas. Maps, physics, netcode and the size of a body stay as they were.

## The picture -> the game
- `tools/animals/source.webp` is the picture (`duck.webp` the second one, for the duck); `python tools/animals/make.py` (Pillow + numpy) writes `src/animals.js`.
  It cuts each animal out, reads one colour per 8x8 px cell and settles them on up to 23 colours per animal. The otter
  is mirrored: every animal faces right.
- Poses are the same cells moved: legs lifted, wings and tails shifted, the whole figure turned (otter dash 62 degrees, penguin
  slide 68), eyes shut or crossed for the caught and dizzy ones. No pose is painted from nothing.
- `PG.ANIMALS[c]`: `pal`, `f` (idle 2, walk 4, jump, fall, shoot, dizzy + its move), `small` (48x48, in a bubble), `life`
  (24x24), `at` (where worn items hang, per frame), `hide` (cleared under a hat: the duck's tuft, the mandarin), `rot`, `face`, `twin`.
- A pose is 24x24 game px, drawn centred on the same 16 px body with its feet on the same line. Hits have not changed.

## Drawing (game.js)
- `RES = 3`. All drawing keeps the 256x224 coordinates (`ctx.setTransform(RES, ...)`); a frame has `k` cells per game px,
  so it is always drawn with its size: `drawImage(f.c, x, y, f.w, f.h)`. Without the size it comes out 3x too big (the
  solo life icons did; test "every animal: the 4 life icons").
- `fineFrame(d, W, H)`: a frame is its pixels, and its canvases are made when first asked for. Reading a canvas back is
  slow the first time and inexact in browsers that add noise to it (twin colours are swapped by exact colour).
- Worn items: enlarged to 4 cells per item pixel with Scale2x (their outline is as heavy as the animal's), placed on
  the `at` points, turned with a turned pose; cut off at the floor.
- Squash and stretch move whole rows and never resample.
- The canvas is shown pixel-exact when a cell is a whole number of screen pixels, else smoothed (fit()).

## Speed
- The background is kept already enlarged and opaque, the game canvas has no alpha, and a text line that stays is kept as one picture.
- With a graphics chip and the CPU slowed 6x a battle runs at 99-102 frames a second (81-84 before). Numbers: design/fine-grid.md.

## Monsters and bosses
Drawn by `tools/monsters/make.py` (-> `src/monsters.js`) in the animals' manner: the same grid, a dark outline, round shaded
bodies, two bright eyes. Each keeps its colour, its size and its way of telling anger, so nobody has to learn them again.

## Checks
- `tools/check-animals.js`: every pose there, in its box, on the floor, outlined, about as much animal as standing; item
  points; twin colours; six different silhouettes.
- `test-shop` (every item on every pose, cell by cell), `test-distinction` (twins, rings, life icons, solo baseline).
- Solo before / after, one sample per game pixel: only the animal and the life icons moved.

## Left as they are
- Items in the shop: drawn at 1 cell a game pixel and enlarged, so a little coarser than the animals.
- The app icons and the store pictures still use the 16x16 animals in sprites.js (`tools/make-icons.js`,
  `src/tests/listing.js`): they change with the store pictures (step 4), not with a deploy.
