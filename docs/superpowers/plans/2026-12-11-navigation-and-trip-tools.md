# 主要導覽與旅程工具實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓底列以票券和常用旅程工具為入口，同時保留購物清單及旅程管理。

**Architecture:** 透過共用 `AppBottomNavigation` 更換固定頁籤順序，使用 `TripModuleLayout` 的目前旅程資料新增票券與旅程工具頁。舊購物與首頁路由保留，從「更多」連入，票券、地圖、常用資訊和旅途模式沿用現有元件及 API。

**Tech Stack:** Expo SDK 55、Expo Router、React Native、TypeScript、Supabase 現有行程資料 hooks。

---

### Task 1: 新增票券與旅程工具底列入口

**Files:**
- Modify: `src/components/AppBottomNavigation.tsx`
- Modify: `src/components/TripModuleLayout.tsx`
- Create: `src/app/tickets.tsx`
- Create: `src/app/travel-tools.tsx`

- [x] **Step 1: 擴充導覽 destination 型別與項目**

將目的地依序設定為 `trip`、`tickets`、`journal`、`preparation`、`guide`、`travelTools`、`more`。使用「行程、票券、記帳、準備、攻略、工具、更多」作為顯示文字；保留首頁路由 `/`，不再將首頁放在底列。`tickets` 指向 `/tickets`，`travelTools` 指向 `/travel-tools`，原有購物 destination 不列入底列。

- [x] **Step 2: 放寬模組頁的 active destination 型別並保留旅程參數**

讓 `TripModuleLayout` 支援 `tickets` 與 `travelTools` 作為 active destination。共用導航仍傳入目前 `selectedTripId`；票券與工具頁均由 `TripModuleLayout` 提供目前旅程。

- [x] **Step 3: 建立票券頁並重用 VouchersPanel**

在 `src/app/tickets.tsx` 建立 `TripModuleLayout active="tickets"` 頁面，標題使用「預約與票券」。傳入 `context.data.vouchers`、`context.data.items`、`context.data.userId`、`context.trip.timezone`，更新後呼叫 `context.data.reload`。不新增資料 API。

- [x] **Step 4: 建立旅程工具頁**

在 `src/app/travel-tools.tsx` 建立 `TripModuleLayout active="travelTools"` 頁面。頁面先顯示 `TripInfoShortcuts`，再提供目前旅程的日期選擇列、可收合 `TripMap`、`NextStopMode` 與前往 `/tickets?tripId=<目前旅程>` 的票券入口。初始日期採用今天對應的旅程日；若今天不在旅程日期內，採用第 1 天。使用 `loadThemeMode` 與現有主題元件。

- [x] **Step 5: 完成票券查看互動**

工具頁的 `NextStopMode` 票券按鈕應使用 `VoucherPreviewModal` 顯示票券，`TripMap` 保留既有地圖標記互動。日期列切換時同步更新地圖與旅途模式使用的日序。

### Task 2: 把舊功能放入「更多」

**Files:**
- Modify: `src/app/more.tsx`

- [x] **Step 1: 新增旅程管理與購物清單入口**

使用 Expo Router 在現有個人資料、共享旅程與同步卡片前加入兩個入口：「旅程管理」導向 `/`；「購物清單」導向 `/shopping?tripId=<目前旅程>`。使用與更多頁一致的卡片樣式和 icon。

- [x] **Step 2: 確保路由入口不覆蓋原功能**

`src/app/index.tsx` 與 `src/app/shopping.tsx` 保持為原本的旅程管理及購物清單頁，不更動資料保存邏輯。

### Task 3: 靜態檢查與提交

**Files:**
- Verify: `src/components/AppBottomNavigation.tsx`, `src/components/TripModuleLayout.tsx`, `src/app/tickets.tsx`, `src/app/travel-tools.tsx`, `src/app/more.tsx`

- [x] **Step 1: 執行 TypeScript 型別檢查**

Run: `npm.cmd run type-check`
Expected: exit code 0，沒有 TypeScript 錯誤。

- [x] **Step 2: 檢查 diff 格式與變更範圍**

Run: `git diff --check`
Expected: exit code 0，沒有空白字元錯誤；人工確認只有導覽、票券、工具和更多頁相關檔案變更。

- [ ] **Step 3: 提交並推送**

使用中文提交訊息 `整理底部導覽與旅程工具`，推送至 `origin main`，讓 Vercel 依既有分支連線部署。
