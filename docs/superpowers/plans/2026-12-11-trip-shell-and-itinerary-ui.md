# 旅程框架與行程介面改版實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立溫暖旅誌的共用視覺基礎，並讓首頁、旅程詳情、航班住宿與每日時間軸形成清楚一致的主流程。

**Architecture:** 保留 Expo Router 與既有資料 hooks，只整理共用 tokens、模組框架、主導覽和既有旅程元件的視覺層級。行程資料仍由原元件和 hooks 提供；桌面與手機只改版面呈現。

**Tech Stack:** Expo SDK 55、React Native 0.83、Expo Router、StyleSheet、現有 Symbols 與 PuppyMascot。

---

### Task 1: 共用色彩、字級、間距與互動 token

**Files:**
- Modify: `lib/theme.ts`
- Modify: `src/global.css`
- Modify: `src/app/+html.tsx`

- [ ] 在 `lib/theme.ts` 增補語意化文字、背景、分隔線、狀態色、字級和間距 token；沿用已部署暖白／陶土棕色，不建立第二套重疊色票。
- [ ] 讓全域 HTML 背景、表單字體和鍵盤焦點環使用同一組語意色與觸控狀態。
- [ ] 在共用元件逐步採用新增 token；保留 `EDITORIAL_COLORS` 和 `EDITORIAL_LAYOUT` 的現有匯出，避免破壞既有 import。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

設計 token 的落點範例：

```ts
export const EDITORIAL_TYPE = {
  pageTitle: 30,
  sectionTitle: 18,
  body: 14,
  support: 12,
} as const;
```

### Task 2: 共用旅程模組框架與七入口導覽

**Files:**
- Modify: `src/components/TripModuleLayout.tsx`
- Modify: `src/components/AppBottomNavigation.tsx`
- Modify: `src/components/NavigationPuppy.tsx`
- Modify: `src/components/DashboardMetricsBar.tsx`

- [ ] 調整旅程模組頁首，使標題、目前目的地、日期、切換旅程和小狗品牌圖像層級一致；窄螢幕仍完整顯示切換控制。
- [ ] 統一七入口導覽的選取、未選取、按下、鍵盤焦點和安全區留白；窄螢幕保留可辨識的圖示與文字。
- [ ] 載入、無旅程、載入錯誤和旅程選擇 Modal 使用共用狀態卡和文案層級；保留原始重試與導頁動作。
- [ ] 保留小狗角色的原始素材和出現語意，避免在頁首與內容重複堆疊裝飾。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 3: 首頁旅程卡與入口層級

**Files:**
- Modify: `src/app/index.tsx`
- Reuse: `src/components/CreateTripModal.tsx`
- Reuse: `src/components/AppBottomNavigation.tsx`

- [ ] 讓目前／下一趟旅程卡作為首頁唯一主焦點，將目的地、日期、天數、旅程進度和開啟行程放在首屏可讀區。
- [ ] 將管理旅程、快捷功能、最近活動和提醒分組到主旅程之後；新增旅程功能與空狀態保持清楚。
- [ ] 只整理展示順序與樣式，保留建立、編輯、封存、刪除、切換旅程和設定等原有操作。
- [ ] 以窄手機與桌面寬度確認旅程卡、彈窗和底部導覽沒有遮擋或橫向溢出。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 4: 行程詳情首屏與航班住宿卡

**Files:**
- Modify: `src/app/trips/[id].tsx`
- Modify: `src/components/trip-detail/TripDetailHeader.tsx`
- Modify: `src/components/trip-detail/TripDetailTabs.tsx`
- Modify: `src/components/trip-detail/TripTravelInfoCards.tsx`
- Modify: `src/components/trip-detail/TimelinePanel.tsx`
- Modify: `src/components/trip-detail/TimelineViewport.tsx`
- Modify: `src/components/TripMap.web.tsx`

- [ ] 統一旅程頁首、功能分頁、日期切換和當日摘要的視覺階層，保留既有五個行程內功能分頁及可水平捲動方式。
- [ ] 讓航班／住宿摘要卡位於每日時間軸前、彼此視覺分離；保留新增、查看全部、編輯和多筆資料的既有路徑。
- [ ] 讓每日時間軸成為主內容：地點名稱、時間、類型、停留時間、交通段和現有每站操作優先顯示；地圖、快捷入口和次要工具移至時間軸之後或明確次層。
- [ ] 保留離線提示、地圖搜尋、排序、路線計算、下一站模式、同步和票券關聯等行為。
- [ ] 在 360px、768px 與桌面視窗檢查首屏順序、卡片堆疊、地圖高度、固定操作與安全區。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 5: 旅程主流程視覺檢查

**Files:**
- Review: `src/app/index.tsx`
- Review: `src/app/trips/[id].tsx`
- Review: `src/components/TripModuleLayout.tsx`
- Review: `src/components/AppBottomNavigation.tsx`

- [ ] 啟動 Expo Web 並以代表性測試旅程查看首頁、行程總覽、日時間軸、航班住宿與切換旅程流程。
- [ ] 視覺檢查手機與桌面；確認小狗素材、七入口導覽、鍵盤焦點、主要按鈕、文字換行和錯誤／空狀態。
- [ ] 執行 `npm.cmd run type-check`、`npm.cmd run build` 與 `git diff --check`；建置會清除 `dist` 和 `.expo`，開始前先確認其中無需保留的本機輸出。

---

## 完成本計畫的條件

- 首頁、旅程詳情與共用導覽的資訊重點和 mockup A 一致，品牌小狗保留。
- 每日行程時間軸有合理首屏曝光，航班／住宿資訊獨立易找。
- 所有既有入口和互動不變，手機與桌面均無主要版面遮擋。
- 型別檢查、建置與差異空白檢查通過；部署由使用者自行 commit、push 和驗收。
