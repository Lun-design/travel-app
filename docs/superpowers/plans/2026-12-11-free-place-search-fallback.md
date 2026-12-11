# 免費地點搜尋備援 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Google/OSM 搜尋不到地址時，使用者仍可免費開啟 Google Maps 查地點，並把地址帶回行程表單手動完成新增。

**Architecture:** 只改 `ItineraryItemModal` 的空結果狀態。使用 React Native `Linking` 開啟 Maps Search URL；另一個按鈕把目前搜尋文字移入地址欄並展開更多欄位。

**Tech Stack:** Expo SDK 55、React Native、TypeScript。

---

### Task 1: 加入地址搜尋無結果的免費備援

**Files:**
- Modify: `src/components/ItineraryItemModal.tsx`

- [x] 從 `react-native` 匯入 `Linking`。
- [x] 增加 `openAddressInMaps`，將查詢內容用 `encodeURIComponent` 編碼後開啟 `https://www.google.com/maps/search/?api=1&query=...`；若 `openURL` 失敗，顯示友善的搜尋訊息並保留輸入。
- [x] 增加「將輸入內容帶入地址」操作：保存目前查詢、取消尚未完成的搜尋、清空名稱欄、填入地址欄並展開更多設定。
- [x] 僅在地址型查詢、搜尋完成且結果為空時顯示說明和兩個按鈕；現有成功結果及一般關鍵字搜尋畫面維持原樣。
- [x] 執行 `npm.cmd run type-check` 和 `git diff --check`；未新增或執行測試。
