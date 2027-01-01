# ADR 004: Native Browser Zoom Only (No Artificial Page Scaling)
_Date: 2026-12-06 session 001 | Status: active_

## Context
The original Figma export scaled the whole canvas as a static picture, breaking native browser zoom. During Screen `2.4` radar fixes, a temporary `content.style.zoom` was tested and explicitly rejected to honor the user's requirement for a real full-screen web app.

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| `transform: scale` / `content.style.zoom` | Quick fit of fixed Figma coords | Breaks native browser zoom; looks like a static Figma screenshot |
| Native responsive layout + contained SVG (`max-width: 540px` inside `.radar-hero-card`) | Behaves like a real website under Ctrl+/Ctrl- | Requires fixing individual overflowing Figma elements |

## Decision
Never apply `transform: scale` or `content.style.zoom` to the app root; fix layout containment directly in CSS/SVG — Source: `[user]`

## Consequences
- ✅ Full-screen native browser zoom works cleanly; all 12 labels of the 6-axis radar fit inside `.radar-hero-card`.
- ⚠️ Minor vertical spacing quirks on Figma-positioned Screen `2.4` elements (e.g., auto-expanded accordion) must be fixed in CSS.

## Confidence
HIGH — verified in live browser E2E (`7cd79fd5-72fa-445a-823f-0e509c88611d`).

## Revisit when
Never for root zoom; only if Screen `2.4` is fully rewritten from Figma absolute coordinates to pure CSS Grid/Flex.
