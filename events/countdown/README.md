# Countdown 2027 attendance
- Public no-login event UI. Owner confirmed anyone with the link may read and adjust this counter.
- Canonical API: https://clc-dx04.pages.dev/api/countdown-attendance/v1 ; production and countdown-public preview both use this same production endpoint.
- Storage: existing private DX R2 binding `DUMP_BUCKET`, isolated fixed object `events/countdown/2027/attendance-v1.json`. No Firebase rules change or console setup. No other bucket object is exposed.
- Conditional writes prevent lost simultaneous updates. Client sequence deduplicates retries; undo reverses the latest adjustment from that client only. Totals are constrained to 0–1,000,000.
- First shared count starts at zero; old device-local values are not merged automatically. Enter the correct initial count once if this is needed.
- Polling uses 2.2s in the visible counter and 4s in the visible roster/program. When disconnected, queued operations stay in sessionStorage and retry while the tab is available; do not close an unsynced tab before its status becomes 已同步.
- Test: `node --test tests/countdown/counter-api.test.mjs`. This verifies conditional-write conflict protection, replay, two simulated devices, undo, and error handling without browser.
- Counter page asks a 4-digit PIN (`lock.js`) on every entry to stop accidental taps. It is not access control: the API stays open and the PIN is visible in this public source.
