# Shared retained site-switch integration (2026-12-30)
Status: candidate, pending authenticated preview and device acceptance.

Root cause: desktop DX used location.assign for every station; LF desktop created a new iframe and removed the old one. Mobile had an existing retained native scroll-snap track but the auto-promotion was device gated. Use one retained track for mobile and desktop. Canonical source DX04L/shared-engines commit `7b745a0fbfe6497407e4e2f8f6ec3a83763c2475`, blob `ecf07b5ea5dbb95e8de36c1f7291b65651bdafa3` (Shared Engines PR #54). DX vendors source byte-for-byte; LF points to the same track via its existing same-origin DX mount. No station credentials, roles or Firebase rules changed.

## Existing feature inventory and acceptance
| Function | Expected behavior | Coverage |
|---|---|---|
| DX/YA/SR carousel | Native scroll-snap, warm frames unchanged; initial station may load once | Shared 30 rotation unit + browser fixture |
| Desktop hover controls & arrow keys | Left/right centered in viewport; not in input, menu, modal, drag, app/subpage; reduced motion | Shared desktop unit and authenticated preview |
| Parent/child identity | Existing DX/LF Superuser gate, isolated standalone YA/SR, no role broadening | Existing track-entry.test.cjs (9 pass) and preview |
| Login/expiry/logout/Welcome/sleep | Existing vault policy (including independent DX root, SSO pending, background denial) | Existing policy suite and device test |
| Header station menu | Explicit home target; ordinary sliding keeps existing frame state | Preview |
| Home/subpage/deep link | No sliding when app/subpage is active, route restored only after verified auth | Existing policy, preview |
| Background media | Original clc-shell-visibility event; background pause, foreground resume | Preview |
| Pull-to-refresh | Refresh only current station/active app; no unrelated iframe navigation | Preview |
| Cover/snapshot | Only first load/explicit refresh can wait; already-ready track slot not remounted | Shared tests + preview |
| LF shell/pinky/title/share/URL | Existing external app shell, mount/return and share paths unchanged; DX track covers all desktop/mobile | LF contract + preview |
| Version/cache | DX top home and proxied home scripts bumped; LF shell script bumped; immutable vendor lock | Code and byte checks |

## Release plan and rollback
Base DX `3836947b78fbec5b9c3eeef97f567a23f2c4d694`, LF `d69297b7818a15bec40329bbbc1c8d08e4ad9c86`. Shared engine first (candidate), DX then LF only after required checks, independent review, coordinated preview and authenticated mobile/desktop acceptance. Both consumer branches use `fix/site-switch-retained-20261230` for same-name LF/DX preview. Do not deploy one consumer ahead of its dependency. Rollback via reverting only the related consumer merge; no data migration. No changes to station repo YA/SR (served through existing DX adapter). A legacy LF frame-swap fallback remains for stale cached clients, not the normal track.

Local checks: 17 consumer unit/contract/entry tests passed and syntax checks passed. Local Chrome process could not launch in host; Shared Engines Chromium CI passed on identical source blob. Consumer CI, preview, production deploy/device acceptance are pending. Known pre-existing Shared Engines source-lock drift in unrelated desktop/app-entries.v1.js was reconciled to verified main commit 7c85d28cb7fe994c1e3b6c47422b9c915541541b (metadata only; no runtime change).
