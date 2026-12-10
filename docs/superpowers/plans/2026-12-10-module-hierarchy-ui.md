# 旅行模組資訊層級整理實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 整理旅行 App 各模組的資訊優先順序，修正假入口與攻略分類錯配。

**Architecture:** 沿用既有 Expo Router 頁面、資料 hooks 和元件；以頁面內局部狀態調整顯示層級，不改資料模型或後端。行程頁把時間軸提前，攻略搜尋依分類與 intent 收窄結果，購物、記帳、準備模組將次要工具與無效分頁收斂。

**Tech Stack:** Expo SDK 55、React Native 0.83、Expo Router、TypeScript。

---

### Task 1: 行程時間軸優先

**Files:** `src/app/trips/[id].tsx`, `src/components/trip-detail/TimelinePanel.tsx`, `src/components/trip-detail/TripTravelInfoCards.tsx`

- [x] 地圖預設收合，沿用既有地圖切換狀態。
- [x] 將時間軸放到地圖下方的版面干擾之前，避免每日行程被推到頁面下方。
- [x] 保留航班、住宿、票券與參考資料捷徑，並把地圖入口收在行程下方。

### Task 2: 攻略分類與搜尋結果

**Files:** `src/app/guide.tsx`, `lib/global-recommendations.ts`（只有在現有搜尋 API 可支援精確分類時才改）

- [x] 修正逛街、交通分類共用景點推薦造成的結果錯配。
- [x] 搜尋結果必須符合目的地與關鍵字 intent，不以寬泛店家類型放行火鍋／燒肉結果。
- [x] 保留收藏、地圖、官方資訊與排入行程操作。

### Task 3: 購物、記帳與準備版面

**Files:** `src/app/shopping.tsx`, `src/app/journal.tsx`, `src/app/preparation.tsx`, `src/components/PackingPanel.tsx`

- [x] 將購物清單置於匯率工具之前；匯率工具可收合且原操作仍可用。
- [x] 移除記帳頁沒有切換資料的分頁和重複新增按鈕，保留完整交易、預算與分帳內容。
- [x] 移除準備頁只換標題的分頁；以真實打包清單作為主內容，把範本與 AI 建議收進「更多準備工具」。

### Task 4: 更多頁與全站收尾

**Files:** `src/app/more.tsx`, `src/app/index.tsx`, `src/components/TripModuleLayout.tsx`

- [x] 移除所有導回首頁的假按鈕；將個人資料、分享與同步接至既有功能，並將首頁行程管理選項收進選單。
- [x] 保留七個底部入口與小狗主題。
- [x] 執行 TypeScript 檢查、Web export 與 `git diff --check`；未執行測試、未 commit、未 push、未 deploy。

本機 headless Edge 開啟頁面成功；登入送出後顯示連線失敗，因此登入後的資料頁無法完成視覺驗收。
