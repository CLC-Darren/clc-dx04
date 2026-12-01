# 小助理鈕＋LF 外殼回歸檢查

**每次改到小助理鈕、音樂、Brain Dump、LF 外殼（lf-music.js、lf-dump.js、lf-back.js、assist-bubble、clc-sso、verse-wait、site-header）合併前都要跑一次，全部通過才合併。**

```
# clc-dx04 和 LinFamily 放在同一層（或用 LF_DIR 指定 LinFamily 的位置）
node tests/assist/regression.js
node tests/assist/manifest-scope.test.mjs   # LF App 範圍只管 /lf/（不可蓋到 DX）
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
| 直接開換站 | 第一個畫面就有霧化圖＋暗層；蓋板在時不跳第二層等待；好了全部收掉 |
| LF 框裡換站 | 舊框蓋到新站好了才淡出、全程沒有空白；返回回上一站 |
| 一般開頁 | 經文等待照舊（霧化） |
| 下拉重新整理 | 手機：框裡頁面捲到頂往下拉，只重載框裡那頁 |
| 錯誤 | 全程沒有 JS 錯誤 |

**換站／等待畫面的規則（2026-12-01 Henry 定案，改別的東西不能破壞）**：滑動 → 快照＋霧化＋經文等待 → 新站全部好（含背景影片開始播）才淡出一次，中間不換層、不閃。LF 框裡：不換頁，`lfShellSwap` 在背後另開框載新站，舊框（霧化快照）蓋到 `lfShellSwapReady` 才淡出。直接開：舊頁把霧化小圖片（clc-site-snap.js `paint()`）帶給新頁，新頁第一個畫面就貼上。換站蓋板在時頁面自己的經文等待不跳出來；一般開頁的經文等待照舊。框裡換網址一律 location.replace／reload，不改 iframe.src。

測不到、要在手機實機看的：音樂和 Brain Dump 面板的位置與動畫、登入後的 🎵🎙 權限、骨架畫面。新功能加進來時，順手在 regression.js 加一項。
