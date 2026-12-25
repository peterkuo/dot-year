# dot-year 專案規則

此為獨立的 GitHub Pages Web App（一格一記 365 點陣牆 / Dot Year）。開工前先讀相鄰 `../webapp-kit/AGENTS.md` 及其共用章節（`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`）。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。一律使用繁體中文（台灣）溝通。

- **接手順序**：`AGENTS.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先完整讀完第一層「願景／憲法／真人原話」與第二層「給人看的技術真相」，絕不擅改真人原話與憲法）→ `docs/RIGHTS.md` → Git 工作區。預設專案間嚴格隔離，不讀其他專案。
- **核心設計底線**：
  - 3 秒單手微紀錄、無印低彩度紙墨質感、零廉價 emoji（一律線條感 SVG）、等寬數字不抖動。
  - 首屏 1 秒可用（零引導遮罩、零登入牆、零外部 CDN），桌面 `1280×800` 與手機 `390×844` 一屏看盡全部 365 格與底部今日列。
  - **100% 離線本機儲存、零上傳隱私護城河**：所有 `localStorage` 讀寫僅直呼 `localStorage.getItem/setItem/removeItem` 並包在 `try/catch` 內，以確保 `tools/history.mjs` 封存隔離與 Safari 無痕模式容錯。
  - **私人短筆記絕不外洩**：分享連結（`?lang=`）與年度 PNG 海報永不印出私人筆記內容。
  - **Beta 期標記**：`version.js` 嚴格保持 `const RELEASE = 'v001';`，頁首純文字低調呈現 `v001 · Beta by TaiOne`（不可點擊、可選取）。
- **預覽與驗證指令**：
  - 重建圖示：`node tools/icons.mjs`
  - 準備版號與單檔：`node tools/prepare-preview.mjs`
  - 靜態測試：`node --test tools/verify.mjs`
  - 煙霧測試：`node tools/smoke.mjs`（先於 `webapp-kit` 取得重度併發槽）
  - 跨對話發布同步：在 `webapp-kit` 執行 `node tools/publish-app.mjs dot-year --publish --queue`（避免搶 `webApps` 鎖）。
- **收尾口令**：收到「收尾」時依共用庫 `docs/KNOWLEDGE.md` SOP 更新 `docs/HANDOFF.md` 與 `docs/KNOWLEDGE.md`、檢查未提交檔案、釋放專案鎖並提出共通規範建議。
