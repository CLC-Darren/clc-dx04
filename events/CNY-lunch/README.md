# 2027 除夕圍爐慶團圓

工作站沿用 DX Firebase 設定與共用登入引擎（Vault + app-auth.v1.js）；使用具名 Firebase App 且優先承接 DX 入口的同專案登入，避免開啟時重複 Google 登入。Identity Engine 三個 Superuser 帳號均可使用；App 若已登入不同 UID，先登出舊 App 身分再承接 DX 身分。直接開啟且沒有 DX 登入時仍可單獨使用 Google 登入。資料正本位於 `users/{uid}/cnyLunch/2027`；既有 `users/{uid}/{document=**}` Firestore rule 將資料限制在登入 UID，無需新增或發布規則。三個 Google 帳號為不同 UID，請固定使用同一帳號。公開 GitHub 不包含私人名單、電話、歷史內部資料；登入後匯入私下提供的 JSON 一次並儲存。資料同步採交易 revision 防止其他視窗覆寫；備份可匯出 JSON。

2027 除夕 2/5（五），農曆初一 2/6（行政院人事行政總處 116 年政府行政機關連續假期表）。EDM 截止日暫取 1/15（五）以保留週五截止的規劃，尚待確認；餐費、桌數、紅包數量也可改。菜單照片標示晚宴，不視為已確認的午宴菜單。所有資訊在工作頁直接修改；文案有重建按鈕。EDM 以 Canvas PNG 1920×1080 產生，使用新生成主視覺，活動資訊更新時重畫。