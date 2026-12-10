# 旅行功能模組 UI 改版實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓攻略、購物、記帳、準備與更多功能頁延伸「溫暖旅誌」設計，保留各模組既有功能並提升掃讀與操作速度。

**Architecture:** 頁面仍由既有 `TripModuleLayout` 提供選取旅程和共用導覽；模組內容沿用目前的 API、狀態與面板，重整可見資訊層級和響應式版面。

**Tech Stack:** Expo SDK 55、React Native 0.83、Expo Router、StyleSheet、現有 Symbols 與 PuppyMascot。

---

### Task 1: 攻略搜尋頁與目的地結果卡

**Files:**
- Modify: `src/app/guide.tsx`
- Reuse: `src/components/TripSearchModal.tsx`
- Reuse: `src/components/TripPlacesPanel.tsx`

- [ ] 將目前旅程目的地和搜尋主題置於首屏，按「類型 → 關鍵字 → 篩選 → 結果」排列搜尋控件。
- [ ] 精簡搜尋結果卡的資訊順序：名稱／收藏、縮圖／地點、可用營業與費用資料、地圖／官方資訊／排入行程動作。
- [ ] 依資料是否存在呈現營業時間、費用與圖片；不得在 UI 以佔位內容冒充真實資料。
- [ ] 保留目前目的地搜尋、類別和篩選語意、收藏、手動新增、排入日期、錯誤重試與載入狀態。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 2: 購物清單與匯率控制

**Files:**
- Modify: `src/app/shopping.tsx`
- Reuse: `lib/exchange-rates.ts`
- Reuse: `lib/shopping-api.ts`

- [ ] 讓清單進度、已購／待購狀態、總金額和幣別成為清單上方摘要；匯率更新與設定置於明確的次要區。
- [ ] 統一商品列的勾選、名稱、價格、數量增減、收藏與更多選單位置，避免不同商品列換行時操作錯位。
- [ ] 保留新增、搜尋、篩選、幣別選擇、匯率手動設定、重新讀取、資料交換、清單勾選與數量更新。
- [ ] 載入錯誤和空清單狀態提供清楚下一步；不把紅色技術錯誤直接當作唯一提示。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 3: 旅費記帳與交易明細

**Files:**
- Modify: `src/app/journal.tsx`
- Modify: `src/components/trip-detail/ExpensesPanel.tsx`
- Modify: `src/components/BudgetDashboard.tsx`
- Modify: `src/components/ExpenseList.tsx`
- Modify: `src/components/SettlementCard.tsx`

- [ ] 移除重複說明，建立「旅程支出摘要 → 快速記帳 → 最近交易／全部明細 → 分帳結算」的閱讀順序。
- [ ] 讓金額、幣別、日期、分類、店家、付款方式、備註與新增動作清楚成組；保留現有小計、匯率、回饋、會員分攤和結算計算。
- [ ] 記帳、明細、帳戶與行事曆分頁保持明確，未選取分頁仍具足夠對比。
- [ ] 保留編輯、刪除確認、收據辨識、依會員過濾和結算功能。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 4: 準備、打包清單與進度

**Files:**
- Modify: `src/app/preparation.tsx`
- Modify: `src/components/PackingPanel.tsx`
- Modify: `src/components/trip-detail/TripPreparationOverview.tsx`
- Modify: `src/components/trip-detail/TripGettingStarted.tsx`

- [ ] 先顯示整體完成項目與爪印進度，再顯示待辦／行李／常用清單切換和分類清單。
- [ ] 讓分類的完成比例、展開狀態與單項勾選易辨認；搜尋、全選、新增、數量與模板選擇放在穩定位置。
- [ ] 保留共用清單同步、旅伴資料、模板產生、自訂項目、離線操作和刪除復原行為。
- [ ] 以小狗訊息傳達陪伴和進度，但保留數字與文字狀態，不能只靠圖像判斷完成與否。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 5: 更多與探索入口

**Files:**
- Modify: `src/app/more.tsx`
- Modify: `src/app/explore.tsx`
- Reuse: `src/components/OfflineSyncBanner.tsx`
- Reuse: `src/components/UserProfileModal.tsx`
- Reuse: `src/components/ShareTripModal.tsx`

- [ ] 依個人資料、旅程協作、離線同步和偏好等群組整理更多頁；保留所有目前可用入口。
- [ ] 狀態型元件的狀態、重試與衝突處理用清楚文案、圖示和動作呈現；避免說明文字重複描述頁面本身。
- [ ] Explore 頁保留既有目的地／靈感流程，使用統一標題、搜尋、分類與結果元件樣式。
- [ ] 檢查手機、桌面和小狗素材尺寸；執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 6: 功能模組視覺檢查

**Files:**
- Review: `src/app/guide.tsx`
- Review: `src/app/shopping.tsx`
- Review: `src/app/journal.tsx`
- Review: `src/app/preparation.tsx`
- Review: `src/app/more.tsx`
- Review: `src/app/explore.tsx`

- [ ] 使用既有測試旅程查看無資料、一般資料、長名稱、長清單、搜尋結果、空結果、離線和載入錯誤狀態。
- [ ] 分別檢查窄手機、一般手機、平板和桌面；確認所有控制可操作，文案不截斷，導覽不蓋住最後一列。
- [ ] 執行 `npm.cmd run type-check`、`npm.cmd run build` 與 `git diff --check`；執行 build 前確認 `.expo`、`dist` 內的本機輸出可重建。

---

## 完成本計畫的條件

- 五個模組頁與 Explore 採用一致的暖紙色、小狗品牌、文字層級與操作樣式。
- 搜尋結果、交易、購物品項、待辦和打包項目一眼能辨認狀態和下一步。
- 所有既有功能與資料行為保留；手機和桌面均可操作。
- 型別檢查、建置與差異空白檢查通過；使用者自行 commit、push 和部署。
