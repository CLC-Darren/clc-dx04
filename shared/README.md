# /shared — CLC 各站共用程式目錄

各站用網址載入：`https://clc-dx04.pages.dev/shared/...`（`_worker.js` 對 `/shared/*` 加 `Access-Control-Allow-Origin: *`）。
檔名帶版本（`.v1`），大改另開 `.v2`，各站測好再切換；舊版不要改壞。

| 檔案 | 用途 | 版本 |
|---|---|---|
| `desktop/desktop.v1.js` `.css` | 桌面格子引擎（gridstack 10.3.1，從 jsDelivr 自動載入）、長按/右鍵選單、刪除確認框 | v1（LF、DX 首頁） |
| `desktop/desk-cards.v1.js` `.css` | 桌面卡片（待辦區域、時鐘與天氣）：選單、刪除提示、新增／刪除／改名／存檔，資料位置用參數傳（用法寫在 js 檔頭） | v1（LF、DX 首頁） |
| `desktop/dashboard-todos.v1.js` `.css` | 今日待辦（`clcMountTodos`，參數 `collection`、`db`；原本在 LF `js/dashboard-todos.js`，舊網址留轉接） | v1（LF、DX 首頁） |
| `desktop/dashboard-widgets.v1.css` `.js` | 首頁小工具外觀（原本在 DX `js/`，舊 css 網址留轉接） | v1（LF、DX 首頁） |
| `upload/clc-icon-upload.v1.js` | App 圖示上傳＋裁切、`clcCropImage()`（頭像）、`clcIsDataIcon`；載入前可設 `CLC_ICON_UPLOAD={radius,squircle,appAccent}`（四站原本各一份，舊網址留轉接） | v1（LF、DX、YA、SR） |
| `dialog/dialog-keyboard.v1.js` | 鍵盤打開時把最上層 `<dialog open>` 放進可見區（平板不會自動上推），載入即生效 | v1（LF、DX） |
| `toolbar/toolbar.v1.js` `.css` | 頂部工具列：分頁＋放大鏡＋加號＋搜尋列 | v1（LF、DX 首頁） |
| `search/fuzzy-search.v1.js` | 模糊搜尋（`match()` 會回比對原因；`pinyin` 參數可改用 pinyin-pro，SR Serve 姓名用；完全／開頭／包含／打錯字／同音字／台灣口音／部分字），規則同 YA 歌詞搜尋；瀏覽器、Worker、Node 都能用（用法寫在 js 檔頭） | v1（音樂播放器、SR Serve 姓名；網址 `?v=2`） |
| `search/voice-input.v1.js` | 語音輸入（`CLCVoice.attach({button, input, onState, messages})`，以 SR Serve 版為底） | v1（YA 歌詞頁、SR Serve） |
| `home/clc-slot-grid.v1.js` | 首頁 App 格子（長按晃動、拖曳、互換、＋／−；`onManage`、`dragIcon`、`reserveEmptyRow`、`addOnClick`…；各站舊 `js/clc-slot-grid.js` 留轉接） | v1（YA、SR；LF 只用 `clcSlotGridNormalize`） |
| `home/home-apps.v1.js` | 首頁 App 格子（清單在 Firestore `system_config/home_apps`；新增／編輯 App、`minRole`、大字名稱最多兩行、訪客「尚未開放」）。SR 版為底；各站只設 `CLC_HOME_APPS_DEFAULT`、`CLC_HOME_APPS_ADDITION`、`CLC_HOME_APPS_SOON`，舊 `js/home-apps.js` 留轉接。回歸：`node tests/home/home-pages.test.js` | v1（YA、SR） |
| `admin-shell/admin-shell.v1.js` `.css` | YA/SR 後台外框（手機「‹ 返回」、滑出面板；`AdminShell.navTo/navBack/onShow`），舊 `js/admin-shell.*` 留轉接 | v1（YA、SR） |
| `home/home-shared-apps.v1.js`＋`platform/shared-apps.v1.mjs` | DX App 櫃「開放站台」：DX 每個 App 的站台下拉勾 YA／SR（存 `openSites`），那站首頁格子自動出現；DX Worker `/api/shared-apps?site=`（快取 60 秒）提供清單，各站只存位置 `{id:'dx:…',ref:'dx',pos}`。由 `home-apps.v1.js` 自動載入，各站不用改 | v1（DX→YA、SR） |
| `home/home-appearance.v1.js` | 首頁背景影片＋編輯面板（YA 版為底；各站 `js/home-appearance.js` 只設 `CLC_HOME_APPEARANCE={folder,overlayOpacity,maxOpacity,maxDuration,allowUndecodable,prepend,cacheKey}`；CSS 仍在各站） | v1（YA、SR） |
| `widgets/music/` | YouTube 音樂播放器：吸附把手（`music-dock`；交給小助理鈕打開時用 `anchor` 參數，不建把手）、清單資料（`music-lists`，存哪裡由各站傳入）、播放器畫面（`music-player` `.css`）；`test.html` 是測試頁（用法寫在 js 檔頭） | v1（LF） |
| `widgets/assist/assist-bubble.v1.js` | 小助理鈕（浮動快捷選單）：一顆貼邊半圓鈕，點了冒出圓形選項（`CLCAssist.get(opts).add({id,label,icon,onSelect})`）；只有一項時直接執行；按住拖曳吸邊，拖回虛線框或右鍵／長按選單「回到預設位置」；`test.html` 測試頁 | v1（LF 🏠＋🎵、各站 `lf-back.js`） |
| `widgets/dump/brain-dump.v1.js` `.css` | Brain Dump 滑出卡（小助理鈕 🎙️）：錄音或打字、可選「靈修／想法待辦」，送 DX Worker `/api/dump`（錄音存 R2、Gemini 轉文字、寫進 ideas-incubator 收件匣）；`CLCDump.open({ getToken, anchor })`；外觀直接用音樂播放器的 mp-* 樣式（小 widget → 大卡片）；`test.html` 測試頁 | v1（LF `js/lf-dump.js`、各站 `lf-back.js`） |
| `widgets/todo/` | 今日待辦共用 widget | 第三階段 |
| `header/site-header.v1.js` | 子站 Header＋登入權限核心（YA、SR 共用；Admin 的 👑 有待審核紅點數字）：各站 header.js 設 `CLC_HEADER`、`firebaseConfig`、`getCurrentPageType()`，頁面緊接著載入本檔（用法寫在檔頭） | v1（YA、SR） |
| `auth/app-auth.v1.js` | App 自動取回所在站台的登入（自家 App 加一行 `adoptSiteLogin(appSDK, authSDK, auth)`） | v1 |
| `auth/vault.v1.js` | 登入保管箱（入口＝App 沙盒）：DX Worker 插在每頁 `<head>` 最前面；DX／YA／SR 的 Firebase 登入存在分頁、按入口備份，登出只清自己的入口。各站不用引用 | v1（DX、YA、SR、LF） |
| `auth/roles.v1.js` | 權限階梯（訪客＜會員＜小組長＜區長＜Admin＜Superuser）、門檻檢查 `atLeast`、`isAdmin`、`label`、審核 `canApprove` | v1.1 |
| `auth/app-gate.v1.js` | App 櫃 `minRole`：`visible(app, me)` 決定格子顯示、`run({db, me})` 在 App 頁門口擋（需先載 roles） | v1（SR） |
| `auth/join-requests.v1.js` | 全站設定「📝 待審核」「🔗 邀請連結」兩個分類（`CLCJoin.categories`，參數見檔頭；需要 roles） | v1（YA、SR） |
| `auth/invite.v1.js` | 邀請頁 `invite.html?join=<token>`：Google 登入 → 寫 `access_requests/{email}` pending | v1（YA、SR） |
| `auth/split-store.v1.js` | 一份資料拆成「主檔＋各項目一份」存，讀時合回；讓規則能照負責人把關（像 Sheets 鎖欄位） | v1（SR Serve） |
| `auth/assign-editors.v1.js` | 「誰在什麼時間能改哪幾項」設定視窗＋`itemsFor`／`inWindow`；檔頭有 Firestore 規則範本 | v1（SR Serve） |

## 桌面 `clcDesktop(root, opts)`
```js
const desk = clcDesktop(el, {
  cols: { desktop: 10, phone: 4 },          // 手機＝(max-width:699px)
  waitLayout: true,                         // 雲端排列讀到前不存，避免蓋掉
  canEdit: () => true,
  menu: ({ id, type, cell }) => [{ label, run }], // 長按/右鍵：可新增的東西（cell＝點到的空格）
  onDelete: (id, type) => {},               // 已經過「確認刪除」對話框
  label: id => '名稱',                      // 確認框顯示用
  saveLayout: (mode, map) => Promise,       // mode: 'desktop'|'phone'；map: {id:{x,y,w,h}}
  error: err => {}
});
desk.put(id, el, { type: 'app' | 'card', w, h, minW, minH, searchText: () => '...' }); // 新增或更新一格（minW/minH：每種卡片自己的最小尺寸，可到 1×1；沒指定時 2×1）
desk.drop(id); desk.setLayout(mode, map | null); desk.search(q) /* → 符合的 id */; desk.placeNext({x,y});
```
- App 固定 1×1；卡片最小尺寸由各卡片自己決定（沒指定時 2×1），電腦四邊四角都能直接拉（像 Windows 視窗）。卡片的拖曳把手＝裡面有 `.dk-handle` 的元素。
- 電腦：滑鼠直接拖，放手即存；右鍵開選單。手機：長按 0.5 秒出現選單（卡片同時出現外框和四邊圓點，可拖圓點調整大小），手指一移動就變拖曳。
- 手機第一次沒有排列時，依電腦版順序自動換算，之後各自獨立。
- **每種視窗寬度（欄數）各記一份排列**（`__byW`，2026-11-30 定）：直立窄視窗、全螢幕寬視窗各自記住，在寬視窗調整不會改到窄視窗。沒調整過的寬度借「最接近、比它窄」的那份，位置照原樣（不照順序重排）。
  - 曾經壞過兩次：11/22 每欄數一份但沒調過的寬度「照順序重排」→ 看起來沒記住；11/29 改成只存一份 → 寬視窗蓋掉直立。兩種都不要再改回去。
  - 改 `shared/desktop/desktop.v1.js` 必跑 `node shared/desktop/test/layout-per-width.test.js`（PR 會自動跑，沒過不合併）。

## 工具列 `clcToolbar(host, opts)`
```js
const tb = clcToolbar(host, {
  tabs: [{ id: 'home', label: 'Home' }], active: 'home', onTab: id => {},
  placeholder: '搜尋…', onSearch: q => {}, onEnter: q => {},
  addItems: tab => [{ label: '新增 APP', run }],   // 空陣列＝隱藏加號
  searchHost: el                                    // 搜尋列放哪（預設工具列後面）
});
tb.setTab(id); tb.setDot(id, true); tb.refresh(); tb.clearSearch();
```

### 2026-12-03 登入方式定案

**2026-12-03 平台登入決策（Henry 確認）**：LF、DX、YA、SR 及後續自家站台的 Google 互動式登入，統一使用 Firebase Authentication SDK 的 Google provider 與 `signInWithPopup`，不使用 Google One Tap／GIS 小卡／FedCM prompt 作為登入入口。OAuth 2.0、OIDC、Firebase Token、既有 OAuth Client ID 與 Console 設定仍保留；跨站憑證交換、`signInWithCredential` 靜默登入、入口保管箱及角色權限不變。理由：內部 Web Application Platform 重視登入穩定、低維護成本與跨站相容性，不需要為減少一次點擊而增加登入分支。遇到 `origin_mismatch` 或 `auth/unauthorized-domain` 時，先核對實際 origin、Google Cloud Authorized JavaScript origins／redirect URIs、Firebase Authorized domains；不放寬權限或改動登入保存架構。新增登入功能沿用此原則；重新導入 One Tap 必須另經確認。
正本：[登入架構](../docs/login-architecture.md)。共用 Header URL 快取版本 v7。
