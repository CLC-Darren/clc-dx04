# 小助理鈕＋LF 外殼回歸檢查

**每次改到小助理鈕、音樂、Brain Dump、LF 外殼（lf-music.js、lf-dump.js、lf-back.js、assist-bubble、clc-sso、verse-wait、site-header）合併前都要跑一次，全部通過才合併。**

```
# clc-dx04 和 LinFamily 放在同一層（或用 LF_DIR 指定 LinFamily 的位置）
node tests/assist/regression.js
node tests/assist/manifest-scope.test.mjs   # LF App 範圍只管 /lf/（不可蓋到 DX）
node tests/assist/site-card.test.mjs        # 網站預設站卡上傳只收 Superuser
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
| LF 框裡預載＋滑真的頁面 | 背後兩站全尺寸藏著、不加瀏覽紀錄；拖的是真的頁面、放手換過去、沒有站卡；返回直接換回背後的上一站；關框一起清掉 |
| 直接開 DX 預先轉譯 | 首頁閒下來後加 Speculation Rules，預先轉譯左右兩站首頁（測試環境開著 DevTools 不會真的轉譯） |
| 預設站卡 | 這台沒有站卡時，用網站寫進 HTML 的預設站卡 |
| 一般開頁 | 經文等待照舊（霧化） |
| 下拉重新整理 | 手機：框裡頁面捲到頂往下拉，只重載框裡那頁 |
| 錯誤 | 全程沒有 JS 錯誤 |

**換站／等待畫面的規則（2026-12-01 Henry 定案，改別的東西不能破壞）**：換站只能「瞬間過去」或「一個等待畫面，好了淡出一次」，不可先亮後暗、圓角變直角、跳好幾次。
- 站卡：每站（DX/YA/SR）一張霧化圖，霧化、壓暗（rgba(9,10,15,.45)）、圓角都畫在圖裡（clc-site-snap.js `paint()`），存在 localStorage `clc_card_<站>`（依寬度各一張）。顯示一律用 clc-site-enter.js 的 `CLCSiteEnter.cover()`：滑動中（clc-sso.js）和新站進來是同一個函式、同一張圖，不另外加暗層或濾鏡。
- 站卡畫法（12/1 回報後修）：照疊放順序畫（負 z-index 的背景／黑色遮罩先畫，不能蓋在內容上，YA 曾整張變黑）；透明度乘外層；mask 做的圓角（SR 圖示）當圓角方形；百分比圓角換成 px；捲動過不存（站卡要是頂端的樣子，否則格子上下跳）；顯示時寬度貼齊、頂端對齊，不拉長高度。首頁穩定後就先存一張。LF 背後的框要等頁面自己的經文等待結束才算好。
- 各站自己負責進站畫面：剛滑過來，或直接開首頁且有站卡，就在第一個畫面貼站卡；全部好了才淡出一次（沒登入時馬上收掉讓登入畫面出來）。登出清掉站卡。
- LF 框裡預載（2026-12-01 Henry 選定）：首頁閒下來後 clc-sso.js 呼叫 `lfShellPreload`，外殼在背後把左右兩站首頁載好（框保持全尺寸、visibility:hidden、移到畫面外，不可 display:none；建立時就設 src，不加瀏覽紀錄；省數據模式不預載；背景影片收到 `clc-shell-visibility` 暫停）。載好了（`lfShellReady`）滑動就用 `lfShellDrag` 拖真的頁面，不畫站卡；換過去後舊站留在背後，返回鍵直接換回。
- 直接開（不在 LF 框）：首頁閒下來後 clc-sso.js 加 Speculation Rules，請 Chrome 在背後預先轉譯左右兩站首頁，滑過去瞬間到；沒轉譯好就照常換頁＋站卡。
- 網站預設站卡：YA、SR 的站卡由 Superuser 裝置上傳（`/api/site-card`，R2 `site-card/`，最多 6 小時一次），轉送首頁時寫進 HTML（`window.CLC_DEFAULT_CARD`）；這台裝置沒有站卡才用。DX 不上傳。
- LF 框裡還沒載好：不換頁，`lfShellSwap` 在背後另開框載新站，舊框（顯示同一張站卡）蓋到 `lfShellSwapReady` 才淡出。
- 換站蓋板在時頁面自己的經文等待不跳出來；一般開頁的經文等待照舊。框裡換網址一律 location.replace／reload，不改 iframe.src。

測不到、要在手機實機看的：音樂和 Brain Dump 面板的位置與動畫、登入後的 🎵🎙 權限、骨架畫面。新功能加進來時，順手在 regression.js 加一項。
