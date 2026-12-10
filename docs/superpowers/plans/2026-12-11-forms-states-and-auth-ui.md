# 共用表單、彈窗與狀態介面改版實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 將共用表單、Modal、登入／分享與載入／空／錯誤／離線狀態整理成一致、可讀且適用手機與桌面的介面。

**Architecture:** 保留各 Modal 的資料與提交責任，透過共用表單外框、欄位和動作列統一視覺。狀態提示使用使用者能理解的文案，內部錯誤仍保留在診斷資訊，不改變權限、同步或資料儲存流程。

**Tech Stack:** Expo SDK 55、React Native 0.83、Expo Router、StyleSheet、Safe Area Context、現有 PuppyMascot。

---

### Task 1: 表單外框、欄位與固定操作列

**Files:**
- Modify: `src/components/FormModalLayout.tsx`
- Modify: `src/components/FormPickers.tsx`
- Modify: `src/components/FormDraftNotice.tsx`
- Modify: `src/components/DraftNavigationGuard.tsx`
- Reuse: `src/components/FormModalLayout.tsx`

- [ ] 統一表單標題、內容滾動、欄位間距、底部固定操作列、取消／儲存階層與窄螢幕鍵盤避讓。
- [ ] 統一日期／時間選擇 sheet 的標題、選取狀態、關閉控制、觸控區和超長選項捲動。
- [ ] 草稿提醒與離開確認採同一暖紙色視覺，明確區分「保留草稿」「放棄變更」等後果。
- [ ] 保留欄位驗證、草稿恢復、鍵盤操作、阻擋狀態和原本 submit handler。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 2: 旅程、每日活動與旅費表單

**Files:**
- Modify: `src/components/CreateTripModal.tsx`
- Modify: `src/components/TripSettingsModal.tsx`
- Modify: `src/components/ItineraryItemModal.tsx`
- Modify: `src/components/ExpenseModal.tsx`
- Modify: `src/components/ActionConfirmationModal.tsx`
- Reuse: `src/components/FormModalLayout.tsx`
- Reuse: `src/components/FormPickers.tsx`

- [ ] 依「基本資料 → 日期／地點 → 選項 → 主要動作」排列旅程與活動欄位；錯誤提示貼近對應欄位。
- [ ] 旅費表單依「金額／幣別 → 分類 → 項目／付款 → 成員分帳 → 備註／收據」分組，讓提交動作容易找到。
- [ ] 危險操作確認框用直接的標題、結果說明和區分清楚的取消／確認操作。
- [ ] 保留日期範圍限制、地點查詢、成員選擇、分帳計算、匯率鎖定、收據辨識和保存行為。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 3: 憑證、文件、旅伴與分享對話框

**Files:**
- Modify: `src/components/DocumentUploadModal.tsx`
- Modify: `src/components/DocumentPreviewModal.tsx`
- Modify: `src/components/VoucherUploadModal.tsx`
- Modify: `src/components/VoucherMetadataModal.tsx`
- Modify: `src/components/VoucherPreviewModal.tsx`
- Modify: `src/components/MemberListModal.tsx`
- Modify: `src/components/MemberProfileModal.tsx`
- Modify: `src/components/InviteTripModal.tsx`
- Modify: `src/components/ShareTripModal.tsx`
- Modify: `src/components/UserProfileModal.tsx`
- Reuse: `src/components/FormModalLayout.tsx`

- [ ] 上傳流程清楚呈現檔案限制、已選檔案、關聯行程／日期、上傳進度與重試；多張憑證仍在一組資料卡片中瀏覽。
- [ ] 文件／憑證預覽固定提供返回／關閉與下一個動作；手機預覽可捲動且不被底部操作遮住。
- [ ] 旅伴、邀請、分享和個人資料使用一致的身份卡片、權限說明、狀態標籤和確認層級。
- [ ] 保留角色權限、邀請流程、連結建立／撤銷、上傳格式和大小限制、編輯與刪除行為。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 4: 登入、分享頁與共用載入／錯誤／離線回饋

**Files:**
- Modify: `src/app/login.tsx`
- Modify: `src/app/share/[token].tsx`
- Modify: `src/app/_layout.tsx`
- Modify: `src/components/AuthGate.tsx`
- Modify: `src/components/OfflineBanner.tsx`
- Modify: `src/components/OfflineSyncBanner.tsx`
- Modify: `src/components/OfflineRescueCardModal.tsx`
- Reuse: `src/components/SkeletonCard.tsx`
- Reuse: `src/components/UndoToast.tsx`

- [ ] 登入、驗證中、無權限、分享連結失效和分享頁載入錯誤使用清楚且一致的品牌畫面；不顯示硬編碼測試帳密。
- [ ] 對使用者呈現可理解的錯誤和下一步；保留可診斷的錯誤細節於非公開 console／記錄，不直接攤開資料庫 schema、內部 callback 或 stack 字串。
- [ ] 統一骨架、空狀態、同步中、離線、衝突、重試和成功回饋；小狗用於陪伴狀態而非取代文字資訊。
- [ ] 保留 AuthGate 權限分流、分享權限、重試、同步、衝突解決、離線復原和 undo 行為。
- [ ] 執行 `npm.cmd run type-check` 與 `git diff --check`。

### Task 5: 表單、狀態與分享流程視覺檢查

**Files:**
- Review: `src/components/FormModalLayout.tsx`
- Review: `src/components/FormPickers.tsx`
- Review: `src/components/ExpenseModal.tsx`
- Review: `src/components/ItineraryItemModal.tsx`
- Review: `src/components/VoucherUploadModal.tsx`
- Review: `src/components/ShareTripModal.tsx`
- Review: `src/app/login.tsx`
- Review: `src/app/share/[token].tsx`

- [ ] 逐一打開主要新增／編輯、上傳、確認、預覽和分享流程；確認欄位、取消、提交、重試和返回仍正常。
- [ ] 在 360px、768px 與桌面寬度確認鍵盤、固定 footer、長表單、錯誤文案和圖片預覽沒有遮擋或溢出。
- [ ] 執行 `npm.cmd run type-check`、`npm.cmd run build` 與 `git diff --check`；建置前確認 `.expo` 和 `dist` 中的本機輸出可重建。

---

## 完成本計畫的條件

- 主要新增／編輯／上傳／預覽／確認流程共用一致的暖旅誌樣式，小狗主題完整保留。
- 手機與桌面表單可讀、可操作、可取消，錯誤提示說明下一步且不洩漏底層錯誤細節。
- 所有既有驗證、資料儲存、權限與同步行為保留。
- 型別檢查、建置與差異空白檢查通過；使用者自行 commit、push 和部署。
