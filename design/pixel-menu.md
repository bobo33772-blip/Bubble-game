# 첫 화면과 메뉴도 같은 픽셀로 (12-30, 시안 C + B의 버튼)

Ask: "응 첫 화면이랑 메뉴 시안 그려줘" -> shown 지금 / A / B / C of the title and the room -> **"C좋다 근데 버튼은 B처럼"**

Why: the playfield is one pixel size since design/fine-grid.md, but everything around it was still web boxes: thin round lines,
soft shadows, a glow on the logo, letters of the score three times as coarse as the animals.

## Approaches
1. A: a red cloth over the door, the animals in a wooden shoe locker. The animals big, but the place is a wall of wood.
2. B: a tiled wall, the animals in wash tubs, **soap bars with foam as buttons**. Bright, further from the game's own dark places.
3. **C (picked): the open-air bath at night.** The animals sit in the water, the picked one stands on the deck next to its board.
   With **B's buttons**.

## What it is
- **One place behind every menu.** The title is the bath itself; 친구와 하기, the room, the shop and 친구 순위 lie in front of the
  same bath, as wide as the page. In the room the seats are in the water: an empty one is a wooden tub.
- **Boards, plates, soap.** What you read is ink on a wooden board. What names someone is a navy plate. What you press is a bar of
  soap (yellow: the main thing, pink: friends, mint: shop, cream: the rest); held, it sinks.
- **The logo** is drawn by hand, letter by letter, with snow on top.
- **The score letters** are the same 5x7 letters grown to 15x21 cells with rounded corners (Scale3x), a cell bolder, the lower third
  a shade darker. Sparks and drops lie on the art's grid.
- **Animals: unchanged**, only bigger.

## How
- `src/menu.js` draws all of it once at the start (no picture files): `menuFrames` (corners that `border-image` stretches: page.html
  gets them as `--art-<name>`), `menuLogo`, `menuBath` (map 2's scene behind rocks, water and planks), `menuSoak` (an animal in the
  water, or the rings it left).
- **`--c` is one cell of the pictures in CSS px**, on the game screen and on the panels, set by `menuCells()`. Every size in the
  "pixel menus" block of page.html is a multiple of it. `--ir` draws them sharp only when a cell is a whole number of device px.
- `.pg-lite`: on a PC a cell is so big that a finger-high button would be all corner; there the panels' buttons take the small bar.
  A phone-sized window (600 px wide or 560 px high at most) takes the small cell at any density: the panels are laid out for it.
- **Text stays text** (Black Han Sans for signs, Gowun Dodum for reading): a screen reader, the browser's zoom and nicknames in any
  letter keep working. Black Han Sans clogs below about 14 px, so small buttons use Gowun Dodum bold.
- If the pictures cannot be made (`pg-pix` missing), the plain boxes stay.

## What went
- From the title: the slogan, the keyboard line and the bubble's description (no room at phone size; the hints under the screen on a
  PC stay). The install pill lies over the line above the logo.
- From the room on a phone lying down: 게임 설정 is one line with 바꾸기, so that seats, animals and 시작 are in one view. 바꾸기 opens
  the sheet; back and Esc close the sheet before they leave the room.
- The draw tab on a phone lying down has its two buttons beside the machine, so that the ten results and 닫기 are in view.

## Cost (CPU 6x slower, 844x390)
A bath 4-12 ms, all frames 13 ms, each once. Nothing is painted while a round runs. The baths of the panels are kept until the size
changes; scrolling the room only moves its canvas.

## Checked
- `distinction` 1: with the sparks off, the playfield under the score bar hashes the same as before this change; only the bar, its
  letters and the sparks moved.
- Every menu photographed at 844x390, 568x320, 390x844 and 1000x980.
