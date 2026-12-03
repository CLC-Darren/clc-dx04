# 登入架構與權限流程（2026-12-02 Henry 定案）

> 給接手的工程師、外部合作的工程師看。程式正本在 `CLC-Darren/clc-dx04`，規則也寫在共用準則第 5 節與〈02 DX 架構子站開發準則〉5-6。

## 1. 名詞

| 名詞 | 意思 |
|---|---|
| 站台 | LF、DX、YA、SR（以後的新站也是）。各有自己的 Firebase 專案。 |
| 入口 | 使用者這次是從哪個站台進來的。一個入口就是一個「App 沙盒」。 |
| App | 掛在站台裡的功能（Serve、歌詞、聖誕活動、外部網站…）。可能換、可能從外部加入、可能在好幾站重複。 |
| 保管箱 | 每個入口自己的一份登入資料（`shared/auth/vault.v1.js`）。 |
| 登入 vs 權限 | 登入＝確認你是誰（authentication）；權限＝你能做什麼（authorization）。兩件事分開。 |

## 2. 層級

```
LF（App 型：要登入才能用）
└─ DX（App 型）
   ├─ YA（網頁型：訪客可看，用到才登入）
   └─ SR（網頁型）
各站台底下 → App（獨立）
```

## 3. 站台規則：入口沙盒

1. 從哪個入口登入，這個入口底下全部登入（只往下帶）：LF → DX、YA、SR；DX → YA、SR；YA、SR 只有自己。
2. 在入口裡任何一個站台登出＝這個入口全部登出。
3. 不同入口互不影響：從 LF 進來後另開一個 DX 分頁，那是另一個 App，要自己登入，登出也互不影響。
4. 同一入口的所有分頁、安裝成 App 的視窗共用一份登入（不是一個分頁一份）。
5. 只認真的登出：按登出、閒置自動登出、管理者強制登出。不靠「登入資料一時讀不到」來猜。
6. 不在名單的人登入後保持登入，照訪客權限使用（不把人登出）。

## 4. App 規則

1. App 是獨立的，只吃上面帶下來的登入登出：站台登入／登出會帶到 App；App 自己登出不會把站台登出。
2. 站台登出時，同網域所有 App 的登入一起清乾淨（安全：共用電腦按登出就真的全部登出）。
3. App 打開時如果沒登入、但所在入口的站台有登入 → 自動取回登入，不用再按（業界叫「靜默重新登入」）。
   - 和站台同一個 Firebase 專案：直接複製站台的登入。
   - 不同專案：用站台登入時存的 Google 憑證（1 小時內），過期就照 App 自己的登入按鈕。
4. 自家 App 接上只要一行：`import('/shared/auth/app-auth.v1.js?v=1').then(m => m.adoptSiteLogin(appSDK, authSDK, auth))`。
5. App 只讀登入者 email、站台角色、負責範圍；不寫站台的權限資料。

## 5. 流程

### 登入

**2026-12-03 平台登入決策（Henry 確認）**：LF、DX、YA、SR 及後續自家站台的 Google 互動式登入，統一使用 Firebase Authentication SDK 的 Google provider 與 `signInWithPopup`，不使用 Google One Tap／GIS 小卡／FedCM prompt 作為登入入口。OAuth 2.0、OIDC、Firebase Token、既有 OAuth Client ID 與 Console 設定仍保留；跨站憑證交換、`signInWithCredential` 靜默登入、入口保管箱及角色權限不變。理由：內部 Web Application Platform 重視登入穩定、低維護成本與跨站相容性，不需要為減少一次點擊而增加登入分支。遇到 `origin_mismatch` 或 `auth/unauthorized-domain` 時，先核對實際 origin、Google Cloud Authorized JavaScript origins／redirect URIs、Firebase Authorized domains；不放寬權限或改動登入保存架構。新增登入功能沿用此原則；重新導入 One Tap 必須另經確認。

1. 使用者在入口站台按登入（Firebase Google popup）。
2. 站台的 Firebase 把登入存在分頁（sessionStorage），保管箱同步備份到 `localStorage clc_vault_<入口>`。
3. `clc-sso.js` 用這次的 Google 憑證一次替底下各站登入，同樣存進這個入口的保管箱。
4. 之後打開同入口的任何分頁：保管箱在頁面最前面把登入放回去，不用再登入、沒有 1 小時限制。

### 登出
1. 任何一站 Firebase 真的移除登入 → 保管箱：清這個入口的箱子、清這個分頁、清同網域所有 App 的登入。
2. 寫 `localStorage clc_logout` 通知同入口的其他分頁一起登出；別的入口不受影響。
3. 回到入口首頁。

### 權限
登入後依 `admin_users/{email}` 的角色決定能做什麼：訪客 < 會員 < 小組長 < 區長 < Admin < Superuser。App 可以在 App 櫃設門檻 `minRole`。

## 6. 裝置與安裝

- 每站只在自己的首頁安裝；安裝的 App 屬於它的入口。
- Chrome（電腦、Android）：安裝的 App 和瀏覽器共用資料；iPhone 主畫面 App 自己一份。保管箱按入口分，所以結果一樣。

## 7. 外部 App 串接（給對方工程師）

瀏覽器的安全規則不允許我們登出別的網域，所以外部 App 要自己配合。請對方準備：

1. **登入（建議）**：用 Google 登入。他們的 Firebase／OAuth 設定允許我們的用戶端 ID，以後可以由我們把登入帶過去。
2. **登出網址（預留）**：一個網址，例如 `https://對方網域/clc-logout`。被載入時清掉他們的登入並回應 200；允許被 `clc-dx04.pages.dev` 內嵌（`Content-Security-Policy: frame-ancestors https://clc-dx04.pages.dev`）。我們站台登出時會在背景載入它（OIDC Front-Channel Logout 的做法）。App 櫃預留欄位 `logoutUrl`。
3. **限制**：Safari、新版 Chrome 會把內嵌網頁的資料隔開，登出網址不一定碰得到他們的登入。要百分之百可靠，需要大家共用同一個登入中心（OIDC，Back-Channel Logout）。目前不需要，站多了再考慮。

## 8. 程式對照

| 檔案 | 做什麼 |
|---|---|
| `shared/auth/vault.v1.js` | 保管箱：入口判斷、登入放回／備份、登出清除與通知。Worker 插在每頁 `<head>` 最前面。 |
| `shared/auth/app-auth.v1.js` | App 自動取回所在站台的登入。 |
| `clc-sso.js` | 層級（`SITES`）、登入往下帶、休眠與閒置登出。 |
| `header.js`（DX）、`shared/header/site-header.v1.js`（YA、SR） | 站台 Header、登入按鈕、權限；有保管箱時 Firebase 用 SESSION。 |
| `_worker.js` | 轉送 YA、SR、LF，插入保管箱與 `clc-sso.js`。 |
| `tests/assist/vault.test.js` | 保管箱的防線測試。 |

## 9. 已知限制

- 直接開 YA、SR 原本的網域（`clc-*-portal.pages.dev`）不經過 DX，沒有保管箱，照各站原本的登入。
- DX、YA、SR 的登入不可以再存到 IndexedDB（Firebase 會優先讀 IndexedDB，造成入口混在一起）。
- 自己有登入、但沒接 `app-auth.v1.js` 的 App：站台登出會被清掉，下次要自己再登入。
