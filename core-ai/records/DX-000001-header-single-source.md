---
id: DX-000001
type: reminder
title: DX 首頁 Header 併入共用 site-header（下次大改 DX 時問 Darren）
keywords: [header, site-header, logo-badge, theme-color, 標題列, 皇冠, 共用元件]
paths: [header.js, shared/header/site-header.v1.js, index.html, open.html]
status: active
superseded_by: ""
last_verified: 2026-12-07
guard: tests/home/header-invariants.test.cjs
---
## 規則（一句話）
下次進 DX repo 要做大的變動（改 Header、登入、換站、共用檔）時，**先問 Darren：要不要把 DX 首頁的 `header.js` 併入共用的 `shared/header/site-header.v1.js`，讓 DX、YA、SR、Hymn 的 Header 只剩一份程式。** Darren 說要，才動手；說不要，把這筆標為 retired 並寫原因。

## 為什麼
YA、SR、Hymn 已共用 `site-header.v1.js`，但 DX 首頁有自己獨立的 `header.js`（約 680 行，大部分是複製的），LF 也有一份。每次改 Header 要改兩份以上，漏改就變成「YA、SR 對、DX 歪」。Darren 要的是「聯動以後，有錯改一支程式就全對」。

## 上次怎麼壞的（2026-12-07）
- 為了標題列和標籤同色（theme-color #007E8A）的問題，先改了 YA、SR 的共用 Header（加上緣邊），DX 沒有同步，三站對不齊，多了一條縫（PR #102，後由 #103 還原）。
- 真正原因：DX 的 manifest／meta theme-color 是青色，與 Logo 標籤同色，從 DX 進時連成一塊；改成 Header 底色 #090A0F（PR #106），且在 `header.js` 與共用檔兩處各加一次。

## 歷史
- 2026-12-07：Darren 要求記下，下次大改 DX 時觸發詢問（本筆）。已有守門測試 `tests/home/header-invariants.test.cjs` 鎖住：Logo 標籤貼齊上緣、不得在特定模式位移、theme-color 為 Header 底色、複製連結用原始網址。
