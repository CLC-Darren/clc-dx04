# Quick Drop — shared LF / DX system widget

Canonical shared frontend and artwork: this directory, hosted by DX Pages under /shared/widgets/quick-drop/. LF must reference this version, not fork the implementation. DX Utility exposes it only to Superusers; LF Family keeps its existing authenticated-member entry, with Viewer read-only policy intended. YA/SR not enabled. Both sites are intended to share one private R2 Standard bucket quick-drop and one quota coordinator (personal Cloudflare account, suffix 8b45). 5 GB total across both sites, 2 GB per file, 30 days, remaining planned 5 GB of the account's 10 GB-month free storage for future features.

## Status / deployment gate
Frontend extraction and both integration adapters are on feature/quick-drop branches. The canonical shared backend is now services/quick-drop/worker.js in DX, with separate LF/DX Firebase lookup and DX superuser allowlist, CORS for the site header, and a single quota coordinator. Deployment configuration targets personal Cloudflare. Manual GitHub Actions workflow uses QUICK_DROP_CF_API_TOKEN. Worker deployment succeeded; frontend endpoint configured. Authenticated upload/download acceptance pending. Remove obsolete LF-only source after canonical backend and frontend are verified. Publish canonical DX assets before switching LF production, and validate preview asset URLs before merge.

Regression: LF Notes/Photo and layout; DX desktop cards and layout; role changes/logout; cross-site upload/download; parallel quota enforcement; expiration and large-file transfers. Both sites use same files and same capacity, not separate 5 GB allocations.

## Quick Drop v4 — file and message tabs
- Shared LF/DX message board via the existing authenticated Worker and quota coordinator; plain text with line breaks, copy, individual deletion, and automatic refresh every 5 seconds while open. No fixed message-count limit; per-message safety limit is 16,000 UTF-16 characters.
- Completed files and messages expire 30 days after upload/send. Legacy completed file metadata uses its old expiry plus 23 days; deleted files cannot be recovered. Incomplete uploads retain the original 7-day reservation timeout.
- Each tab has its own confirmed clear-all action. File clear removes completed files only, so it does not interrupt in-progress uploads. Viewers remain read-only; writers share the same board and file list, with existing auth policy unchanged.
- Backend tests cover permissions, more than 10 messages, cross-site list visibility, retention, and clear-all. Authenticated browser smoke test and actual R2 bucket lifecycle policy verification remain manual acceptance items.

## Quick Drop v7 — tool modal sheet
Follow [common development guidelines §7-2-1](../../../docs/clc-dev-guidelines.md): a fixed top header with accessible 44px close button, persistent tabs and footer, independently scrollable content, bottom-aligned rounded mobile sheet with safe-area padding, centered desktop/tablet dialog. Closing keeps the unsent draft in memory for the current account and does not interrupt file uploads; draft is cleared on successful send or account change. No persistent draft after reload. Verify iOS/Android PWA, keyboard, long content, and desktop manually.

## Quick Drop v8 — Keep, thumbnails, icons and shared confirmation
- QD-20261209-01–04: Keep pins Files and Notes to the top; bypasses worker expiration and bulk clear; explicit single-item deletion remains available after confirmation. Unkeep restarts 30 days. Kept files still count toward 5 GB. R2 bucket lifecycle must be checked in the personal Cloudflare dashboard to ensure no independent deletion rule; do not use this as the sole copy of important files.
- Thumbnails: uploaded images generate up to 160px WebP, max 64 KiB, authenticated thumbnail route, counted against quota, deleted with source. Visible existing images up to 8 MB are gradually backfilled for writers; larger existing images up to 25 MB when previewed. Unsupported HEIC/browser decoding, thumbnail upload or quota failure falls back to file icon, never discards original.
- File actions: preview (when supported), download, trash; Keep separately near metadata, accessible labels and 44px targets. Confirmation uses vendored shared-engines components/dialog/confirm.v1.js (derived from Hymn System), nested modal cancellation and no native confirm. LF/DX continue to share authorization and data.
- Tests: services/quick-drop/auth.test.mjs and tests/assist/quick-drop.browser.cjs, registered in Testing Engine. Actual iOS/Android PWA and R2 lifecycle require human verification. Share Target (05A–C) deferred, unchanged.

## Quick Drop v10 — Files selection and thumbnail preview
- Click the image thumbnail (or its keyboard-accessible button) to preview; remove the separate eye action. Keep and download share a fixed-width, vertically centered action row.
- Files footer trash enters selection mode; check individual files or select all non-Keep files. Keep files may be explicitly checked; permanent deletion requires confirmation showing the number of selected Keep files. Cancel leaves data unchanged. Selected IDs use the existing authenticated single-delete route; failures are reported and retained for retry. Notes, storage, retention and permissions remain unchanged.
- Updated isolated browser regression for thumbnail preview, aligned actions, selection, Keep exclusion, cancellation and read-only mode. Live browser and deployment verification still required.


## Quick Drop v11 — fullscreen image preview and fixed mobile sheet (2026-12-17)
- Image preview opens as a true viewport-sized dark overlay on phone, tablet and desktop; image fits the screen and supports pinch-to-zoom / double-tap zoom.
- Tapping the empty preview area or the return control closes only the preview and restores the Quick Drop dialog; Escape remains available through native dialog behavior.
- Phone/tablet Quick Drop sheet uses a fixed Messenger-like viewport height with independent internal scrolling, so short content does not shrink the frame and long content scrolls inside it.
- LF loads canonical DX Pages asset with cache version v11. Automated isolated browser regression now checks full-screen dimensions and return-to-dialog behavior; real iOS/Android touch acceptance remains required.


## Quick Drop v12 — desktop lightbox and consistent Files / Notes frame (2026-12-17)
- Desktop image preview uses a dimmed lightbox overlay with a centered, aspect-ratio-preserving image; click outside or Escape returns to Quick Drop. Mouse wheel zoom, double-click zoom and drag-to-pan are supported.
- Mobile image preview remains full-screen with touch zoom.
- The Quick Drop dialog now has a fixed viewport-relative height on desktop, tablet and phone. Files and Notes share the same frame; long content scrolls inside each panel rather than resizing the dialog.
- LF cache version advances to v12. Isolated browser regression checks desktop/mobile preview dimensions, desktop lightbox styling, return behavior, and consistent dialog height between Files and Notes.


## Quick Drop v13 — File rename (2026-12-21)
- Files only: right-click or long-press (~550 ms) for 重新命名; desktop F2 also opens the focused file's inline editor. Enter/儲存 saves; Escape/取消 cancels. Ordinary clicks, preview, download, drag and selection retain their existing roles.
- Only the basename is editable. Existing extension is preserved, and the Worker rejects invalid names, viewer writes, expired/incomplete files and stale expected names. Keep and Recent use the same rule.
- The authenticated PUT /rename/:id updates the serialized metadata record only; file ID, original R2 bytes, thumbnail, size and expiry remain unchanged. Existing ticket downloads resolve the new name. LF and DX read the same list.
- Both site references use cache version v13; deploy the Worker and canonical asset before LF's cache update. Authorization/metadata regression and isolated desktop/long-press browser scenarios cover the new behavior.
