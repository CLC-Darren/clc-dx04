# 小助理鈕＋LF 外殼回歸檢查

**每次改到小助理鈕、音樂、Brain Dump、LF 外殼（lf-music.js、lf-dump.js、lf-back.js、assist-bubble、clc-sso、verse-wait、site-header）合併前都要跑一次，全部通過才合併。**

```
# clc-dx04 和 LinFamily 放在同一層（或用 LF_DIR 指定 LinFamily 的位置）
node tests/assist/regression.js
node tests/assist/manifest-scope.test.mjs   # LF App 範圍只管 /lf/（不可蓋到 DX）
node tests/assist/site-card.test.mjs        # 網站預設站卡上傳只收 Superuser
node tests/assist/vault.test.js             # 登入保管箱：入口＝App 沙盒，登出只清自己的入口
```

不用連網：把 clc-dx04.pages.dev 導到本機兩個 repo（/lf/ → LinFamily），電腦和手機（iPhone 13）各跑一次。

| 項目 | 檢查 |
|---|---|
| LF 外殼 | 點連結開框；`?app=` 一進來就開框 |
| 🏠 | 框裡換過頁後仍回 LF 桌面；`?app=` 開的框也能關；SR 單頁回 LF |
| 🎵／🎙 | 框裡選單點了有反應；SR 單頁 🎵 回 LF 並把這頁開在框裡 |
| 點外面收回 | 框裡點頁面空白處、LF 桌面、SR 單頁都會收回選單 |
| 拖曳 | 拖到右邊並記住位置；拖完點一下仍可展開 |
| 還原位置 | 電腦右鍵「回到預設位置」 |
| 返回鍵 | 開框→返回→再開→返回，每次一下就回 LF；框裡換頁後返回回上一頁（不能有白頁） |
| 等待只出現一次 | 框第一次載入：LF 骨架一路等到頁面讀完，不另外跳經文等待 |
| 站卡 | 滑過來第一個畫面就是站卡＋經文、只有一層（沒有另外的暗層、濾鏡）；滑動和進站同一張；直接開首頁有站卡也先貼；離開首頁會畫出霧化圖存起來；沒站卡不蓋；蓋板在時不跳第二層等待 |
| LF 框裡換站 | 舊框蓋到新站好了才淡出、全程沒有空白；返回回上一站 |
| 換站軌道 | `/sites/` 三站並排、原生捲動；能換站的人才打開左右滑、才載旁邊兩站；換站不加瀏覽紀錄；開了 App 就鎖住；直接開入口是 DX |
| 進軌道 | 手機直接開首頁（能換站的人）換到 `/sites/`；電腦不換；LF 裡（手機）開三站首頁開 `/sites/` 帶 LF 入口 |
| 預設站卡 | 這台沒有站卡時，用網站寫進 HTML 的預設站卡 |
| 一般開頁 | 經文等待照舊（霧化） |
| 下拉重新整理 | 手機：框裡頁面捲到頂往下拉，只重載框裡那頁 |
| 錯誤 | 全程沒有 JS 錯誤 |

**換站／等待畫面的規則（2026-12-01 Henry 定案，改別的東西不能破壞）**：換站只能「瞬間過去」或「一個等待畫面，好了淡出一次」，不可先亮後暗、圓角變直角、跳好幾次。
- 站卡：每站（DX/YA/SR）一張霧化圖，霧化、壓暗（rgba(9,10,15,.45)）、圓角都畫在圖裡（clc-site-snap.js `paint()`），存在 localStorage `clc_card_<站>`（依寬度各一張）。顯示一律用 clc-site-enter.js 的 `CLCSiteEnter.cover()`：滑動中（clc-sso.js）和新站進來是同一個函式、同一張圖，不另外加暗層或濾鏡。
- 站卡畫法（12/1 回報後修）：照疊放順序畫（負 z-index 的背景／黑色遮罩先畫，不能蓋在內容上，YA 曾整張變黑）；透明度乘外層；mask 做的圓角（SR 圖示）當圓角方形；百分比圓角換成 px；捲動過不存（站卡要是頂端的樣子，否則格子上下跳）；顯示時寬度貼齊、頂端對齊，不拉長高度。首頁穩定後就先存一張。LF 背後的框要等頁面自己的經文等待結束才算好。
- 各站自己負責進站畫面：剛滑過來，或直接開首頁且有站卡，就在第一個畫面貼站卡；全部好了才淡出一次（沒登入時馬上收掉讓登入畫面出來）。登出清掉站卡。
- 換站軌道（2026-12-01 Henry 試過定案，取代「程式跟手指搬頁面」）：`sites/index.html`＋`sites/track.js`。DX／YA／SR 三站首頁 iframe 並排在 scroll-snap 軌道上，左右滑是瀏覽器原生捲動（手機忙也跟手、不會停一半、沒有縫）。不能再用 touchmove＋transform 自己搬頁面。新站還沒好那一格放站卡，好了淡入一次再拿掉站卡。旁邊兩站等手指停、瀏覽器閒才載。框裡的頁面（clc-sso.js `inTrack()`）不裝自己的滑動；待辦項目在軌道裡加 pan-x。
- 進軌道：clc-sso.js 在手機與電腦、最上層首頁確認是 isSuperuser 後記 `clc_track_ok` 並換到 `/sites/?site=`；之後首頁最前面的 `clc-track-go`（DX index.html、_worker.js 注入 YA/SR）直接換過去。直接開的入口是 DX（不回 LF）；LF 裡（lf-music.js `trackHref`）帶 `lfhome`。登出清掉記號。電腦使用同一常駐軌道的置中邊緣箭頭與鍵盤，不再重新導頁。
- 網站預設站卡：YA、SR 的站卡由 Superuser 裝置上傳（`/api/site-card`，R2 `site-card/`，最多 6 小時一次），轉送首頁時寫進 HTML（`window.CLC_DEFAULT_CARD`）；這台裝置沒有站卡才用。DX 不上傳。
- LF 框裡還沒載好：不換頁，`lfShellSwap` 在背後另開框載新站，舊框（顯示同一張站卡）蓋到 `lfShellSwapReady` 才淡出。
- 換站蓋板在時頁面自己的經文等待不跳出來；一般開頁的經文等待照舊。框裡換網址一律 location.replace／reload，不改 iframe.src。

測不到、要在手機實機看的：音樂和 Brain Dump 面板的位置與動畫、登入後的 🎵🎙 權限、骨架畫面。新功能加進來時，順手在 regression.js 加一項。
- 進站不等背景影片（2026-12-01 Henry）：站卡只等頁面內容、圖片、App 清單；`#homeAppearanceBackground` 裡的影片和 `data-clc-wait="video"` 不等，影片之後自己出來。最多蓋 6 秒。

- 2026-12-02 Sandbox 安全管理：獨立 /sites/ 外層讀 DX 的休眠／登出設定；LF 外層讀 LF 設定；軌道內與 LF 內各主站不再各自開計時器。同網域 iframe 的使用者操作由外層統計。主站連動登出只導覽外層一次。回歸：閒置到休眠／登出、背景恢復、內層 YA/SR 操作重置計時、SR 手動登出，確認三站不會變成三個 DX。

- 2026-12-02 三站生命週期：固定預載目標，漏載時按需補載；Header 跨站連結交給 track 選站，不替換原 iframe；當前首頁以已確認 Superuser 三態解鎖，權限變化重新判斷；錯站首頁最多自修一次，普通子頁不強制重載；pageshow／回前景重檢。LF 啟動須等角色確認，不能用 clc_track_ok 作權限。另驗快速滑動、Header 選站、角色 pending→superuser→denied、背景返回、下拉重整、子頁返回首頁及 PWA 關閉重開。

- 2026-12-03 DX 入口失效：以 DX Vault 入口身份為必要條件，不允許 YA/SR visitor 或子站登入維持已登出軌道；測試登出世代、舊 iframe 寫回、Welcome 快取轉址防線、休眠後自動登出、前景恢復及 LF/YA/SR 獨立入口。詳見根 README。

- 2026-12-03 皇冠選單：`node tests/assist/header-menu-dismiss.test.cjs`，同頁及 iframe 外部點擊收合，不阻止底層操作，選單內點擊不收合、皇冠可切換、Escape 收合；不新增 overlay。

- 2026-12-04：`node --test tests/assist/track-entry.test.cjs` 驗證軌道入口與部分站登入恢復政策；原本 vault.test.js 的 /sites/?site=sr 預期改為 DX，獨立 /sr/ 不變。實機驗收仍必須執行。

- YA/SR 背景站已確認登出、角色等待/錯誤、同帳號驗證、回 Welcome 不自動重進軌道，使用同一政策；測試 `track-entry.test.cjs`。
- 2026-12-30 候選：手機／電腦一律使用 Shared Engines Site Switch Engine（`shared/site-switch/site-switch.v1.js`），`sites/track.js` 為 DX 授權／路由適配器。LF 使用相同的 `sites/`。舊版 LF frame swap 僅相容舊客戶端，不是正常主站換站路徑。已載入的 iframe 不能重建；驗收 `tests/assist/site-switch.contract.test.cjs` 與 `site-switch.browser.cjs`。
