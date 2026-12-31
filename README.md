# ⚠️ 重要文件・請勿刪除 ⚠️

> **這份 README 是 CLC 所有網站的「總說明書」：架構、使用的平台、各平台用哪個帳號、重要設定與注意事項都記在這裡。**
> **請勿刪除本檔案或本 repository。** 修改網站架構、更換帳號或新增站台時，請同步更新本檔。
>
> 🔒 本 repository 目前是 **公開（public）**。這裡只記錄「用哪個平台、哪個帳號、設定項目的名稱」，
> **絕對不要把密碼、Token、API Key、金鑰的「值」寫進來。** 建議到 GitHub → Settings → 把本 repo 改為 Private。

最後更新：2026-12-03

---

## 1. 帳號分工（最重要）

| 平台 | 使用帳號 | 用途 |
|---|---|---|
| **GitHub**（帳號／組織 `CLC-Darren`） | `darren.lin@twclc.org`（教會 Workspace） | 所有網站的原始碼 |
| **Cloudflare**（Pages 網站託管） | `darren.lin@twclc.org`（教會 Workspace） | 所有網站的託管、`_worker.js` 後端、環境變數 |
| **Firebase**（登入＋Firestore 資料庫） | `darren710404@gmail.com`（個人 Gmail） | 各站資料庫、Google 登入 |
| **Google Apps Script**（CLC 寄信中心） | `darren710404@gmail.com`（個人 Gmail） | 所有站的寄信：YA 測試信、每日／每週摘要；SR 新朋友通知 |

**為什麼 Firebase／Apps Script 用個人帳號：** Darren 沒有 `twclc.org` 網域的管理員權限，教會 Workspace 可能限制建立 Google Cloud／Firebase 專案、授權外部 App 或 Apps Script 連外，自己無法解除。
**Apps Script 必須和 Firebase 同一個帳號**（它用帳號本身的權限讀寫 Firestore），所以也放在個人帳號。

**Superuser（DX 固定最高權限）：** `darren710404@gmail.com`、`darren.lin@twclc.org`、`henrylin710404@gmail.com`，三個都是同一個人（Daddy），在 LF、DX、YA、SR 都是 Superuser（2026-12-17 Henry 決定）。名單的唯一來源是 [Identity Engine](https://github.com/DX04L/shared-engines/blob/main/auth/identity/README.md) 的 `people.json`；本 repo 裡標了 `@identity` 的名單由 `shared/identity/sync.mjs` 產生，不要手改。
（寫在各站 `header.js` 的 `ADMIN_WHITELIST` 與 `firestore.rules`；其他管理員存在各站 Firestore `admin_users/{email}`，角色為 admin／viewer）

---

## 2. 網站一覽

| 站台 | GitHub repo | 可見度 | Cloudflare Pages 網址 | Firebase 專案 | 說明 |
|---|---|---|---|---|---|
| **CLC DX04**（總控台） | `CLC-Darren/clc-dx04` | public | `https://clc-dx04.pages.dev` | `clc-dx04` | 所有分站的統一入口；`/ya/*`、`/sr/*` 轉送到分站 |
| **CLC YA**（主站） | `CLC-Darren/clc-ya-portal` | private | `https://clc-ya-portal.pages.dev`（DX04 下為 `/ya/`） | `clc-ya-portal` | 場地登記、權限管理、**歌詞系統（共用）**、首頁影片 |
| **CLC SR** | `CLC-Darren/clc-sr-portal` | public | `https://clc-sr-portal.pages.dev`（DX04 下為 `/sr/`） | `clc-sr-portal` | 組員通訊錄、名單後台、新朋友登記；歌詞頁以 iframe 嵌入 YA |
| **CLC Christmas** | 已併入 `clc-dx04` 的 `events/christmas-2026/` | public | `https://clc-dx04.pages.dev/events/christmas-2026/` | `clc-dx04`（共用） | 2026 聖誕季（寄信只用 Apps Script）。舊 repo `2026clc-christmas`／舊專案 `clc-christmas` 待退役 |
| 素材站 | `CLC-Darren/clc-assets` | 依 GitHub 設定 | 獨立 Pages 專案 | — | YA 首頁背景影片 `videos/*.mp4` |

**各站獨立：** repo、Firebase 專案、業務資料彼此分開。SR 的歌詞功能直接使用 YA 的歌詞系統（YA 改了 SR 自動跟著變）。

**共通規則（所有現有及未來站台）：**
- Header 位置與樣式必須和 YA 首頁 Header 完全一致，切換站台時不能跳動。
- 站台切換選單只有 Superuser 看得到；手機、電腦、安裝版 App 都在同一視窗切換，不開新分頁。
- 三站使用同一份 `CLC_SITES` 清單（在各站 `header.js`），**新增站台時每一站都要加同一筆**，DX04 的 `_worker.js` 的 `SITES` 也要加。

### 原生網址分享（2026-12-02）

DX `header.js` 與 YA/SR 共用 `shared/header/site-header.v1.js` 已接 LF 正本 [share-url.v1.js 契約及驗收](https://github.com/DX04L/LinFamily/blob/main/shared/navigation/README.md)。保留 `CLC_SHARE_URL`、外站 iframe 登錄入口及原生網址；修改 Header、proxy 或外殼須通過 `tests/navigation/share-url.test.cjs` 及實機驗收，不改動登入及滑動核心。

### 共用登入與返回入口

- LinFamily 正式入口是 [linfamily.pages.dev](https://linfamily.pages.dev/)。DX04 的舊 `/lf/` 首頁、站內開啟外殼、PWA manifest 與舊 Second Brain relay 回傳 HTTP 410。獨立 App 深層連結與共用資源沿用原路徑。

- DX 的 `clc-sso.js` 管理共用登入與登出。層級是 LF → DX → YA／SR。登入沿子樹往下同步，分站維持各自的 Firebase 權限。共用登出後，每個分頁回到自己的入口首頁。
- 各分頁獨立判定入口。從 LF 進入時，DX 網域下的頁面用 `lfhome` 保留返回網址，手機重建頁面後仍可顯示 🏠。各站分享連結沿用自己的網址。LF 與 DX 的休眠及自動登出計時分開。
- 新增受 DX 管理的分站時，在 DX 的 `_worker.js` 登記代理網址，在 `clc-sso.js` 的 `SITES` 登記父站、名稱與首頁，並提供該站的 `clc-site.json`。從 YA／SR 再往下加站時，把 `parent` 指向對應父站即可沿用共用登入。需要顯示在站台選單時才更新各站的選單。


### DX 入口失效與 Welcome（2026-12-03，必須遵守）

- 使用者回報：DX PWA 留在 YA 公開頁，YA 已登出；在 YA 重新登入也不能正常滑動。這不是 visitor 功能的錯誤，也不能靠子站登入帶動 DX。根因層級：軌道原本只檢查當前站的角色，沒有把 DX 入口登入失效當作退出整個 Sandbox 的條件；休眠／重新導覽還可能刷新閒置時間。故障當下未讀取實機事件，不能認定唯一觸發源。
- **入口有效才可使用其 Sandbox。** DX 入口只由 DX Welcome 發起主站登入；YA/SR 在 DX Sandbox 不能補登入 DX，主站登入按鈕導回入口。獨立 YA/SR visitor 與會員功能照舊；不將普通嵌入 App 的登入視為主站登入。LF 入口規則不變。
- DX 的自動／手動／連動登出：先設入口登出鎖與世代，封鎖舊 iframe 寫回登入，再清 Vault、通知同入口、由最外層 replace 到 `/?welcome=1`；快取快速轉址不得跳過 Welcome。舊頁即使暫停、錯過 storage 事件、重新整理或從背景恢復，只要 DX 入口失效，軌道必須退出，不能停留 YA/SR visitor。只有入口明確 Google popup 成功且驗權後才解除鎖。DX 世代防線限定三個主站的 Firebase 登入（舊 iframe 的寫入及移除都攔截）；新增主站時須同步更新 Vault 主站清單。
- 原生滑動／子頁恢復必須同時確認 DX 入口與當前站；不能用 URL、皇冠快取、YA/SR 自行登入、clc_track_ok 取代 DX 登入。僅休眠保留登入，回 `/?sleep=1` 等使用者點擊；重新導覽、預載、頁面恢復不重置 idle；第一個操作先判斷是否已逾登出時間。安全設定讀取失敗保留最近有效設定。
- 驗收：從獨立 DX 登入→滑到 YA/SR 公開首頁或子頁→超過設定的登出時間（含先休眠及背景恢復）→回 DX Welcome，點擊才開 Google popup→DX/YA/SR 同步後正常滑動。另驗 SR 手動登出、兩個 DX 視窗、舊 iframe 延遲寫入、返回鍵／重整、LF Sandbox 不受影響、獨立 YA/SR 訪客與會員仍可使用。完整實機／Firebase 驗收不得以模擬測試代替。


### 三站 Header 皇冠選單收合（2026-12-03）

- DX、YA、SR 皇冠選單必須可點擊選單與皇冠以外的畫面收合（含 inline App／iframe），不得吞掉使用者原本的點擊；皇冠切換、選單內操作照舊。
- 共用 `shared/header/menu-dismiss.v1.js`：同頁使用 capture 監聽，同網域 iframe 監聽各文件及後續 load，跨網域因瀏覽器安全限制只能以焦點進入 iframe 的 blur 訊號處理；開選單時使皇冠取得焦點。不新增透明遮罩、不改登入／滑動／權限。跨網域實際行為仍需目標瀏覽器驗收。
- 回歸：`node tests/assist/header-menu-dismiss.test.cjs`（已安裝 Playwright/Chromium 時）；桌面與手機模擬、普通頁面、動態 iframe、不同 origin 的 sandbox iframe、停止冒泡及 Escape。實機測試需包含三站各自 inline App。


### DX 軌道冷啟動與部分站台登入失效（2026-12-04）

- 使用者回報：DX 入口停在已登入的 SR，左右不能滑；懷疑 DX／YA 已登出。已確認舊 `findEntry()` 在 sessionStorage 缺失時把 `/sites/?site=sr` 的顯示站台誤當 Sandbox 入口，導致 DX 登出防線不執行且滑動永遠鎖住；實際手機當次狀態未取得。
- `/sites/`（含 index.html）未帶 LF 入口時一律屬 DX；真正 LF 外殼及明確 lfhome 保留 LF；獨立 /ya/、/sr/ 不變。顯示站台、登入身份、入口三者不能混用。DX 入口恢復以自己的 Vault 為準，SSO 不借用其他入口的 IndexedDB／localStorage 舊登入或其他帳號的憑證。
- 若 DX 入口確定失效，回 DX Welcome；主站首頁的子站在既有 SSO 完成後仍確定無登入，等待穩定 8 秒後整箱登出並回入口重登（不由子站向上補登入）。若僅角色未確認、非 Superuser 或超時，回 DX 首頁重新確認，不因暫時讀不到權限直接清 Vault。保留子頁／App 的正常導覽。
- 回歸：無 session 的 /sites/?site=sr、錯誤殘留 sr/ya 入口、LF 外殼、DX 登出但 SR 皇冠存在、DX 有效而 SR 同步中／失敗、普通角色與 pending。執行 `node --test tests/assist/track-entry.test.cjs` 及瀏覽器／Firebase 實機驗收。


- 補充（2026-12-04）：DX 軌道外層對 YA/SR 已載入的首頁使用相同背景登入檢查；Firebase auth callback 明確 signed-out 且 SSO 完成並持續 8 秒才退出，pending／unknown 不能當登出，其他角色或驗證超時回 `/?sleep=1&trackRecovery=1`，須點 Welcome 才重試，防止自動進軌道循環。三站身份確認須同帳號。`CLCTrack.status()` 提供無憑證、無帳號的入口、登入、SSO 狀態。獨立 YA/SR 及 LF 的入口與公開功能不改。

---

## 3. 部署方式

- **Cloudflare Pages ↔ GitHub 自動部署：** push 到 `main` 分支 → Cloudflare 自動部署正式站（約 1～2 分鐘）。
  - ⚠️ 如果同一個 commit 先推到別的分支、再合併進 main，Cloudflare 可能**只建分支預覽、沒有重新部署正式站**。遇到「GitHub 顯示成功但網站還是舊的」，再推一個新的 commit（可以是空 commit）即可。
- 各站沒有 build 步驟（Build command 留空或 `exit 0`，Output directory 為 `/`）。後端 API 在各站的 `_worker.js`（Pages Advanced mode）。
- **Firestore 規則不會自動部署！** 每個 repo 的 `firestore.rules` 只是存檔，改完必須到 **Firebase Console → Firestore → 規則** 手動貼上並按「發布」。網站出現「權限不足／permission-denied」時，第一個要檢查的就是線上規則是否為最新版。
- Firebase 目前是免費 **Spark 方案**：**Cloud Functions 不會執行**（需付費 Blaze）。YA repo 的 `functions/` 是舊設計，目前沒有在跑。

---

## 4. 環境變數／Secret（只記名稱，值存在 Cloudflare，不可外流）

**CLC YA（Cloudflare Pages → clc-ya-portal → Settings → Variables and Secrets）**
- `GITHUB_TOKEN`、`GITHUB_OWNER`、`GITHUB_BRANCH`：後台上傳檔案用
- `GITHUB_ASSETS_TOKEN`：首頁影片上傳到 `clc-assets`（fine-grained，只授權 clc-assets）
- `HOME_VIDEO_ASSETS_ORIGIN`：素材站網址
- `GITHUB_VIDEO_TOKEN`：舊影片上傳用（新流程確認後要移除並撤銷）
- `HYMN_LIBRARY`（KV，選用）

**CLC SR：** `GITHUB_TOKEN`、`GITHUB_OWNER`、`GITHUB_BRANCH`、`GITHUB_VIDEO_TOKEN`

> Firebase 的「Web Config」（apiKey、projectId…）寫在各站前端是正常的，不算機密；真正要保護的是上面的 Token／API Key。

---

## 5a. CLC DX04 資料（Firestore `clc-dx04`）

| Collection | 內容 |
|---|---|
| `admin_users/{email}` | 管理員名單（admin／viewer） |
| `dx04_settings/apps` | 首頁「分站入口」清單（`items`：名稱、網址、Logo）。管理員長按任一格進入編輯模式：「−」移除、「＋」貼網址新增（名稱與 Logo 由 `_worker.js` 的 `/api/site-info` 自動抓）、點 Logo 編輯；YA、SR 以外的網站在 `open.html`（DX04 Header 底下）開啟 |
| `dx04_todos/{id}` | 首頁「今日待辦」（`title`、`due` 日期、`time`、`tag`、`done`）。僅 Superuser 可讀寫；可打字或語音新增，會自動辨識「明天下午3點」「下週三」「#SR」等 |

## 5. CLC YA 重要資料（Firestore `clc-ya-portal`）

| Collection | 內容 |
|---|---|
| `admin_users/{email}` | 管理員名單（admin／viewer、是否收每日摘要 `notifyReview`） |
| `system_config/*` | 系統設定、首頁外觀 `home_appearance` |
| `venue_bookings/*` | 小組場地登記 |
| `mail_jobs/*` | 寄信佇列（測試信），由 Apps Script 處理 |
| `system_mail_jobs/*` | 每日摘要寄送紀錄／鎖 |
| `hymn_songs/{id}` + `revisions` | **全部歌詞**（2026-11-11 起靜態 Word 歌詞庫已全部搬入並停用）＋修改紀錄 |
| `hymn_meta/index` | 前台搜尋用的歌名索引（不含歌詞）。不一致時：歌詞管理 → ⚙️ → 🛠️ 重建搜尋索引（不會改動歌曲） |
| `hymn_layouts/{歌曲ID}` | 管理員「存為預設排版」：A4／A3／A3 多拼的段落與字級 |
| `hymn_submissions/*` | 使用者自行新增、列印／下載時送審的歌詞（後台「📥 待審核」） |
| `hymn_sources/*` | 歌詞搜尋外部來源設定 |

**歌詞系統要點**
- 搜尋第 1 順位是教會歌詞庫（Firestore），之後是台灣聖經網、讚美之泉（Worker 內建解析器）。後台新增的來源只會「開連結」，不會自動抓歌詞。
- 舊的靜態歌詞檔（Word ZIP、catalog.json）已從網站移除，必要時可從 YA repo 的 Git 歷史還原。`lyrics-db/pinyin-map.json`（同音字搜尋）與 `lyrics-db/auto-labels.json`（段落自動標記建議）仍在使用，請勿刪除。
- PPT 背景圖庫：YA repo 的 `ppt-backgrounds/`（`index.json` 加一行即可新增背景）。

---

## 6. CLC 寄信中心（Google Apps Script，所有站共用一份）

- 程式碼存在本 repo：`docs/apps-script/Code.gs`、`appsscript.json`（YA、SR 原本各自的程式已合併到這裡）。
- 安裝在 **`darren710404@gmail.com`** 的 Apps Script（所有站的 Firebase 專案都在這個帳號）：貼上程式 → 執行 `setup()` 授權 → 自動建立排程。
- 排程：每 5 分鐘（YA 測試信、SR 新朋友通知）、每天 09:00（YA 審核摘要）、每週二 09:00（YA 使用者排版修改建議）。
- 網頁應用程式：部署 → 網頁應用程式（執行身分「我」、存取權「任何人」），給信裡「直接存為預設」使用；連結有簽章，點開後要再按一次確認。
- **各站的寄信規則都在各站網站後台設定**（存在各站 Firestore），例如 YA 權限管理的「接收每日審核摘要」、歌詞管理的「收集使用者的排版修改建議」、SR 名單後台的小組通知信箱。程式不用改。
- 新增站台的寄信功能：在 `SITES` 加一筆、寫 `站代號_功能` 函式，排進 `every5min`／`daily0900`／`weeklyTue0900`。
- 寄件人即該 Gmail；個人 Gmail 每日寄送上限約 100 位收件人（所有程式合計）。
- 只能保留**一份**在執行的寄信程式，否則會重複寄信（舊的 YA、SR 寄信專案要刪除觸發條件）。
- 寄信狀況檢查：Apps Script →「執行項目」看每次執行紀錄；Firestore `mail_jobs`（YA 測試信）`status` 為 pending＝還沒被處理、failed＝失敗（看 error）、sent＝已寄出。

---

## 7. 待處理／已知事項
- **下次大改 DX 時先問 Darren（DX-000001）**：要不要把 DX 首頁 `header.js` 併入共用 `shared/header/site-header.v1.js`（目前 YA、SR、Hymn 已共用，DX、LF 各有一份，改 Header 要改兩處以上）。見 `core-ai/records/DX-000001-header-single-source.md`、`AGENTS.md`。

- [ ] GitHub 曾對 `clc-sr-portal`、`2026clc-christmas` 發出「Possible valid secrets detected」警告：檢查是哪個檔案、撤銷外洩的金鑰並換新。
- [ ] 公開的 repo（`clc-dx04`、`clc-sr-portal`）考慮改為 Private。
- [ ] 安裝「CLC 寄信中心」（DX04 `docs/apps-script`），並刪除舊的 YA、SR 寄信 Apps Script 觸發條件，觀察一兩天後再刪舊專案。
- [ ] DX04 自己的 Firebase 專案 `clc-dx04` 是未來統一登入（SSO）的中心；SSO 排在 DX04 登入、轉送、路徑、切換選單、Header 統一之後。
- 開發原則：每次修改用最小改動；發現其他問題先討論再修。

---

## 8. 本 repo（DX04）檔案

- `index.html`：首頁與分站入口卡片
- `header.js`：共用 Header、站台切換選單（`CLC_SITES`）、登入與權限
- `_worker.js`：把 `/ya/*`、`/sr/*` 轉送到各分站（新增分站時在 `SITES` 加一筆）
- `admin-users.html`／`admin-users.js`：權限管理
- `firestore.rules`：DX04 的 Firestore 規則（需手動發布）
- `manifest.json`、`sw.js`、`favicon.svg`：PWA 安裝設定

部署：Cloudflare Pages 連接此 repo，Build command 留空，Output directory 為 `/`。

## 離線導覽

四站共用固定版本的 Service Worker 導覽程式，依 LF → DX → SR → YA 逐站啟用。第一階段支援離線入口及 🏠 返回，後續再做子頁閱讀與離線同步。[開發原則與驗收方式](docs/clc-dev-guidelines.md)

## Cloudflare R2 資源分配與遷移備註（2026-12-03）

- 2026-12-31 跨年禱告會人數計數器沿用 DX 正式 Worker 的 `DUMP_BUCKET`，只存取 `events/countdown/2027/attendance-v1.json`。詳見 `events/countdown/README.md`。
- 公司 Cloudflare 帳號（Account ID 尾碼 d691）：現行 `brain-dump` 私有 Standard Bucket，DX Worker 的 `DUMP_BUCKET` 用於 Brain Dump 原始錄音（年月 prefix，例如 `2026-11/`）及 YA/SR 站台預覽卡片（`site-card/`）。2026-12-03 主控台確認兩種 prefix 均存在，總容量 164.78 kB、6 個物件，當期費用 $0。實際 Binding 尚未於主控台逐項核對。
- 個人 Cloudflare 帳號（尾碼 8b45）：另有同名 `brain-dump` Bucket，當日 0 個物件、0 B；兩帳號的 Bucket 獨立，R2 Standard 10 GB-month 免費儲存額度各自計算。Workers KV（如 `CLC_KV`）另計，不占 R2 儲存額度。
- 決策：現階段維持公司帳號現有 Bucket，不搬遷、不刪除。未來容量不足、權限擴充或需分離個人與公司資源時，評估將 Brain Dump 錄音遷往個人帳號或其他私有 Bucket；先備份、驗證錄音與 INBOX 連結、更新 Worker 存取及權限，再切換，避免舊連結失效。站台預覽圖可重建，個人錄音可能含私人資訊，不應視作無條件可刪除的暫存；確認轉錄完整及保存需求後才清理。文字與靈感保留於個人 GitHub `DX04L/ideas-incubator`。目前每月錄音筆數限制不等於累積容量限制，需定期盤點。
- Quick Drop：規劃 LF/DX 共用 5 GB 上限、7 天清理，尚未部署；其實際 Cloudflare 帳號待確認。新增服務前盤點帳號剩餘額度，不將預留容量誤認為獨立免費配額。

## 站內原生短網址（2026-12-06）
- 新增或修改分享入口時，先讀 [Core AI｜Native Short Share URLs](https://github.com/DX04L/core-AI/blob/main/governance/standards/CORE.STD.KNOWLEDGE-GOVERNANCE.000027.md#native-short-share-urls)。本站短路徑優先，直接複製，不另建短網址服務或改動既有權限。開發及驗收規則見本站開發指引。

