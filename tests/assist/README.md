# 小助理鈕＋LF 外殼回歸檢查

**每次改到小助理鈕、音樂、Brain Dump、LF 外殼（lf-music.js、lf-dump.js、lf-back.js、assist-bubble、clc-sso、verse-wait、site-header）合併前都要跑一次，全部通過才合併。**

```
# clc-dx04 和 LinFamily 放在同一層（或用 LF_DIR 指定 LinFamily 的位置）
node tests/assist/regression.js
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
| 錯誤 | 全程沒有 JS 錯誤 |

測不到、要在手機實機看的：音樂和 Brain Dump 面板的位置與動畫、登入後的 🎵🎙 權限、骨架畫面。新功能加進來時，順手在 regression.js 加一項。
