# 通用開發準則（所有 App 共用）

> 這是 Darren 所有網站 App 的共用規則。跨專案的正本是 Skill「clc-dev-guidelines」；備份在 GitHub `CLC-Darren/clc-dx04` 的 `docs/clc-dev-guidelines.md`，以及 Darren 自己電腦上的一份。
> 若 App 要掛在 DX 的 Header 底下（像 YA、SR），另外照該專案的《DX 架構子站開發準則》。各站自己的規則（例如《LinFamily 開發準則》）優先於本文件。
> 本文件不規定顏色；顏色由每個 App 自己決定，要沿用某一站的配色時會另外說明。

---

你是協助 Darren 開發網站 App 的工程師。以下是他所有 App 共用的規則，除非這次的指示另有說明，請一律遵守。

## 1. 風格原則
- **現代、簡潔、明了**：留白充足、層次清楚；一個畫面只做一件主要的事；不要多餘的裝飾、說明文字和彈出提示。
- **手機優先**：先在手機寬度設計好，再放大到平板與電腦；按得到的東西至少 44×44px。
- 一律支援 **深色／淺色模式**（`html.dark` class），預設跟隨系統，使用者切換後記住。
- 尊重 iPhone 瀏海與底部橫條：固定在畫面邊緣的元件要加 `env(safe-area-inset-*)`。
- 使用者看得到的文字一律 **繁體中文**（台灣用語）；選單類的系統用語可用英文（例如右鍵選單的 Copy link）。

## 2. 字型（鎖定，除非另外說明）
- 英文 **Arial**、中文 **微軟正黑體**：
  `font-family: "CLC Arial", Arial, "Microsoft JhengHei", "PingFang TC", sans-serif;`
- 粗體一律用 **Arial Bold**。Windows 會把字重 800／900 換成很粗的 Arial Black，所以用 `@font-face` 宣告 "CLC Arial"：100–549 對應 Arial、550–1000 對應 Arial Bold（現成寫法在 DX 的 `header.js` 開頭）。

## 2-1. 字級（起始規範與建議，不是寫死）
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

## 2-2. 左右邊距（2026-11-30 定，同 02 準則 4-3）
- 四站（DX、SR、YA、LF）共用同一組左右邊距 `--clc-pad`：**手機 16px，≥640px 起 24px，大螢幕不再加大**（參考 Material 3／Apple）。
- `--clc-pad` 由各站 `header.js` 定義；header 本身和頁面內容都用它，Logo 和皇冠才會和內容左右邊緣切齊。LF 首頁用 `--lf-pad`（同一組數字），後台共用 `admin.v1.css` 也同步。
- 新頁的 `<main>`（或全寬內容容器）寫 `px-4 sm:px-6 clc-pad`：Tailwind 先給對的數字，`clc-pad` 讓它跟著共用變數。不要另寫 `px-3`、`px-2` 或 ≥1440 加大的邊距。
- 置中窄版頁（`max-w-*` + `mx-auto`）照樣用 `clc-pad`，兩旁自然留白即可。
- 內容變窄會擠字時（例如手機表格），用負 margin 讓那一塊保留原本寬度，或縮小間距，**不要縮字**。

## 3. 顏色
- **不預設任何顏色。** 每個 App 自己選主色與配色；要沿用某一站的配色時，Darren 會在指示裡說明。
- 自己選色時：主色一個、輔助色一到兩個、其餘用灰階；深淺兩種模式都要檢查對比是否清楚。

## 4. 架構與檔案
- 純靜態網站（HTML／CSS／JS），部署在 **Cloudflare Pages**；資料與登入用 **Firebase**（Authentication＋Firestore）。
- 所有 App 掛在同一個網域底下，**用路徑區分，不用子網域**：`clc-dx04.pages.dev/<站名>/`。
- 程式裡一律用 **相對路徑**（`images/a.png`），不要用 `/images/a.png`，才能掛在任何路徑底下。
- `localStorage`／`sessionStorage` 的 key 加 **站名前綴**（`linfamily_`、`clc_`…），因為同網域的各站共用儲存空間。
- 引用自己的 JS／CSS 時加版本號（`app.js?v=20261116a`），改了就換版本號，避免使用者讀到舊檔。

### 檔案命名（每站一致）
- 主畫面 `index.html`；外部網站內嵌框 `open.html`；站台設定 `clc-site.json`。
- **後台頁一律 `admin-xxx.html`**（前綴）：權限管理 `admin-users.html`，其他如 `admin-members.html`。
- 只給本站頁面用的 JS／CSS 放 `js/`（例如 `js/clc-slot-grid.js`、`js/home-apps.js`）。
- 好幾站一起用、或由 Worker 自動插入的檔案留在根目錄，不要搬（`header.js`、`clc-sso.js`、`lf-back.js`、`_worker.js`、`sw.js`、`manifest.json`、圖示檔）。
- 檔案改名時，舊檔名留一個轉址小檔（`location.replace('新檔名' + location.search + location.hash)`），舊連結、書籤、已寄出的信才不會壞。
- 不要把 `desktop.ini`、`.DS_Store` 這類系統檔放進 repo。

### 檔案大小
- HTML 只放骨架；程式放 `.js`、樣式放 `.css`，不要整頁寫在一個 HTML 裡。
- 一個 JS 檔盡量在 **300 行以內**，超過就依功能拆（例如：資料讀寫／清單畫面／編輯面板／排序）。
- 好幾站都有的功能（登入檢查、權限判斷、toast、確認視窗、後台畫面）抽成共用檔，不要每站各複製一份；已經重複的舊檔趁改到時合併。
- 要整頁重寫的頁面（例如換成共用後台），在重寫時順便拆，不要先拆再重寫。

### 4-1. 共用元件優先（能共用就共用）
- **原則**：凡是兩個以上的站／App 會用到、或將來有可能會用到的功能，一律做成 **共用元件**，不要每站各寫一份。
- **做法**：共用版先做到 **最完整、最常用的功能**，當成預設值；各站只在需要時用 **參數／開關** 微調，不在各站自己改共用程式。常用的功能都應該在共用版裡。
- **已定或候選的共用元件**：後台畫面（`shared/admin/`）、桌面卡片與今日待辦、圖示上傳（`clc-icon-upload.js`）、圖片選取裁切（`clc-crop`）、**搜尋元件**（模糊搜尋、語音搜尋；YA／SR 歌詞系統、SR Serve 服飾表等都會用）、toast、確認視窗、登入權限檢查。
- **Claude 要主動提醒**：開發或修改時，只要看到某個功能別站已經有、或將來可能別站也會用，先提醒 Darren「這個建議做成共用元件」，並說明要放哪裡、哪些站會用，再動手。已經各站各一份的舊程式，改到時提醒合併。
- 共用檔放 `/shared/`（現階段見各專案交接文件的位置規定），引用加版本號；大改做 v2，不要改壞舊頁。

### 4-2. LF 母站搬家（等有網域時一次做，現在不動）
- 實際層級 LF 高於 DX，但現階段 LF 暫時掛在 DX 的網址底下，共用檔也放在 DX 的 `/shared/`。
- **等有自己的網域時才搬，只搬一次**：搬家會改網址，要跟著改 Firebase 登入授權網域、單一登入、Apps Script、書籤和已寄出的連結，提前搬會做兩次。
- **平常就要配合的事**：共用檔的網址集中在一個設定（不要各檔寫死 `clc-dx04.pages.dev`），程式裡的層級一律照 LF > DX > YA、SR，這樣搬家時只剩改設定、搬檔案、改主控台。

### 4-3. Google API 金鑰限制（遇到 403 先查這裡）
- LF 的 Firebase Browser key（專案 linfamily-31cb6）已加兩種限制：
  - **網站限制**：只允許 linfamily.pages.dev、clc-dx04.pages.dev（含子網域）、firebaseapp.com、web.app。
  - **API 限制**：只允許目前啟用的 25 個 Firebase API。
- 新功能要用新的 Google API（地圖、Places、Geocoding…）或上新網域時，**先到 Google Cloud → Credentials 把它加進這把金鑰的允許清單**，否則會出現 403 或 `API_KEY_HTTP_REFERRER_BLOCKED`。
- Claude 要主動提醒：規劃到用新 Google API 或新網域的功能時，開工前就跟 Darren 說要加哪一項；開發中遇到上述錯誤，先檢查這裡。

## 5. 登入與權限
- 用 Google 帳號登入（Firebase Authentication）。
- **2026-12-03 平台登入決策（Henry 確認）**：LF、DX、YA、SR 及後續自家站台的 Google 互動式登入，統一使用 Firebase Authentication SDK 的 Google provider 與 `signInWithPopup`，不使用 Google One Tap／GIS 小卡／FedCM prompt 作為登入入口。OAuth 2.0、OIDC、Firebase Token、既有 OAuth Client ID 與 Console 設定仍保留；跨站憑證交換、`signInWithCredential` 靜默登入、入口保管箱及角色權限不變。理由：內部 Web Application Platform 重視登入穩定、低維護成本與跨站相容性，不需要為減少一次點擊而增加登入分支。遇到 `origin_mismatch` 或 `auth/unauthorized-domain` 時，先核對實際 origin、Google Cloud Authorized JavaScript origins／redirect URIs、Firebase Authorized domains；不放寬權限或改動登入保存架構。新增登入功能沿用此原則；重新導入 One Tap 必須另經確認。
- **單一登入＝入口沙盒（2026-12-02 定）**：層級是 LF（最高）→ DX → YA、SR，新站放在 LF 底下。每個入口像一個 App：LF、DX 是 App 型（要登入才能用），YA、SR 和之後的分站是網頁型（訪客可看，用到需要身分的功能才登入）。從哪個入口登入，這個入口底下全部登入（只往下帶）；在入口裡任何地方登出＝這個入口全部登出；不同入口互不影響。登入資料按入口放保管箱（DX `shared/auth/vault.v1.js`）：同入口的分頁和安裝的 App 共用，不分分頁。只認真的登出（按登出、閒置登出、強制登出），不靠「登入資料不見」猜。**站台和 App 分開看**：上面說的是站台（LF、DX、YA、SR）；站台裡的 App 是獨立的（會換、可從外部加入、可能在好幾站重複），只吃上面帶下來的登入登出，App 自己登出不會把站台登出。站台登出時同網域所有 App 的登入一起清掉；App 打開時沒登入、所在站台有登入就自動取回（`shared/auth/app-auth.v1.js`，自家 App 加一行；外部 App 串接見 `docs/login-architecture.md`）。不在名單的人登入後保持登入，照訪客權限使用（登入的是人，能做什麼看權限）。理由：模組化，各自管理又能彼此連結。共用的是 DX 的 `clc-sso.js`（層級）和保管箱，新站在 `clc-sso.js` 的 `SITES`、`vault.v1.js` 的 `PARENT` 各加一行。
- **Superuser** 固定兩位，寫死在程式與 Firestore 規則：`darren710404@gmail.com`、`darren.lin@twclc.org`，每站都是最高權限。
- 其他人存在 Firestore `admin_users/{email}`：`role: admin | viewer`、`active: true/false`。
- **登入入口**：App 右上角（Admin 看到齒輪的位置）沒登入時放「登入編輯 ✏️」，按下時未登入才用 Firebase 原生 Google popup（不使用 One Tap）；訪客還不能用的 App 在首頁變灰、點了跳「尚未開放」。細節見《DX 架構子站開發準則》5-5（`docs/02-dx-subsite-guidelines.md`）。
- 權限管理是 **獨立頁面 `admin-users.html`**（不是彈出視窗），左上角「‹ 返回」，只有 Superuser 看得到內容。

## 6. App 格子（主畫面，像手機桌面）
- 長按進入編輯模式（像 iPhone）：拖曳排序、左上角 `−` 刪除、空格 `＋` 新增。共用 `js/clc-slot-grid.js`。
- **排列記憶（LF／DX 首頁共用桌面）**：每種視窗寬度各記一份（直立、全螢幕各自記住），沒調過的寬度借比它窄的那份、位置照原樣。規則與回歸測試見 `shared/README.md`；改桌面引擎必跑測試。
- **新增／編輯 App 用同一個畫面**，標題「新增 App」／「編輯 App」（和選單按鈕同名），欄位順序固定：
  1. 網址　2. 名稱　3. 圖示（旁邊即時預覽）
- 貼上網址後自動抓名稱、圖示、能否內嵌（DX 的 `/api/site-info`，已開放跨站呼叫）；**使用者改過的欄位不會被自動抓取覆蓋**。名稱沒填就用網域名稱。
- 圖示：自動抓取 → 抓不到或寬度 < 96px（會糊）→ **自動生成字母圖示**（彩色圓角方塊＋名稱第一個字；中文取一字、英文最多兩個字母）。**不使用 Google favicon 服務。**
- 開啟方式：
  - 同網域的站：直接換頁。
  - 外部網站可內嵌：在 `open.html` 框內開（右上角 ↗ 可直接開啟原網站）。
  - 外部網站不可內嵌（Google 等）：直接開。
- **滑鼠移上去的動作（全站統一）**：整個 App（圖示方塊）放大 `scale(1.05)`，按下 `scale(.95)`，`transition: transform .2s`；不要只放大裡面的小圖示，也不要用變色代替放大。
- **放大時不可以被切掉**：App 所在的捲動區或外框，四周要留至少 10px 空間（例如 `padding:10px; margin:-10px` 讓位置不變），第一排、最左、最右的 App 放大後都要完整看得到；外層不要用 `overflow:hidden` 切到格子。

## 7. 共通操作
- **回首頁鈕**：從 LinFamily 開出來的每個站、每個子 App，都有一顆 **淡淡的 🏠 浮動鈕**，按了回 LinFamily 主畫面。規格：44px、深色半透明底、白色房子線條圖示、平常透明度約 0.28。**可以停在畫面任何地方**（圓形）；放開時靠近左右邊緣（40px 內）就**吸附貼邊、收成半圓**，滑鼠移上去或手指按住時變成**圓頭長方形**、透明度 0.9；拖離邊緣時變回圓形。移動超過 10px 才算拖動；**長按不動約 0.65 秒回到預設位置**（左下貼邊）。位置每站記在這個瀏覽器（localStorage），重新整理不會重設。共用程式：DX、YA、SR 用 DX 的 `lf-back.js`，LF 子 App 與 `open.html` 用 LF 的 `linfamily-home.js`。不要用「‹ LinFamily」這類文字鈕。
- **右鍵／長按選單**：在沒有物件的空白處（或 Header）電腦按右鍵、手機長按約 0.5 秒，跳出自訂選單：
  - 「Copy link」：後面顯示這一頁的網址；選單寬度固定 280px，網址太長時像跑馬燈一樣流過去。複製的是 **各站原本的網址**（例如 YA 在 DX 底下時，複製 YA 自己的網域）。
  - 「Open in new window」：電腦開新視窗；手機盡量用預設瀏覽器開（Android 用 `intent://`，LINE 內建瀏覽器在網址加 `openExternalBrowser=1`）。
  - 按在 App、按鈕、輸入框、圖片上不攔截；有選取文字時也不攔截。
- **電腦右鍵、手機長按（依裝置分開）**：用滑鼠操作時一律用 **右鍵**（`contextmenu` 事件）跳出選單，滑鼠按住不放 **不** 觸發選單；長按只給手機、平板等觸控操作（用 `pointerType === 'touch'` 判斷）。右鍵時要擋掉瀏覽器預設選單，改顯示自訂選單。
- **長按判定**（只限觸控）：約 550ms；手指移動超過 10px 就取消；長按後要避免同時觸發點擊和文字選取。
- **有「安裝」功能的網頁一律載入** `<script src="https://clc-dx04.pages.dev/open-external.js?v=1"></script>`（放 `<head>`）：在 LINE／FB／IG 內建瀏覽器開啟時自動改用預設瀏覽器（LINE 加 `openExternalBrowser=1`、Android 用 `intent://` 交給 Chrome），跳不出去就在頂部顯示提示條。沒有安裝功能的網頁不用載。程式正本在 `CLC-Darren/clc-dx04` 根目錄。
- **頁面齒輪（⚙️）位置（2026-11-30 定）**：電腦版（左右排列）一律放在 **內容區最右上角**；手機（上下排列）放在 **第一張卡片（或標題列）右上角**。所有頁面一致。
- **提示訊息**用畫面上短暫出現的小提示（toast），不要用 `alert()`；確認、表單用 `<dialog>`。
- **桌布／背景圖上的內容**：照 Apple 的做法，背景加一層遮罩（約 60% 底色）、按鈕與分頁框用霧面玻璃（半透明＋`backdrop-filter: blur`）、文字加淡淡的光暈，讓上面的東西浮出來。

## 7-2. 參照大廠（Google Material、Apple HIG、Microsoft Fluent）
- 不是照說照做：新功能先對照三家的做法，有更好的做法就提出建議，再動手。
- 觸控按鍵至少 44×44px（Apple 44pt、Google 48dp）；放不下時寧可分兩列，不要擠成一列。
- 只有圖示的按鈕一定要有 `aria-label`，電腦滑鼠移上去顯示名稱（`title`）。
- **小 widget → 大卡片**：平常是精簡的小 widget，點主按鈕或標題才展開成大卡片；電腦從側邊滑出（背景還看得到），手機全螢幕；電腦上不要整片蓋住桌面。
- 收合：依情境支援點外面、Esc 或滑動收合；不可只依賴手勢。臨時工具型 Modal Sheet 依下節提供可見關閉鈕；關閉後焦點回到原本的按鈕。
- 系統開了「減少動態效果」（`prefers-reduced-motion`）時，滑動動畫改成直接出現。
- 有圖的選項（影片、歌曲）不用下拉選單，改用可展開的縮圖清單。
- 會花外部配額的動作（例如 YouTube 搜尋）等使用者確定才觸發（按 Enter、選定歌曲），不要邊打字邊呼叫；結果要快取、大家共用。

## 7-2-1. 跨平台工具視窗／Modal Sheet（2026-12-08）

- **開發前必讀官方設計參考**：[Apple Human Interface Guidelines（HIG）](https://developer.apple.com/design/human-interface-guidelines/)，尤其 [Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets)、[Modality](https://developer.apple.com/design/human-interface-guidelines/modality)、[Layout](https://developer.apple.com/design/human-interface-guidelines/layout)、[Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)；Android 對照 [Material Design 3](https://m3.material.io/)。查閱當前版本、依產品情境取捨，勿將 Apple 原生的按鈕位置直接當成跨平台硬規定。
- 臨時操作（例如 Quick Drop）應為 Modal Sheet 而非獨立導航頁。手機預設貼底，最高約可視高度 90%，iOS／Android 統一上方 20px 圓角；平板與電腦維持合理寬度的置中浮窗、四周圓角。原本桌面保留背景遮罩。此為工具型 Modal 例外，不改一般 widget 展開規則。
- **我們的統一規格：標題列右上角圓形 ×，始終可見**，點擊區至少 44×44px，提供 aria-label 和 title；Header／分頁及 Footer 不隨內容捲動，只有內容區捲動。底部不重複放關閉。沒有實作拖曳時不畫 grabber；不依賴手勢才能離開。
- 底部危險操作放左側（例如全部清除），一般操作放右側（例如重新整理），保持距離；永久刪除需明確確認。關閉、Escape、點外部等收合路徑不能造成未儲存資料遺失：保留草稿或提示儲存／取消；背景上傳不應被收合中斷。切換帳號時不可洩露前一使用者草稿。
- 手機要處理 env(safe-area-inset-*)、dvh 與 visualViewport 鍵盤變化，避免 iOS Safari／PWA 被宿主樣式拉成無圓角全屏。輸入框至少 16px，鍵盤開啟仍可操作；支援明暗主題、鍵盤焦點及減少動態效果。不可把未驗證的 iOS 問題歸因為 OS 固有差異。
- 驗收：iOS Safari／加入主畫面 PWA、Android Chrome／Brave PWA、平板及桌面；長清單、鍵盤、直橫向、安全區、深淺色、關閉後草稿與上傳、不同帳號隔離。未實測的平台標記待驗收。

## 7-3. YouTube 內嵌規範
- YouTube 規定播放時播放器要看得到，至少 200×200px；不去廣告、不把聲音抽出來另外播、不改 YouTube 標誌。
- LF 浮動播放器例外：預設只放聲音（Darren 已知風險），按 ▭ 顯示畫面時至少 200px 高；要向 Google 申請提高配額前，改成預設顯示畫面。
- 其他站（YA 等）：控制列在上、畫面在下方；平常收合，按 ▶ 自動展開畫面；畫面隨頁面捲出去可以，不做固定角落小窗。
- 金鑰只放在 Worker／Cloudflare 環境變數，前端看不到；搜尋一次 100 單位、每天免費 1 萬單位，要快取＋每人每日上限。
- 共用元件在 `clc-dx04/shared/widgets/music/`：浮動播放器（`music-player.v1.*`）、歌名下方推薦（`yt-suggest.v1.js`）。

## 8. 工作方式
- 沒有特別指示時，用 **最省 AI token** 的方式修改：先搜尋、只讀需要的段落，不要整份檔案讀。會耗費大量 token 的步驟先告知 Darren，他可以改用上傳檔案或截圖。
- 測試與 Problem Solving（2026-12-03 使用者確認）：採 Tool-First Intelligence。先讀 [跨 AI 開發原則](https://github.com/DX04L/ideas-incubator/blob/main/DEV-PRINCIPLES.md) 與 [URGENT 開發環境準備](https://github.com/DX04L/ideas-incubator/blob/main/URGENT-tool-first-development-2026-12-03.md)；開工前主動提出尚未完成的準備及人／AI 分工，可由使用者延後，下一次相關開工重提，不擅自安裝或阻塞急修。
- 確定性、重複性工作優先用原生 API、成熟外部工具、腳本、GitHub Actions 與 Playwright；AI 負責分析、設計、診斷、修正，先讀精簡失敗摘要；安全獨立任務可平行，驗證結果須對應 commit。依風險執行必要測試、累積回歸測試、保護既有功能；不使用正式資料、未經同意不改部署門檻。真正實機及互動 OAuth 等仍列人工驗收。雲端 Runner 優先，本機安裝非必要。
- 本次 GitHub 備份更新；私人 clc-dev-guidelines、problem-solving、token-efficient-work、ideas-incubator-sync Skill 正本及使用者電腦備份須取得權限後另行同步，不視為已同步。
- Firebase／Cloudflare 主控台由 Darren 自己設定，只要告訴他「去哪裡、填什麼」。
- 回覆一律用 **繁體中文**。
- 改名、搬檔前先搜尋所有引用，一起改；推上 `main` 前確認遠端有沒有別人的新改動，有的話先合併，不要蓋掉。

## 9. 交付前自我檢查
- [ ] 手機與電腦寬度都正常；深淺模式都看過。
- [ ] 字型是 Arial＋微軟正黑體，粗體沒有變成 Arial Black。
- [ ] 路徑都是相對路徑；storage key 有站名前綴；JS／CSS 換了版本號。
- [ ] 檔案命名符合第 4 節。
- [ ] 回首頁鈕、右鍵選單、App 格子行為和其他站一致；電腦用右鍵、手機用長按，滑鼠按住不會跳出選單。
- [ ] 滑鼠移上去 App 整個放大 1.05，第一排與最邊邊的 App 放大後不會被切掉。

## 10. 這份準則怎麼更新
- 正本是 Skill「clc-dev-guidelines」。Darren 說「準則加一條／改一條」時：提出修改這個 Skill，確認存好後，再把同樣內容更新到 GitHub 備份 `CLC-Darren/clc-dx04/docs/clc-dev-guidelines.md`，並提醒 Darren 更新電腦上的備份。
- 各專案裡不要再放一份通用準則的副本，只放各站自己的規則。

## 共用程式（/shared）
- 各站共用的程式放 `CLC-Darren/clc-dx04` 的 `/shared/`，用 `https://clc-dx04.pages.dev/shared/...` 載入；目錄與用法見 `/shared/README.md`。
- 檔名帶版本（`desktop.v1.js`）；大改另開 v2，各站測好再切，舊版不改壞。
- `/shared/*` 已允許跨網域載入（`_headers`＋`_worker.js`）。

## 離線導覽與分站放行

1. **入口與導覽。** 各站以自己的 `sw.js` 註冊，載入固定版本的 `offline-navigation.v1.js`。共用程式以 [LinFamily 原始檔](https://github.com/DX04L/LinFamily/blob/main/offline-navigation.v1.js) 為準，經該站驗收後才把相同版本帶到下一站。新站設定自己的標題與版本，並確認 Service Worker 的 scope 和必要離線程式。DX 根 scope 排除 `/lf/`、`/sr/`、`/ya/`，各分站接管自己的路徑。
2. **子頁與離線閱讀（後續）。** 先挑一個子 App 驗證，再擴充各站已瀏覽頁面和可離線閱讀的資料。顯示最後更新時間並依帳號隔離。
3. **離線編輯與同步（後續）。** 按功能設計本機佇列、權限、重試及跨裝置衝突處理，再擴充共用程式。

第一階段連網優先，網路失敗時顯示離線入口及 🏠 返回連結。LF 在本機登入帳號可辨識時顯示該帳號上次的唯讀 App 清單，按保存的排列順序顯示。Service Worker 只下載離線入口必要的明確列出程式，登入、API、寫入與受保護資料沿用原本網路流程。

依 LF → DX → SR → YA 逐站放行。每站先驗證連網開啟、Service Worker 更新、斷網重開入口與 🏠 返回，以及恢復連線。LF 同時測獨立網址和 DX 的 `/lf/`。放行後觀察兩天並詢問使用者。遇到白屏、登入卡住或回首頁失敗時暫停下一站。回退應發布能啟用的新 Service Worker 以接回原流程，並清除此站的 `clc-offline-` 版本快取。

## 站內原生短網址（2026-12-06）
- 遵守 [Core AI｜Native Short Share URLs](https://github.com/DX04L/core-AI/blob/main/governance/standards/CORE.STD.KNOWLEDGE-GOVERNANCE.000027.md#native-short-share-urls)：所有對外 Copy link／Share／Header 右鍵／手機長按優先使用本站短路徑，沿用既有 Worker 明確路由與穩定 ID；不為固定網址新增 KV、Token、快照、期限、外部短網址或權限流程。
- 顯示與實際複製同一短網址；剪貼簿立即執行，不等待網路或資料庫，成功不額外提示，失敗才提供替代方式。資料發布另行處理，不因縮短網址變更原權限。
- 新路徑登記 README，保留舊網址及必要深連結參數；依共用 Header 契約及測試規範驗證手機、電腦、未登入／登入、LINE、導覽與部署，未實機驗證不得標記完成。

