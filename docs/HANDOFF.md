# 專案交接（dot-year）

## 目標與使用情境
- **產品名稱**：一格一記 365 點陣牆 / Dot Year（資料夾、儲存庫、Pages 路徑皆為 `dot-year`）
- **定位**：高黏著 3 秒微紀錄 × 個人累積資產工具。首屏呈現無印紙本感的 365/366 格年度點陣牆與底部今日列，單手點選 1～5 墨點強度＋選填 120 字短筆記，支援 1～3 條習慣軌、JSON 匯出／還原備份與本機 Canvas 2D 年度海報 PNG 匯出。
- **適用裝置**：全裝置（偏行動單手操作，兼顧桌面 12×31 條列建築感檢視與鍵盤 `?` / `Ctrl+S` / `⌘S`）。

## 已確認設計決策與例外
- **發表標記**：`v002 · Beta`（`version.js` 嚴格為 `v002`，`· Beta` 顯示於頁首純文字署名列 `v002 · Beta by TaiOne`）。
- **R053 分享鍵歸類**：屬「可匯出成果（年度海報）之微紀錄工具」，v002 精簡主頁底部工具列為單一重點輸出「年度海報」（內含下載 PNG 與分享圖片），低頻「備份與還原」及純連結分享收進「？」設定抽屜；所有分享連結與海報皆**零私人筆記**。
- **色彩預設**：預設水墨灰階（`sumi`），可於「？」偏好設定切換大地陶土（`earth`）或苔林靜森（`moss`）。
- **語系**：首版一次補齊 18 語系（`locales.js` 與 `tools/directory-names.json` 同步），預設依瀏覽器主語言自動偵測、不支援則回退英文。

## 檔案分工、資料保存、版本與快取
- 核心檔案：`index.html`、`style.css`、`app.js`、`locales.js`、`version.js`、`site.js`、`download.js`、`versions.js`、`sw.js`、`manifest.webmanifest`、`offline.html`
- 本機儲存鍵（皆帶 `schemaVersion: 1`）：
  - `dot-year.data`：軌道（1～3 條）與每日紀錄（`level: 1..5`, `note: <=120`）
  - `dot-year.prefs`：配色、海報版面與是否顯示統計數字
  - `dot-year.language`：手動選擇語系
- `sw.js` 依模式隔離 `browser` 與 `manual` 快取，失敗保留舊版，下載單檔 `offline.html` 固定版本。

## 單檔離線版、授權與素材
- 離線版由 `node tools/offline.mjs` 產生，內嵌 CSS／JS／完整 MIT `LICENSE`，僅放行 `#feedback` 連結白名單。
- 圖示由 `node tools/icons.mjs` 以純 Node `zlib` 原創繪製（180/192/512 PNG），零外部字型、零執行期 CDN。
- 詳見 [RIGHTS.md](RIGHTS.md)。

## 預覽、測試與發布指令
- `node tools/icons.mjs`
- `node tools/prepare-preview.mjs`
- `node --test tools/verify.mjs`
- `node tools/preview.mjs`（預設 `http://127.0.0.1:4173/`）
- `node tools/smoke.mjs`（桌面 `1280×800`＋手機 `390×844`＋`file://` `offline.html`＋極端語系 `de`/`ar`＋損毀 `localStorage` 容錯）
- 目錄同步投遞：`node tools/publish-app.mjs dot-year --publish --queue`（於 `webapp-kit` 執行）

## GitHub 儲存庫、Pages 與同步狀態
- **本機狀態**：`v001 · Beta` 已完成靜態檢查、無頭瀏覽器 5 關煙霧測試、核心 E2E 驗收並提交至 `main`（乾淨工作區）。
- **遠端儲存庫**：`https://github.com/peterkuo/dot-year`（公開、`main` 與 `origin/main` 同步）。
- **GitHub Pages**：已啟用 `main` 根目錄（`https://peterkuo.github.io/dot-year/`，HTTPS enforced），部署 `8839821084`（commit `bf838ab99d7b137504a9466be32a067b8363c8dc`）狀態為 `built` / `success`。
- **目錄佇列**：已透過 `publish-app.mjs dot-year --publish --queue` 投遞 `webApps` 公關批次佇列（`directory_queue` id `6`），並登記 Local 測試清單。
- **線上 HTTP 查核備註**：受本機對 `peterkuo.github.io:443` 連線逾時（15s timeout）限制，本次僅透過 GitHub Deployments API 確認 `built` / `success`，未在本機完成 live HTTP 200／畫面實測；請另以手機／瀏覽器開啟正式網址複核。

## 驗收摘要（2026-12-26，v002 REVIEW.md 修繕）
- **本次修繕摘要（對齊 `docs/REVIEW.md` Top 3 與關鍵 Bug）**：
  1. 修復跨年切換狀態脫鉤 Bug（`#prevYear`/`#nextYear` 同步更新 `selectedDate` 並重繪 `#todayDock`，閏年 2/29 自動夾限至 2/28）；於 `#todayDock` 日期兩側新增 44px `‹`/`›` 切日微調鈕，將 `#clearDay` 換成橡皮擦 SVG，並補齊桌機鍵盤快捷鍵（`1`–`5`、`0`/`Backspace`/`Delete`、`←`/`→`）。
  2. 瘦身底部工具列與統一分享動線：移除主頁空網址 `#shareBtn`，將低頻 `#openBackup` 與 `#shareLink` 收進 `#helpDialog`，底部聚焦於單一「年度海報」主軸；單軌模式隱藏多餘 `#trackTabs` 膠囊；`#noteInput` 升級為自動長高 `<textarea>`（上限 120 字）。
  3. 升級 `.wall-legend` 筆記計數為可點擊入口（`#openNotes`），開啟年度「筆記回顧清單」彈窗（`#notesDialog`），依日期倒序列出當年度所有短筆記與強度色球，點擊即跳轉編輯。
  4. 補齊邊界與規範細節：合併匯入（`#confirmImportMerge`）超出 3 軌時不再靜默混入第一軌（改略過並提示 + Undo）；統一海報直式／橫式月份標籤為 `01 Jan` 並於當年度顯示 `streak`；過往年份 `#streakLabel` 僅顯示最佳連續天數；`#toast` 補齊 R098 `popover="manual"` Top Layer 顯示；補齊 18 語系新鍵值並重建 `offline.html`。
- **自動化驗收結果（v002）**：
  - `node --test tools/verify.mjs`：19/19 通過。
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs dot-year --strict`：0 error / 0 warn。
  - `node C:\projects\webApp\webapp-kit\tools\knowledge-check.mjs dot-year`：0 error / 0 warn。
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs dot-year`：5/5 gates 通過。

## 驗收摘要（2026-12-25，v001 模擬／本機環境）
- `node --test tools/verify.mjs`：19/19 通過（含 18 語系、離線單檔一致性、快取隔離、歷史封存相容性、`directory-names.json`、無孤兒控件）。
- `node tools/stability-lint.mjs dot-year --strict`：0 error / 0 warn。
- `node tools/knowledge-check.mjs dot-year`：0 error / 0 warn。
- `node tools/stability-smoke.mjs dot-year`：5/5 gates 通過。
- CDP 核心互動 E2E：桌面 `1280×800`（整頁底緣 `712px`）、手機 `390×844`（整頁底緣 `841px`，按鈕最小 `47px`）、`zh-TW`/`en`/`de`/`ar`（RTL）零水平溢位、重整還原、復原（Undo）、軌道增刪復原、配色切換、PNG 海報渲染且零筆記外洩、`file://` `offline.html` 互動、0 console/page error。

## 已知限制與下一步
- **CI Workflow 未推送**：目前本機 `gh` OAuth Token 僅具 `gist`, `read:org`, `repo` 權限（不含 `workflow` scope），故首版已移除 `.github/workflows/verify.yml` 以便順利推送靜態站；待日後補齊 `workflow` 權限後可依 `webapp-kit` 範本補回。
- **待實機驗收**：iPhone／iPad Safari 主畫面獨立安裝與手勢區、Android Chrome 安裝與 PNG `navigator.share({ files })` 體驗。
- **Beta 轉正前**：補齊 5 角色黑盒假人驗貨（Persona QA）並依實際使用回饋決定是否微調手機點陣格觸控回饋或新增年度匯總比較。
