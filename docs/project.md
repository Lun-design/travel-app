# DLC-N 專案進度

> 狀態快照：2026-11-19（Asia/Taipei）。本文件以目前 repo `Lun-design/travel-app` 作為 DLC-N 專案工作目錄整理；repo 內尚未找到其他對 DLC-N 縮寫／里程碑的定義。

## 專案概況

- 產品：大白小白出遊去，協作式旅行規劃器；涵蓋行程時間軸、地圖／導航、旅費分帳、打包清單、票券與旅行文件、常用旅程資訊、離線快取與同步、分享等功能。
- 技術：Expo SDK `55.0.31`、React Native `0.83.10`、React `19.2.0`、Expo Router；Web 以 Expo export 產生 PWA。
- App 版本：`package.json` 與 `app.json` 均為 `1.0.0`。這是目前原始碼設定，不代表已發布的商店版本。
- 主要驗證指令：`npm.cmd test`、`npm.cmd run type-check`、`npm.cmd run build`、`npm.cmd run verify:build`。`build:full` 會執行全量測試、Web build 與 PWA 輸出驗證。

## Git 與工作目錄

- 主工作目錄：`C:\Users\張晉綸\Desktop\出遊由起來`
- 目前分支：`main`，追蹤 `origin/main`。
- 基準 HEAD：`6f92583813dabae0b7392c087056b4fbe01200f0`（2026-10-29），訊息：`style(ux): 實作打包爪印進度條與長途車程小狗休息提醒`。
- 盤點時 `main` 與 `origin/main` 同步，無 ahead／behind；盤點前工作目錄乾淨。整理文件後，預期只有本文件及 `docs/agent.md` 為未提交變更。
- `git worktree list` 僅列出上述主工作目錄；`.worktrees` 存在但為空，沒有 DLC-N 專屬 worktree。
- 本機沒有 Git tags。GitHub 遠端為 `https://github.com/Lun-design/travel-app.git`。

## 近期完成

最近提交集中在手機版行程閱讀性與小狗旅行手帳主題：

1. 手機日期籤、時間軸卡片、摘要列及新增按鈕的閱讀與版面調整；功能工具收納，並統一旅程資訊入口。
2. 使用者提供的小狗 GIF 用於每站時間軸標記，以行程 ID 穩定選圖，路段摘要保留純資訊呈現。
3. 空白行程、載入、同步及打包完成等狀態加入小狗陪伴；打包勾選使用爪印。
4. 打包進度以 8 個爪印顯示，同時保留數字比例；預估交通段達 2 小時時顯示小狗休息提示。

較完整的 UX 項目及歷史驗收紀錄見 `docs/audits/2026-10-20-ux-improvement-backlog.md`；手機閱讀與小狗視覺設計紀錄見 `docs/superpowers/specs/2026-10-27-*` 及 `docs/superpowers/specs/2026-10-28-unified-trip-info-and-mobile-overflow-design.md`。既有紀錄指出 UX-16C／UX-16D 已完成本機實作驗證，但仍需部署後以手機／瀏覽器實際畫面驗收。較早的 backlog 尚列有 UX-05、UX-12、UX-13、UX-14、UX-15 後續項目；開新 session 前應依目前 code／backlog 再確認是否已被後續變更完成，不要直接把舊待辦當成最新事實。

## 本次可重現的驗證狀態

2026-11-19 在基準 `main` 執行：

- `npm.cmd run type-check`：通過。
- `npm.cmd test`：未全通過，147 個測試檔中 141 個通過、6 個失敗；1128 項測試中 1121 項通過、7 項失敗。另有 2 個測試套件因 `@/lib/puppy-details`／`@/lib/trip-journal` alias 模組解析而無法載入。
- 其餘失敗包含多項靜態 UI 預期與目前實作不一致，以及 `trip-information-density` 的 hook harness `Invalid hook call`。本輪只整理交接文件，未改程式或修測試；新 session 應先重跑失敗項並確認根因，再決定修正方式。
- 本輪未重跑 build；磁碟上的 `dist` 是被 `.gitignore` 排除的本機輸出，不以它推定目前 HEAD 已重新建置或部署。

## 版本、建置與發布包

- 原始碼版本設定：App `1.0.0`；Expo `55.0.31`；React Native `0.83.10`。
- `dist` 內有 63 個本機 Web/PWA 輸出檔（HTML、JS、CSS、圖像、GIF、manifest、service worker 等），但整個目錄被 Git 忽略。它不是已追蹤的版本化發布包，也沒有證據表明已上傳或部署。
- 未在 repo／`dist` 找到 APK、AAB、IPA 或壓縮發布封裝；本機沒有 Git tag。
- GitHub Releases／Actions 狀態未能核實：本輪 `gh release list`、`gh run list` 連線 GitHub API 時被執行環境網路權限拒絕；網頁查詢也無法取得該 repo 的 release 頁。不能因此斷言遠端一定沒有 release。下一 session 若需確認，請在有 GitHub 網路／權限的環境唯讀查詢。
- 沒有在本輪執行部署，也沒有證據證明最新 commit 已發布。

## 下一步建議

1. 新 session 從本 repo 主 worktree 的 `main` 接續（細節見 `docs/agent.md`）。
2. 先重新檢查 `git status`、遠端同步狀態，以及全量測試失敗；不要在只更新文件的本輪順手改動程式。
3. 更新 UX backlog 中 UX-16C／UX-16D 的 commit、驗證與視覺驗收狀態；以實際部署／手機截圖作為視覺驗收依據。
4. 在 GitHub API 可連線時確認 releases、Actions 及是否有正式發布包；分清楚原始碼 `1.0.0`、本機 PWA `dist` 與真正對外發布版本。
