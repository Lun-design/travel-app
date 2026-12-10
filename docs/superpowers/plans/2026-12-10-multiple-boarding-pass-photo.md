# 預約與票券多張登機證照片上傳實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在行程「預約與票券」一次選取多個檔案，並在清單合併顯示為同一組憑證。

**Architecture:** 為 vouchers 增加 nullable `group_id`。批次各檔案仍個別儲存，但共用 group id；清單合併為一張卡片、預覽視窗可切換檔案，編輯、綁定、刪除整組處理。部分失敗重試沿用同一 group id。

**Tech Stack:** Expo SDK 55 DocumentPicker、React Native、既有 `vouchers-api`。

---

### Task 1: 更新票券檔案選取與批次上傳流程

**Files:**
- Modify: `src/components/VoucherUploadModal.tsx`
- Reference: `docs/superpowers/specs/2026-12-10-multiple-boarding-pass-photo-design.md`

- [ ] 加入 vouchers.group_id 遷移，並讓批次上傳共用 group id，重試時維持相同 id。
- [ ] 依 group id 將票券清單合併顯示，預覽視窗可切換同組檔案。
- [ ] 讓整組編輯、綁定、刪除作用於所有檔案；既有 null group_id 項目繼續單獨顯示。
- [ ] 執行 `npm.cmd run type-check`、`npm.cmd run build` 與 `git diff --check`。
