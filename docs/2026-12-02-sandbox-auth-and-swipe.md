# 四站入口 Sandbox、主站與獨立 App｜架構確認與滑動異常紀錄

> 新增：2026-12-02（台北時間）  
> 性質：使用者確認的架構補充規格＋當日故障調查紀錄。僅新增文件，保留既有 [登入架構與權限流程](login-architecture.md) 與開發準則。此文件區分「應有規則」及「尚待驗證的現況」，不代表程式已修正。  
> 適用：LF（LinFamily）、DX（DX04）、YA、SR；供後續工程師及 AI 接手。GitHub 可直接渲染下方 Mermaid 圖。

## 1. 核心規則：主站與 App 是不同概念

**四大主站是入口 Sandbox 內的平行成員，不是一般父子 App。** 入口決定 Session 的範圍及唯一主站登入來源。各站仍保有自己的 Firebase 專案及授權判斷。登入身份不等於授予權限。

```mermaid
flowchart TB
  subgraph L["LF Sandbox（獨立 Session）"]
    direction TB
    LE["唯一登入入口：LF"]
    LE --> L1["LF"]
    LE --> L2["DX"]
    LE --> L3["YA"]
    LE --> L4["SR"]
    L1 & L2 & L3 & L4 --> LO["任一主站登出 → 本 Sandbox 四站全部登出"]
  end
  subgraph D["DX Sandbox（獨立 Session）"]
    direction TB
    DE["唯一登入入口：DX"]
    DE --> D1["DX"]
    DE --> D2["YA"]
    DE --> D3["SR"]
    D1 & D2 & D3 --> DO["任一主站登出 → 本 Sandbox 三站全部登出"]
  end
  L -. "登入與登出互不影響" .- D
  classDef entry fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
  classDef out fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  class LE,DE entry
  class LO,DO out
```

| 使用者入口 | 唯一主站登入來源 | 主站連動範圍 |
| --- | --- | --- |
| LF | LF | LF、DX、YA、SR |
| DX | DX | DX、YA、SR |
| YA | YA | YA |
| SR | SR | SR |

- LF 的 Superuser 登入後，應同步建立該 LF Sandbox 中 DX、YA、SR 的登入；一般 Family Member 不具備其他主站權限，不應同步登入。
- DX 入口的合資格 Superuser 登入後，同步 YA、SR，但不登入 LF。
- 在同一 Sandbox 內，任一主站登出（包含真正的閒置／強制登出）時，該 Sandbox 內所有主站一起登出；不得清掉其他入口的主站登入。
- 同一入口的 Session 可由既有 Vault 設計跨同入口視窗恢復；不同入口仍須隔離。直接開 DX 是 DX Sandbox，而從 LF 框內開 DX 是 LF Sandbox；不可只依當前 pathname 判斷。
- 在 LF Sandbox 的 DX/YA/SR 不應提供繞過 LF 而建立主站登入的獨立途徑；同理 DX Sandbox 內 YA/SR 的主站登入應由 DX 發起。需要登入時導回入口，不能把 URL 或快取標記當作權限。
- 各主站真正授權仍由其自身驗證，不得用網址、滑動快取、前端旗標代替 Firebase/後端安全規則。

## 2. 獨立 App：主站以下的登入關係

```mermaid
flowchart TB
  S["所在主站（LF / DX / YA / SR）"]
  S -->|"已整合才可承接登入"| A["內部 App"]
  S -->|"已整合才可承接登入"| B["跨主站重複登錄的 App"]
  S -->|"依外部服務支援與授權"| C["外部 App"]
  A --> O["App 自己管理登入 / 登出"]
  B --> O
  C --> O
  O --> N["App 登出不得向上登出主站或其他主站"]
  classDef good fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef stop fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  class S good
  class N stop
```

App 可出現在多個主站，可有獨立帳號與登入生命週期。與主站有整合時，可承接主站身份；不整合時維持自己的登入。App 自己登出不得觸發主站連動登出。主站登出對已整合 App 的下行清理與外部 App 合作限制，參照既有文件第 4、7 節；不得以「同網域」一概推論所有獨立 App 都屬於同一主站 Sandbox。現有文件的同網域全域清除敘述與 App 自主管理、跨入口隔離可能有衝突，清除範圍與實作須另行確認，不能在本次調查擅自改寫或擴大。

## 3. 2026-12-02 異常背景與重現紀錄

前一日（12/01）採用 `/sites/` 原生 scroll-snap 三站框架，循環 DX → YA → SR；LF 外殼保留音樂、Home、Loading 等既有行為。12/02 引入入口 Vault/Sandbox（DX commit [56c72ef](https://github.com/CLC-Darren/clc-dx04/commit/56c72efbc96ce812eab14ac454d82aa3ca6cf5f3)，LF commit [1cb5caf](https://github.com/DX04L/LinFamily/commit/1cb5caf680e535e1548821e5da78ff7031c407c8)）。這是時間上的關聯，尚不能認定為回歸原因。

使用者實測：
1. 直接 DX 入口，三站滑動正常；從 LF 內原本的 DX 圖示開啟，有時不能滑。
2. LF Superuser 登出 → 一般家庭/測試帳號登入 → 登出 → 切回 Superuser → 開 DX，重現無法滑動。
3. 直接開啟指定 `/sites/` 的測試連結，可以進 DX 並恢復滑動。
4. 重要補充：測試連結開啟時 LF 未登入；使用者在 DX 登入 Superuser 後可滑動，按貓咪 Home 回 LF 仍是未登入。這不證明 LF→DX 的同步成功；若實際入口為 LF，則與「僅入口可登入主站」規則不一致。
5. 測試連結沒有登入憑證或權限資料，只指定框架與入口。不要將它當成正常登入入口或修正方案。

[診斷連結（僅供受控測試）](https://clc-dx04.pages.dev/lf/?app=https%3A%2F%2Fclc-dx04.pages.dev%2Fsites%2F%3Fsite%3Ddx%26lfhome%3Dhttps%253A%252F%252Fclc-dx04.pages.dev%252Flf%252F)

## 4. 兩道關卡與故障假說

```mermaid
flowchart TD
  A["LF 已登入 Superuser，點原本 DX 圖示"] --> B{"LF trackHref：舊 clc_track_ok = 1？"}
  B -- 否 --> C["普通 DX 首頁 iframe"]
  C --> D["preloadNow 只允許 top-level 自動進軌道"]
  D --> E["可能已有皇冠，仍不能左右滑"]
  B -- 是 --> F["進入 /sites/"]
  T["測試連結：直接指定 /sites/，不附任何憑證"] --> F
  F --> G{"內層 DX 實際 isSuperuser？"}
  G -- 否 --> H["滑動鎖住：查 SSO / Vault / 入口"]
  G -- 是 --> I["滑動啟用，寫入 clc_track_ok"]
  classDef bad fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  classDef good fill:#dcfce7,stroke:#16a34a,color:#14532d
  class E,H bad
  class I good
```

已讀到的程式事實（2026-12-02）：
- LF [index.html](https://github.com/DX04L/LinFamily/blob/main/index.html#L543-L630)：一般帳號 `blockShare()`；Superuser `shareLogin()`；角色顯示與下層非同步登入不是同一步。
- LF [js/lf-music.js](https://github.com/DX04L/LinFamily/blob/main/js/lf-music.js#L257-L268)：手機 `trackHref()` 依賴全網域 `clc_track_ok`，未通過便直接開普通首頁。
- DX [clc-sso.js](../clc-sso.js#L562-L574)：`preloadNow()` 確認 Superuser 後只允許頂層視窗自動進軌道，LF iframe 無法自行補進；`logoutAll()` 清掉全域滑動記號。
- DX [sites/track.js](../sites/track.js#L46-L60)：檢查當前內層站的 `isSuperuser`，成功才啟用滑動、寫入記號、預載其他站。現有 `allowed` 是一次性解鎖旗標，後續角色變化也應納入回歸測試。
- DX [shared/auth/vault.v1.js](../shared/auth/vault.v1.js)：依入口存取 Vault；[clc-sso.js](../clc-sso.js#L287-L330) 的同步、舊 IndexedDB/localStorage 查詢及入口隔離仍需檢查。
- 現有 [Vault 測試](../tests/assist/vault.test.js) 偏重獨立分頁，尚未涵蓋 LF shell → sites → DX 雙層 iframe、跨帳號角色切換的完整登入滑動流程。

尚未證實：故障當下 DX 是否有皇冠、內層是否為 /sites/、三站實際登入 email 是否一致、DX 單獨登入時辨識的真正入口、舊的禁止同步狀態是否殘留。因此不可直接認定單一根因。

## 5. 下一步：最短手機驗證（先不改程式）

使用同一手機、同一瀏覽器或 PWA 環境，全程不點診斷連結，不在 DX/YA/SR 另按登入：
1. LF 登出，登入一般 Family Member，再登出。
2. 從 LF 登入 Superuser；確認 LF 有皇冠。等現有登入等待畫面結束。
3. 點 LF 原本的 DX App 圖示，記錄 **DX 是否有皇冠、是否能左右滑**。若有皇冠，可用既有站台選單檢查 YA/SR 的皇冠（不要登出或補登入）。
4. 若無法滑，先記錄上述結果，再按診斷連結。記錄是否直接已有皇冠、是否要手動登入，以及滑動是否恢復。

| 測試結果 | 優先調查方向 |
| --- | --- |
| DX 有皇冠但無法滑 | LF 入口路由、滑動記號、軌道啟用 |
| DX 無皇冠 | LF→DX 的 SSO / Vault / 帳號切換 |
| 診斷連結不用重新登入即可滑 | 入口路由或初始化時序 |
| 診斷連結必須在 DX 登入才可滑 | SSO 未完整建立；另外查是否違反唯一入口登入規則 |

後續整合驗收：LF 四站連動登出、DX 三站連動登出、不同 Sandbox 相互隔離、一般家庭帳號不獲得跨站權限、獨立 App 登出不影響主站、非入口主站不能自行登入繞過入口、切換帳號後不殘留舊身份或滑動權限；手機原生滑動、返回 Home、Loading、音樂與桌面行為保持正常。

## 6. 修改邊界

本次只建立文件，不改程式。先根據測試確認是路由／權限同步／兩者同時發生，再討論最小修正。不能為修滑動而放寬登入權限、把各 Sandbox 合併、讓 App 登出向上傳播、重寫原生 scroll-snap 或破壞既有 Loading、預載、音樂外殼。若舊文件或實作與本次確認規則有出入，先列出差異再由使用者確認修正方式。


## 7. 2026-12-02｜重現結果與最小修正（實機驗收待回報）

使用者按第 5 節測試：LF 一般帳號切回 Superuser 後，DX 有皇冠且可滑動（未使用診斷連結、未另登入 DX）。其後在同一 LF Sandbox 滑到 YA、SR，兩站都有皇冠；SR 登出後正常回到未登入 LF。LF 重新登入 Superuser、點原本 DX 圖示，DX **有皇冠但不能滑動**（未重新整理、未另登入）。此重現將優先修正範圍縮到滑動框架啟用；故障當下的 clc_track_ok 與 iframe URL 未直接讀取，不能宣稱已實機證明唯一根因。

使用者同意後，LF commit [7103264](https://github.com/DX04L/LinFamily/commit/710326440b59ef646496069894112648f9e9ab31) 將 `js/lf-music.js` 的 `trackHref()` 改為以 LF 當下已確認的 `window.isSuperuser === true` 決定手機三站首頁是否進 /sites/，不再依賴全域歷史記號；`index.html` 同步更新 script 版本。DX 內層站台仍須獨立驗證 Superuser 才解鎖原生滑動。未修改 Vault、SSO、Firebase、Loading、原生滑動框架、音樂與 Home；也未修正診斷深連結可能繞過唯一登入入口的另案。

修正後最優先實機驗收：更新到新部署版本，從 LF Superuser 進 DX → 滑到 SR 並登出 → 從 LF 重新登入 → 原本 DX 圖示 → 確認有皇冠且可以滑動，再確認 YA/SR 皇冠。另驗一般帳號、桌面及已在 /sites/ 的重整還原；早期載入尚未確認 LF 角色的普通首頁深連結不使用舊記號，必要時另查初始化時序。尚未完成實機驗收。


## 8. 2026-12-02 18:45｜使用者實機驗收

使用者回報：「新版 SR 連動登出及 LF 重新登入測試結果：有皇冠，可以滑動」。原本可重現的 SR 連動登出 → LF 重新登入 → DX 有皇冠但無法滑動，在修正 commit 7103264 後，本輪實機驗收通過。支持滑動入口依賴舊記號的故障診斷；本項修正結案，不再擴大修改 Sandbox、Vault、SSO 或原生滑動軌道。

驗收範圍限本次使用者回報的重現流程；完整跨入口隔離、一般帳號回歸及診斷深連結可能繞過唯一登入入口的另案，仍不視為已驗證或已修正。


## 9. 2026-12-02｜獨立 DX 滑動異常與 Sandbox 外層管理

另案：使用者提供手機畫面，左右相鄰站卡均顯示 DX 真實內容；LF 入口內的三站正常，獨立 DX 再進入後也恢復。讀碼確認原本每個主站 iframe 各自執行 installSecurity()，休眠與登出可直接將該 iframe 導回入口，因而存在把 YA／SR 容器變成 DX 的風險。未取得異常當下 URL 或計時紀錄，不能確認實際觸發源。

使用者確認規格：入口 DX 的 Sandbox 由 DX 外層負責活動時間、休眠、自動及連動登出；入口 LF 則由 LF 外層負責，內層主站不得自行返回入口。保留各入口原本設定與主站權限，不修改 App 自主登出規則。

本次修改：/sites/ 載入同一份 SSO（外層才啟動安全計時器，軌道不執行站台登入）；外層監聽同網域 iframe 的真實操作；內層主站 returnToLogin 交由同入口外層一次導覽；LF 休眠通知外殼收起；不更動原生 scroll-snap、站卡、Loading。電腦版站卡尺寸問題另案保留。實機驗收待回報。


## 10. 2026-12-02｜三站生命週期管理（第 1–3 階段）

使用者回報 LF 內曾出現 YA 首頁但不能滑，關閉 PWA 後正常回 LF，重新開 DX 可滑。故障當下未取得實際 URL、權限或容器快照，仍不認定唯一根因。審查確認：預載延遲讀取可變 cur 會漏載第三站（已用純邏輯重現）；Header 直接跨站連結可能覆蓋原站容器；allowed 只解鎖一次；LF 啟動角色與恢復頁面時序可能讓普通首頁繞過軌道。

1. 固定預載目標，滑到尚未建立站台立即補載；不改原生 scroll-snap。
2. 軌道內 Header 選單由 track 管理，選目的站自己的 iframe，保留一般 Logo 回首頁與電腦版既有方式。
3. 當前站已確認 Superuser 才允許滑動，pending／denied 不授權；入口限制 DX／LF；回前景／pageshow 檢查正確首頁，錯站最多修復一次，保留子頁及 App，避免循環轉址；高度 resize 不重設滑動。提供 CLCTrack.status() 唯讀診斷；LF 外殼角色等待／恢復另由 LF repo 實作。保留 Sandbox 休眠、Vault、登入憑證、Loading、音樂與站卡行為。第四階段電腦站卡未改。

本次以程式邏輯與語法測試為主，未完成真正手機 PWA／Firebase 整合回歸。部署後須由原始 LF/DX PWA 入口驗收，不用診斷深連結繞過入口。

補充防線：Header 重畫不會重設已確認角色；主站自動進軌道前等待既有 SSO 同步完成，再重新驗證角色、入口及首頁；早期快取記號須搭配當前入口的 DX 登入資料存在才可快速進軌道，不能單靠其他入口留下的歷史記號。實際滑動仍需要內層角色確認。


## 11. 2026-12-03｜DX 入口失效退出軌道與登出鎖

### DX 入口失效與 Welcome（2026-12-03，必須遵守）

- 使用者回報：DX PWA 留在 YA 公開頁，YA 已登出；在 YA 重新登入也不能正常滑動。這不是 visitor 功能的錯誤，也不能靠子站登入帶動 DX。根因層級：軌道原本只檢查當前站的角色，沒有把 DX 入口登入失效當作退出整個 Sandbox 的條件；休眠／重新導覽還可能刷新閒置時間。故障當下未讀取實機事件，不能認定唯一觸發源。
- **入口有效才可使用其 Sandbox。** DX 入口只由 DX Welcome 發起主站登入；YA/SR 在 DX Sandbox 不能補登入 DX，主站登入按鈕導回入口。獨立 YA/SR visitor 與會員功能照舊；不將普通嵌入 App 的登入視為主站登入。LF 入口規則不變。
- DX 的自動／手動／連動登出：先設入口登出鎖與世代，封鎖舊 iframe 寫回登入，再清 Vault、通知同入口、由最外層 replace 到 `/?welcome=1`；快取快速轉址不得跳過 Welcome。舊頁即使暫停、錯過 storage 事件、重新整理或從背景恢復，只要 DX 入口失效，軌道必須退出，不能停留 YA/SR visitor。只有入口明確 Google popup 成功且驗權後才解除鎖。
- 原生滑動／子頁恢復必須同時確認 DX 入口與當前站；不能用 URL、皇冠快取、YA/SR 自行登入、clc_track_ok 取代 DX 登入。僅休眠保留登入，回 `/?sleep=1` 等使用者點擊；重新導覽、預載、頁面恢復不重置 idle；第一個操作先判斷是否已逾登出時間。安全設定讀取失敗保留最近有效設定。
- 驗收：從獨立 DX 登入→滑到 YA/SR 公開首頁或子頁→超過設定的登出時間（含先休眠及背景恢復）→回 DX Welcome，點擊才開 Google popup→DX/YA/SR 同步後正常滑動。另驗 SR 手動登出、兩個 DX 視窗、舊 iframe 延遲寫入、返回鍵／重整、LF Sandbox 不受影響、獨立 YA/SR 訪客與會員仍可使用。完整實機／Firebase 驗收不得以模擬測試代替。
