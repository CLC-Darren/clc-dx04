# events/：固定活動小專案

資料量很小的活動網站放在這裡，掛在 DX04 網域底下（`https://clc-dx04.pages.dev/events/<名稱>/`），
**共用 DX04 的 Firebase 專案 `clc-dx04`**，不再各自開 Firebase 專案。

規則：
- 每個活動一個資料夾，例如 `events/christmas-2026/`。頁面內一律用相對路徑（不要寫 `/assets/...`）。
- Firestore 資料放在自己的命名空間（例如 `christmas2026/main/...`），規則寫在根目錄 `firestore.rules` 的「Events」段落，改完要到 Firebase Console 貼上並發布。
- 前端用自己的 Firebase App 名稱（`initializeApp(config, '<名稱>')`），活動頁的登入／登出不會影響 DX04 本身的登入。
- 需要後端（寄信等）時，在 `_worker.js` 加 `/events/<名稱>/api/...` 路由；DX04 用 Advanced mode，`functions/` 資料夾不會執行。

| 活動 | 網址 | Firestore | 備註 |
|---|---|---|---|
| 2026 CLC 特別聖誕季 | `/events/christmas-2026/` | `christmas2026/main/...` | 2026/11/30 從舊專案 `clc-christmas` 搬入；寄信要在 DX04 Pages 設 `RESEND_API_KEY`、`RESEND_FROM`。`gas/reminders.gs` 是 Apps Script 提醒信備份。`migrate.html` 是一次性搬資料工具，搬完可刪。 |
