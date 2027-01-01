# Session 011 — 2026-12-11 — Add Brevo HTTPS API email delivery for Render Free tier (`8c6ce09`)
← [session_010](./session_010_2026-12-11_commit-push-render-deploy.md)

## Session Intent
Add Brevo Transactional Email HTTPS API (`BREVO_API_KEY` + `MAIL_FROM`) to `backend/auth.py` so OTP emails work on Render Free tier (which blocks outbound SMTP ports 25/465/587), verify it, and push to `origin/R&D`.

## What actually happened
1. Diagnosed Render Free SMTP failure: Render blocks outbound ports `25`, `465`, `587` on free web services; only HTTPS (`443`) works.
2. Added Brevo v3 HTTPS API (`https://api.brevo.com/v3/smtp/email`) support in `backend/auth.py` (highest priority when `BREVO_API_KEY` is set, pure `urllib.request`, 300 emails/day free to any recipient without custom domain).
3. Updated `render.yaml` and `docs/DEPLOY_RENDER.md` to recommend Brevo API for Render Free.
4. Verified `py_compile` + mocked HTTP request payload/headers (`BREVO API HANDLER VERIFIED OK`), committed as `8c6ce09`, and pushed to `origin/R&D`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Add Brevo HTTPS API (`BREVO_API_KEY`) as primary Render Free mail transport | Paid Render + SMTP vs Resend (1 email without domain) vs Brevo HTTPS API | Render Free blocks SMTP ports 25/465/587; Brevo gives 300/day over HTTPS to any recipient without a custom domain | `[user]` + `[external]` |

## What we tried that didn't work
- `smtp.gmail.com:465` on Render Free → blocked at network level by Render (outbound SMTP ports 25/465/587 are disabled on Free plan) — DO NOT use SMTP on Render Free.

## What works now (with evidence)
- Unit test of `_send_otp_email` with `BREVO_API_KEY` + `MAIL_FROM`: `BREVO API HANDLER VERIFIED OK` (`https://api.brevo.com/v3/smtp/email`, `Api-key` header, `sender`/`to`/`textContent`).
- Commit `8c6ce09` pushed to `origin/R&D`.

## Files changed
- `backend/auth.py` — added Brevo HTTPS API branch before Resend/SMTP
- `render.yaml` — switched default mail env keys to `BREVO_API_KEY` + `MAIL_FROM`
- `docs/DEPLOY_RENDER.md` — documented Render Free SMTP block & Brevo setup
- `.project-brain/*` — updated session 011 memory (gitignored)

## Magic values introduced
- _(none)_

## Bugs found → none | Insights → none | ADRs → none

## End state
Branch `"R&D"` is synced with `origin/R&D` at `8c6ce09`. Render will auto-deploy once user updates `LLM_API_URL` and adds `BREVO_API_KEY` in Environment tab.

## Session Intent check
Achieved 100%.
