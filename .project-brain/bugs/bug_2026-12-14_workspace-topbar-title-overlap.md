# BUG: Workspace Topbar Title Overlaps Mode Badge & Mobile Timer
_Filed: 2026-12-14 session 027 | Status: fixed_
_Fixed: 2026-12-14 session 027_

## Symptom
1. In `1:3955` workspace topbar, long task titles (`"Прод упал с 500: инцидент Django + PostgreSQL"`) overlapped the `"тренировка"` label because both `.ft` nodes used Figma fixed `left` offsets.
2. On mobile `390×844` in `1:4039`, `[data-nm="Таймер"]` overlapped `.ws-topbar-title`.

## Root cause
Desktop `.ws-topbar-title` children relied on static Figma `left: 0` / `left: 252px` coordinates instead of flex layout, and `[data-nm="Таймер"]` was not right-pinned inside `.ws-topbar` on narrow viewports.

## Fix
Converted `.ws-topbar-title` to flex with `gap: 10px`, `text-overflow: ellipsis` on the title, pill styling on the mode badge, right-pinned `.ws-topbar [data-nm="Таймер"]`, and `right: 104px` on mobile `.ws-topbar-title` in `frontend/styles.css`.

## Verification
Browser E2E on `http://127.0.0.1:8765/index.html?v=29`:
- Desktop `1440×900` (`1:3955`): title `x=56..419.39`, badge `x=429.39..515.98` (10px gap, 0 overlap).
- Mobile `390×844` (`1:4039`): title `x=48..286`, timer `x=296..376` (`overlaps=false`, 10px gap, 0 console errors).

## Affected files
- `frontend/styles.css` — `.ws-topbar-title`, `.ws-topbar [data-nm="Таймер"]`
