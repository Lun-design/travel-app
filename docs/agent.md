# DLC-N Agent 接續指南

> 更新日期：2026-11-19（Asia/Taipei）

## 新 session 從哪裡開始

- Worktree：`C:\Users\張晉綸\Desktop\出遊由起來`
- Branch：`main`（追蹤 `origin/main`），基準 HEAD `6f92583813dabae0b7392c087056b4fbe01200f0`。
- `.worktrees` 目前是空的；不要猜測或切到不存在的 DLC-N 分支／worktree。除非使用者另行要求隔離工作，直接從主 worktree 的 `main` 接續。
- 本次任務新增／更新範圍限定 `docs/project.md`、`docs/agent.md`。不要順手修改程式、測試、其他文件或整理資料夾。

## 開工前核對

1. 執行 `git status --short --branch`、`git worktree list --porcelain`、`git branch -avv`，確認本文件記錄仍正確並保護工作區既有變更。
2. 查看 `docs/project.md` 和 `docs/audits/2026-10-20-ux-improvement-backlog.md`；backlog 部分狀態日期較舊，必須與目前程式、Git 歷史和使用者提供的部署／手機證據核對。
3. 如需要 Expo 相關程式修改，先閱讀精確版本文件 `https://docs.expo.dev/versions/v55.0.0/`；本專案目前 Expo `55.0.31`、React Native `0.83.10`。
4. 遵循使用者限制：未獲要求，不 commit、push、deploy、不做雲端設定或資料庫 migration。不要把本機 build 當作正式發布。

## 目前已知狀態與注意事項

- `package.json`、`app.json` 的 App 版本均為 `1.0.0`；這不是遠端商店／正式發行版本證據。
- 本機沒有 tags；主 worktree 的 `main`／`origin/main` 在 HEAD `6f925838` 同步。GitHub API 本輪無法連線，遠端 Releases／Actions 尚未驗證。
- `dist` 是忽略追蹤的 Web/PWA 本機輸出，檢查到 63 個檔案；沒有找到 APK／AAB／IPA／封裝檔。不能推定 `dist` 與目前 HEAD 同步或已部署。
- 已有全站小狗視覺：每站穩定選用使用者提供貼圖、爪印交通膠囊、空白／載入／同步／打包狀態小狗、打包爪印進度及長車程休息提示。尊重使用者對素材與版面的偏好，避免亂配情境或為增加元素而增加雜訊。
- 2026-11-19 全量 `npm.cmd test`：147 檔／1128 項中 141 檔／1121 項通過；6 檔失敗（7 項測試失敗），另 2 個 suite 因 `@/lib/puppy-details`、`@/lib/trip-journal` alias 解析錯誤未能載入。`npm.cmd run type-check` 通過。本輪未改程式；修復前請先逐項重跑並用失敗測試確認根因。
- 本輪未重建 Web，也未核實最新手機視覺；歷史文件記錄仍有部署後實機／瀏覽器驗收待辦。只在有真實截圖或部署證據時標成已驗收。

## 常用命令

```powershell
npm.cmd test
npm.cmd run type-check
npm.cmd run build
npm.cmd run verify:build
git diff --check
```

`npm.cmd run build` 會重建被忽略的 `dist`／`.expo`；執行前確認工作樹中沒有需要保留的本機建置內容。若只做文件整理，無須重新 build。
