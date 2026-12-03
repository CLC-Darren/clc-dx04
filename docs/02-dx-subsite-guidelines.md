# DX 架構子站開發準則 — 給 AI 的提示詞

> 使用方式：App 要放進 **DX 的 Header 底下**（像 YA、SR）時，先貼《通用開發準則》，再貼這一份。
> 這一份只補充「DX 架構」特有的規則。**Header、後台、權限照 DX 統一；App 本身的顏色與內容版面由開發者自由決定。**
> LF 是主站：新的跨站共用程式（例如共用後台）放在 LF repo，網址 `https://clc-dx04.pages.dev/lf/shared/…`。

---

你要開發的是 DX（CLC DX04）底下的子站，跟 YA、SR 同一層。除了《通用開發準則》，再遵守以下規則；除非這次的指示另有說明。

## 1. 子站是什麼
- 有 **自己的 GitHub repo**（放在 `CLC-Darren` 帳號）、**自己的 Cloudflare Pages 專案**、**自己的 Firebase 專案**。
- 但使用者看到的網址是 **DX 底下的路徑**：`https://clc-dx04.pages.dev/<key>/`（例如 `/ya/`、`/sr/`），由 DX 的 `_worker.js` 轉送。這樣才不會出現瀏覽器那一列，登入也能共用。
- 子站自己的網域（例如 `clc-xx-portal.pages.dev`）也能直接開，右鍵「Copy link」複製的就是這個原本的網址。
- 開發時以 **YA 或 SR 為範本複製**，不要從零開始。

## 2. 新增一個子站要改的地方（`key` 例如 `xx`）
| 位置 | 要做什麼 |
|---|---|
| DX `_worker.js` → `SITES` | 加 `xx: 'https://clc-xx-portal.pages.dev'` |
| DX `clc-sso.js` → `PARENT` | 加 `xx: 'dx'`（登入從 DX、LF 往下帶） |
| DX、YA、SR 和新站的 `header.js` → `CLC_SITES` | **每一站都加同一筆**：`{ key: 'xx', label: 'CLC XX', url: 'https://clc-dx04.pages.dev/xx/' }` |
| 各站 `header.js` → Copy link 的 `ORIGINAL_HOSTS` | 加 `xx: 'https://clc-xx-portal.pages.dev'` |
| 新站根目錄 `clc-site.json` | `{ "name": "CLC XX", "firebase": { ...新站的 Firebase 設定... } }` |
| 新站 Firebase 主控台（Darren 設定） | ① Authentication → Settings → 已授權網域：加 `clc-dx04.pages.dev`<br>② Sign-in method → Google → Safelist client IDs：加 **LF 和 DX** 的 Web client ID |

- `clc-sso.js`（單一登入、左右滑切站）和 `lf-back.js`（回 LinFamily 🏠 鈕）由 **DX 的 Worker 自動插入** 子站每一頁，**子站不要自己引用，也不要複製這兩個檔**。

## 3. Header（照 DX，不可自行更改）
- 每一頁都放 `<header id="clc-header"></header>`，並在頁面最後引用 **本站的 `header.js`**（從 YA／SR 複製）。只改這三處：
  - `window.CLC_SITE_KEY = 'xx'`
  - `window.firebaseConfig`（本站 Firebase）
  - Logo 文字（例如 `CLC XX`）
- **外觀固定，與 DX、YA、SR 完全相同：**
  - 永遠是深色 Header：背景實心 `#090A0F`、底線 `rgba(255,255,255,.1)`，固定在畫面頂端（sticky）。
  - 高度：手機 46px、寬度 ≥ 640px 時 48px；左右內距 14px／20px。
  - 左邊 Logo 徽章：`#007E8A` 底、白字、Arial Bold、高 34／36px、圓角 9／10px；點了回本站首頁，旁邊可切換到其他子站。
  - 右邊：🔐 登入、管理選單（Superuser／Admin 才看得到）、安裝 App 鈕；按鈕 34／36px 正方、圓角 9／10px。
  - 下拉選單：淺色模式白底、深色模式 `#161924`。
- Header 上電腦右鍵、手機長按：「Copy link」「Open in new window」選單（已寫在 `header.js`）。
- 「以未登入身份檢視」、切站、登入提示等功能都在 `header.js` 裡，**不要改，也不要在頁面裡重做**。
- 若要改 Header，要 **DX、YA、SR 和所有子站一起改**，維持一致。

## 4. 共用的頁面設定
- 使用 Tailwind（CDN），設定與 DX 相同：`darkMode: 'class'`，字型 `"CLC Arial", Arial, "Microsoft JhengHei"`。
- DX 的品牌色（`brand.teal #007E8A`、`tealHover #006C77`、`surface #11131B`、`card #161924`、`muted #8A92A6`）用在 **Header 和後台頁**；App 內容要不要沿用，由開發者決定。
- PWA：`manifest.json`、`sw.js` 放根目錄。

### 4-1. 字級（起始規範與建議，不是寫死；2026-11-30 定，同通用準則 2-1）
- 參考 **Google Material 3** 與 **Apple HIG** 的字級表。新頁面、新 App **一開始生成時照這張表**；各站可依需求再調整，調整後寫在該站自己的準則。

| 用途 | 電腦 | 手機 | 字重 |
|---|---|---|---|
| 頁面大標（首頁、主標題） | 22px | 20px | 700 |
| 頁面標題 | 20px | 18px | 700 |
| 卡片／區塊標題 | 16px | 16px | 700 |
| 內文、按鈕、清單文字 | 14px | 15px | 400–600 |
| 說明、次要文字 | 13px | 13px | 400 |
| 最小：標籤、徽章、時間 | 12px | 12px | 600 |
| 輸入框 | 14px | **16px**（iPhone 才不會自動放大） | 400 |

- 行高：內文約 1.5、標題約 1.3。**不要用 9–11px**；舊頁的「全部至少 10pt」規則改到時換成這張表。
- 對照：Material 3 Title Large 22／Title Medium 16／Body Medium 14／Body Small 12／Label Large 14；Apple iOS Body 17／Subheadline 15／Footnote 13／Caption 12、macOS Body 13。
- 後台共用 `admin.v1.css`（lfa）已大致符合這張表。列印紙、投影片上的內容（用 pt）不在此限。

### 4-2. 頁面齒輪位置
- **頁面齒輪（⚙️）位置（2026-11-30 定）**：電腦版（左右排列）一律放在 **內容區最右上角**；手機（上下排列）放在 **第一張卡片（或標題列）右上角**。所有頁面一致。

### 4-3. 左右邊距（2026-11-30 定）
- 四站（DX、SR、YA、LF）共用同一組左右邊距 `--clc-pad`：**手機 16px，≥640px 起 24px，大螢幕不再加大**（參考 Material 3／Apple）。
- `--clc-pad` 由各站 `header.js` 定義；header 本身和頁面內容都用它，Logo 和皇冠才會和內容左右邊緣切齊。LF 首頁用 `--lf-pad`（同一組數字），後台共用 `admin.v1.css` 也同步。
- 新頁的 `<main>`（或全寬內容容器）寫 `px-4 sm:px-6 clc-pad`：Tailwind 先給對的數字，`clc-pad` 讓它跟著共用變數。不要另寫 `px-3`、`px-2` 或 ≥1440 加大的邊距。
- 置中窄版頁（`max-w-*` + `mx-auto`）照樣用 `clc-pad`，兩旁自然留白即可。
- 內容變窄會擠字時（例如手機表格），用負 margin 讓那一塊保留原本寬度，或縮小間距，**不要縮字**。

## 5. 權限（2026-11-29 定案）
基本概念：**各站、各 App 可以由不同人開發、管理，用最簡單的方式串接，不做跨站、跨 App 連動。** 上層只提供「你是誰、負責哪裡」，能做什麼由 App 自己決定。

### 5-1. 權限階梯
**訪客 < 會員 < 小組長 < 區長 < Admin < Superuser**
| 層級 | 說明 |
|---|---|
| Superuser | Darren 兩個帳號，寫死。四站最高，管全站設定（外觀、App 櫃、AI 金鑰、指派 Admin），不可刪、不可降權。 |
| Admin | **只管一站**（YA、SR 各自；DX 只有 Superuser）。可編輯該站全部、指派該站人員、審核加入；不能動全站設定和其他站。 |
| 區長／小組長 | 教會職分，YA、SR 各自存一份。資料是同一個 `role: 'leader'`＋範圍：有 `leadDistricts` 顯示「區長」，只有 `leadGroups` 顯示「小組長」；一人可兼。 |
| 會員 | **要核准才算**（LF 的 user 同義）。可看「需要登入」的前台內容。 |
| 訪客 | 沒登入，不用設定。 |
- 舊的「後台 Viewer」拿掉：舊資料 `viewer` 一律視同 `member`。需要唯讀的 App 自己加「檢視者」。
- 資料：`admin_users/{email}`：`role: admin | leader | member`、`active`、`leadDistricts[]`、`leadGroups[]`；姓名在 `admin_user_names/{email}`；強制登出 `forceLogoutAt`。

### 5-2. App 怎麼接權限（三步，越簡單越好）
1. **門檻**：每個 App 在 App 櫃設定 `minRole`：`public`（訪客）｜`member`｜`group`（小組長以上）｜`district`（區長以上）｜`admin`。共用程式擋在門口，App 不用寫登入、權限程式。
2. **預設**：沒特別設定的 App，Admin 以上能改，其他人只能看。大多數 App 做到這裡就完成。
3. **例外**：需要範圍（只看自己區／組）或特殊角色（例如跨區管理者＝牧師、區牧）的 App，自己存、自己做設定頁。
- App 只能「讀」三樣東西：登入者 email、站台角色、負責範圍。**不能改**站台的權限資料；站台也不管 App 內部。
- Superuser 和該站 Admin 在任何 App 都預設最高權限（避免把自己鎖在門外）。

### 5-3. 怎麼加入（會員）
1. **名單**：第一次由 Admin 在 `admin-users.html` 批次建好。
2. **邀請連結＋審核**：每個小組一條連結（`?join=<token>`，token 存在小組資料，Admin 可按「重設連結」讓舊的失效），小組長丟到 LINE 群組。
   - 新人點連結 → Google 登入 → 自動寫 `access_requests/{email}`（`district`、`group`、`name`、`createdAt`、`status: 'pending'`），不用填表，最多確認姓名。
   - 新人看到「審核中，請等候確認」。
   - 後台 `admin-users.html` 的「待審核」分類：✓ 成為該組會員（也可直接給角色）、✕ 拒絕。
3. 沒在名單、也沒用連結的人：顯示「請聯絡你的小組長」。
- **誰能審核**：目前只有 Admin（和 Superuser）。**保留通道**：程式一律用 `canApprove(user, request)` 判斷，以後可開給該組小組長、區長。
- **通知**：後台齒輪紅點數字＋Email（YA `notifyReview` 改成共用）。
- Firestore 規則：本人只能建立自己的 `access_requests`（`status` 只能是 `pending`），不能改 `admin_users`。
- 申請升級（例如會員→小組長）以後用同一套流程，先不做。

### 5-5. 登入入口、未開放 App（2026-11-30 定，2026-12-03 登入方式更新）
- **2026-12-03 平台登入決策（Henry 確認）**：LF、DX、YA、SR 及後續自家站台的 Google 互動式登入，統一使用 Firebase Authentication SDK 的 Google provider 與 `signInWithPopup`，不使用 Google One Tap／GIS 小卡／FedCM prompt 作為登入入口。OAuth 2.0、OIDC、Firebase Token、既有 OAuth Client ID 與 Console 設定仍保留；跨站憑證交換、`signInWithCredential` 靜默登入、入口保管箱及角色權限不變。理由：內部 Web Application Platform 重視登入穩定、低維護成本與跨站相容性，不需要為減少一次點擊而增加登入分支。遇到 `origin_mismatch` 或 `auth/unauthorized-domain` 時，先核對實際 origin、Google Cloud Authorized JavaScript origins／redirect URIs、Firebase Authorized domains；不放寬權限或改動登入保存架構。新增登入功能沿用此原則；重新導入 One Tap 必須另經確認。
- **登入入口**（2026-12-01 改）：按鈕寫「動作」，不寫「登入」。App 頁右上角（Admin、Superuser 看到齒輪的位置）沒在編輯的人顯示「編輯 ✏️」（字在前、筆在後，不用鎖頭）。按下時，沒登入才跳登入（統一使用 Firebase 原生 Google popup，不使用 One Tap 小卡）；已登入就直接進編輯。編輯中按鈕變「完成 ✓」，Admin 的「完成編輯」在齒輪選單。App 裡不放「登入」「登出」字樣，登出只在站台大選單。
- **登入後**：手機版自動切到可以編輯的畫面（例如 Serve：卡片 → 表格）。
- **未開放 App**：首頁 App 格子裡，訪客還不能用的 App（例如通訊錄、牧區小組）照樣顯示但變灰；點了不打開，跳網站風格的提示「尚未開放，登入會員後才能使用」。
- **權限跟著入口走**：單獨給出去的 App 連結，照它自己的「誰看得到」（例如 Serve 可以給所有訪客看）；放在站台框架裡，就照框架的權限。

### 5-6. 站內一次登入、登入往上帶、登出往下帶（2026-12-01 定，YA、SR 及以後所有站都照這樣）
- **跨站＝入口沙盒（2026-12-02 改）**：每個入口像一個 App。LF、DX 是 App 型（要登入才能用）；YA、SR 和以後的分站是網頁型（訪客可看，用到才登入）。從哪個入口登入，這個入口底下全部登入（LF → DX、YA、SR；DX → YA、SR；YA、SR 只有自己）；在入口裡任何地方登出＝這個入口全部登出；不同入口互不影響（從 LF 進來後另開一個 SR 分頁，是另一個 App）。登入資料按入口放保管箱（`shared/auth/vault.v1.js`，Worker 插在每頁最前面）：同入口的所有分頁、安裝的 App 共用，不分分頁。只認真的登出（按登出、閒置登出、強制登出），不靠「登入資料不見」猜。理由：模組化，各自管理又能彼此連結。
- **站內**：同一站的所有 App（外站掛進來的除外）共用該站的登入。用到才登入：首頁不要求登入，用到需要身份的 App 才跳。在任何一個 App 登入＝整站登入，進其他 App 不用再登入，連一鍵登入都不用按。
- **登入的是「人」，能做什麼看「權限」**：登入只證明你是誰；每個 App 照自己的角色／負責人設定決定你能看、能改什麼。所以從 App 登入帶到全站，不會多給任何權限。
- **編輯是另一道鎖**（像 GitHub、Google 改重要設定前再確認一次）：App 的「編輯 → 完成」只開、關這個 App 的編輯權；30 分鐘沒動作、關分頁就自動結束編輯。Superuser 不受自動結束限制。
- **站台和 App 分開看（2026-12-02 Henry）**：站台（LF、DX、YA、SR）照入口沙盒，同一入口裡任何一站登出＝整個入口登出（不可能從下級站登入卻算上級的入口）。App 是獨立的（會換、會從外部加入、可能在好幾站重複），只吃上面帶下來的登入登出：站台登入／登出會帶到 App，App 自己登出不會往上影響站台。站台登出時同網域所有 App 的登入一起清掉；App 打開時沒登入、所在站台有登入就自動取回（`shared/auth/app-auth.v1.js`，自家 App 加一行；外部 App 串接見 `docs/login-architecture.md`）。全文與架構圖：`docs/login-architecture.md`。
- **方向**：登入可以往上帶（App → 站台）；登出只能往下帶（站台登出 → 所有 App 跟著結束）。App 的完成、閒置、關分頁絕不登出站台、也不碰其他站，不能呼叫 `auth.signOut`、不能改登入保存方式。
- 實作範例：SR Serve（`sr-serve/serve-store.js` 編輯通行證、`serve-main.js` 的 `serveLoginEdit`）。

### 5-4. 共用模組
- `clc-dx04/shared/auth/roles.v1.js`：權限階梯、`can(人, 動作, 對象)`、`computeScope`（從 SR 搬來）、`canApprove`、App 門檻檢查。
- 各站只寫一份小設定檔（現在的 `admin-users.js`）：要開哪些層級、範圍欄位。
- 權限管理、待審核、邀請連結畫面用共用後台（`admin.v1.js`）。

## 6. 後台
- 後台頁一律 `admin-xxx.html`，從 Header 的管理選單進入。
- **後台一律用共用後台程式**：引用 `https://clc-dx04.pages.dev/lf/shared/admin/admin.v1.js`＋`admin.v1.css`，不要自己刻版面。
  - 共用程式只管畫面（左側分類＋右邊分段設定、手機 iPhone 設定式清單、滑出編輯面板、自動存與「已儲存」提示、確認視窗）。
  - 各站 `admin-xxx.html` 只寫**分類／欄位設定**和讀寫資料的函式，資料仍接本站自己的 Firebase。
- 後台頁只有有權限的人看得到內容；沒權限時顯示提示，不要只把按鈕藏起來。

### 6-1. App 設定（齒輪）＝全螢幕設定頁（2026-11-30 定）
- 所有站、所有 App 的齒輪都一樣：打開**全螢幕設定頁**，外觀跟共用後台同一套（電腦左側分類＋右邊分段設定；手機 iPhone 設定式清單，點 › 進下一層、「‹ 返回」）。
- **滑出面板只用在「編輯一筆」**（例如點某位負責人）：電腦右側滑出、手機全螢幕。
- 用共用元件，不要另寫：`https://clc-dx04.pages.dev/lf/shared/admin/app-settings.v1.js`（`CLCSettings.open({ title, categories })`，自動載入 `admin.v1.js`／`admin.v1.css`）。各 App 只交代分類內容：
  - 權限分類：`CLCAssign.category({ items, load, onSave })`（`clc-dx04/shared/auth/assign-editors.v1.js`）。
  - 自訂分類：`{ id, icon, title, desc, type: 'custom', render(el, ui) }`；`ui.openDrawer / closeDrawer / confirm / toast`。
  - 也可以直接用 `users`／`form`／`list` 類型。
- Esc：關確認窗 → 關編輯面板 → 手機回清單 → 關閉設定頁。開關自動存；文字欄位按「儲存」（Enter 也可，選字中不觸發）。

### 6-2. 拆檔準則（2026-11-30 定）
- `index.html` 只留骨架：`<head>`、HTML 結構、`<script src>` 清單。CSS 放 `xxx.css`，程式依功能拆成 `xxx-功能.js`，放在該 App 資料夾（例：`sr-serve/serve-store.js`）。
- 用一般 `<script src>`（不要改成 module）：頂層 `const/let/function` 仍是全域，HTML 裡的 `onclick="..."`、別的檔（例：`serve-import.js`）照樣用得到。**載入順序＝原本程式的順序，不能換**；每個檔頭寫一行用途＋「載入順序不能換」。
- 只搬不改：拆檔那次不順手改程式。拆完要能證明逐字相同（把各檔接起來 diff 原本那段）。權限與存檔的關鍵函式（例：`canEditCol／leaderCols／splitParts／mergeParts／rosterStore`）尤其只搬不改。
- `shared/*`（共用元件）不動；別的檔用到的全域要保留成全域。
- 版本：每個拆出來的檔 `?v=1` 起；之後改哪個檔，只升那個檔在 `index.html` 的 `?v=`。共用元件改了，引用它的站一起升。
- 一個檔盡量 < 900 行；資料（預設表、種子資料）自己一個檔。
- 拆完要測：①電腦、手機開頁面無錯誤（Console）；②畫面跟拆前一樣（截圖比對）；③切季、搜尋、編輯一格、複製貼上、存檔重新整理還在；④齒輪設定頁各分類；⑤負責人帳號權限。

## 7. 主畫面 App 格子
- 照 YA／SR：`js/home-apps.js`＋`js/clc-slot-grid.js`，行為依《通用開發準則》第 6 節。
- 只有 Superuser 能新增、修改、排序 App；App 的 `minRole` 也在這裡設定。

## 8. 開發者可以自由決定的部分
- Header 以下的 **App 內容顏色、版面、圖片、功能**，以及 App 內部的權限（5-2 第 3 步）。
- 主畫面 App 格子的底色、圖示大小（行為要一致，外觀可調）。
- 不可以改的：Header、登入與切站、站台權限階梯與資料格式、後台檔名與共用後台程式、回首頁鈕、右鍵選單。

## 9. 交付前自我檢查（補充）
- [ ] 從 `clc-dx04.pages.dev/<key>/` 開，Header 與 DX 一模一樣；左右滑或 Logo 選單能切到其他子站。
- [ ] 從 DX 進來登入後，進子站會自動登入；在子站登出，DX 也登出；直接開子站的分頁不受影響。
- [ ] 從 LinFamily 進入時，左下角有淡淡的 🏠 鈕。
- [ ] 右鍵 Copy link 複製的是子站原本的網域。
- [ ] 後台頁檔名是 `admin-xxx.html`，用的是共用後台程式，權限不足時看不到內容。
- [ ] App 的齒輪是全螢幕設定頁（`app-settings.v1.js`），滑出面板只用在編輯一筆。
- [ ] 大檔照 6-2 拆檔：index.html 只留骨架，載入順序不變，內容只搬不改。
- [ ] App 有設 `minRole`；App 只讀站台權限、不寫入；Superuser、Admin 進得去所有 App。
