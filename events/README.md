# events/：固定活動小專案

資料量很小的活動網站放在這裡，掛在 DX04 網域底下（`https://clc-dx04.pages.dev/events/<名稱>/`），
**共用 DX04 的 Firebase 專案 `clc-dx04`**，不再各自開 Firebase 專案。

規則：
- 每個活動一個資料夾，例如 `events/christmas-2026/`。頁面內一律用相對路徑（不要寫 `/assets/...`）。
- Firestore 資料放在自己的命名空間（例如 `christmas2026/main/...`），規則寫在根目錄 `firestore.rules` 的「Events」段落，改完要到 Firebase Console 貼上並發布。
- 前端用自己的 Firebase App 名稱（`initializeApp(config, '<名稱>')`），活動頁的登入／登出不會影響 DX04 本身的登入。
- 需要後端時，在 `_worker.js` 加 `/events/<名稱>/api/...` 路由；DX04 用 Advanced mode，`functions/` 資料夾不會執行。

| 活動 | 網址 | Firestore | 備註 |
|---|---|---|---|
| 2026 CLC 特別聖誕季 | `/events/christmas-2026/` | `christmas2026/main/...` | 2026/11/30 從舊專案 `clc-christmas` 搬入；網站本身不寄信；`gas/reminders.gs` 是 Apps Script 提醒信備份。（`firestore.rules` 裡的暫時搬資料規則 2026/12/04 自動失效，下次改規則時順手刪掉。） |

| 2027 除夕圍爐慶團圓 | `/events/CNY-lunch/` | `users/{uid}/cnyLunch/2027` | 私人活動工作站；僅 Identity Engine Superuser 可進入，使用既有使用者 UID 私人規則；各 Google UID 各自保存，不公開名單。 |
