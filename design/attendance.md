# 출석 도장 (attendance stamps)

The day bonus of `design/shop.md` 3.4 made visible. Nothing in the economy changed: same amounts, same streak, same
store fields (`bd` the last bonus day, `bs` the streak), same Firestore rules (a 40-coin step fits `coinStepOk`).

| | |
|---|---|
| Where | A chip on the title's score line, beside the trophy badge: `출석 +20` (cream, pink rim) while today's stamp waits, `출석 1일` (quiet) after it. Narrow screens (<= 26em) drop the word 출석 and the league icon so the line never wraps |
| Opens | Only on a tap. **Never by itself**: the 앱인토스 UX rules refuse a popup or bottom sheet on entry |
| The card | `#pg-att`, five stamps: 20 / 25 / 30 / 35 / 40 (`COIN.day`; the fifth is "5일부터"), 도장 찍기, 닫기 |
| Pays | `attClaim` -> `dayBonus(S, today)`, the one place that books the day bonus. `coinGive` calls the same function, so the day's first paid game pays it when the stamp was not taken, and the two can never both pay |
| Streak | A missed day starts again at 1. Day 5 and later pay 40 |
| Clock | As `coinGive`: a bonus day later than tomorrow (a wrong clock) is forgotten; a clock set back pays nothing |
| Hidden | When the store keeps nothing or is read-only (`TRO.mem`, `TRO.ro`) |
| Input | Escape and Toss's back close it; Enter / Space press the focused button; nothing starts behind it |
| Home screen | Toss build only: under the rule, "오른쪽 위 ··· 에서 홈 화면에 추가하면 바로 들어와요" (`ATT_TX.home`). The game cannot add the shortcut itself (only Toss's 더보기 menu can, Toss 5.246.0+); a visit through it counts as organic |

Tests: `shop` (the `att:` lines), `toss` (T6 att), `toss-fit-att-640` / `-844`.
