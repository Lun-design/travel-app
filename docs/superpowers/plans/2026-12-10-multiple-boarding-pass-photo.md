# 預約與票券多張登機證照片上傳實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在行程「預約與票券」上傳入口一次選取多個檔案，並將每個檔案建立為獨立憑證。

**Architecture:** 只修改現有 `VoucherUploadModal`。啟用 Expo DocumentPicker 多選，逐檔讀取並沿用同一組表單中繼資料呼叫既有 `uploadVoucher`；成功項目即從待上傳佇列移除，部分失敗時只保留並重試失敗項目。

**Tech Stack:** Expo SDK 55 DocumentPicker、React Native、既有 `vouchers-api`。

---

### Task 1: 更新票券檔案選取與批次上傳流程

**Files:**
- Modify: `src/components/VoucherUploadModal.tsx`
- Reference: `docs/superpowers/specs/2026-12-10-multiple-boarding-pass-photo-design.md`

- [ ] 將 DocumentPicker 設為 `multiple: true`，取得所有選取檔案。
- [ ] 逐檔檢查 MIME type 與大小，讀取內容後建立獨立憑證，沿用表單共用中繼資料。
- [ ] 以待上傳清單顯示檔名與處理狀態；每檔成功後即移出待上傳清單，失敗時保留失敗檔以便重試，避免成功檔重複上傳。
- [ ] 全部完成後刷新「預約與票券」清單並關閉；取消檔案選擇不改變表單。
- [ ] 執行 `npm.cmd run type-check`、`npm.cmd run build` 與 `git diff --check`。
