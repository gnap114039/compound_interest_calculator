# AGENTS.md — 複利計算機 Pro 開發與協作規範

本文件供所有後續開發 Session 與 AI Agent 自動載入，確保技術迭代維持一致架構、不破壞核心財務公式，且不污染本機環境。

## 1. 核心架構紅線（Hard Constraints）

- **純靜態零依賴架構**：嚴格維持原生 HTML5 + 現代 CSS + 瀏覽器原生 ES Modules（`type="module"`）+ 自研 SVG 圖表。
- **禁止本機依賴與建置步驟**：**不要**引入 `package.json`、`node_modules`、Vite/Webpack/Rollup 或需要編譯的前端框架；本專案必須能直接由 GitHub Pages 靜態託管（見 `.github/workflows/static.yml`）。
- **保持離線可用與低外部依賴**：除 Google Fonts 外，所有運算邏輯與圖表渲染皆不依賴外部 CDN 套件。
- **保留歷史原型**：不要刪除或修改根目錄的 `interest_calculator.py`（早期 Python 原型）。

## 2. 專案目錄與模組速查

| 檔案 | 職責 |
| :--- | :--- |
| `index.html` | 三分頁儀表板 HTML 結構（複利試算 / 多方案比較 / 目標與 FIRE） |
| `favicon.svg` | 瀏覽器分頁圖示（對應左上角紫綠漸層品牌圖示） |
| `styles/main.css` | CSS 設計系統（Dark/Light 變數、3+2 KPI 卡片、左側獨立滾動、RWD） |
| `js/finance.js` | 純函式核心複利模擬引擎（月粒度、通膨折現、內扣費用損耗、黃金交叉） |
| `js/goalSeek.js` | 目標反推二分法（每期應投金額）、逐月達標年數、FIRE 門檻公式 |
| `js/format.js` | 8 種貨幣定義（`CURRENCIES`）、千分位、中文萬/億與英文 K/M/B 縮寫、XSS 跳脫 |
| `js/persistence.js` | URL Query 分享編解碼、`localStorage` 存取、UTF-8 BOM CSV 匯出 |
| `js/presets.js` | 預設試算情境（含舊版年投相容範本）與多方案比較範本 |
| `js/charts.js` | 自研互動式 SVG 圖表（堆疊面積圖、年度長條圖、多方案折線對照、懸停十字線與 Tooltip） |
| `js/app.js` | 應用狀態管理、DOM 綁定、雙向同步與三頁渲染控制器 |
| `tests/finance.test.mjs` | 零依賴 Node 內建單元測試（`node:test`） |
| `.github/workflows/static.yml` | push 至 `master` 後自動部署 `.` 到 GitHub Pages |

## 3. 關鍵設計不變量（Invariants）

1. **舊版公式向後相容**：當 `contributionFrequency='yearly'`、`compoundingFrequency='yearly'`、`contributionTiming='beginning'`、`expenseRatio=0`、`annualContributionGrowth=0` 時，計算結果必須精準等於 `(prev + yearlyContribution) * (1 + r)`（已由單元測試鎖定）。
2. **純函式與 UI 分離**：所有財務計算、反推、格式化與序列化必須維持在純邏輯模組（`finance.js`、`goalSeek.js`、`format.js`、`persistence.js`），不得存取 `window` 或 `document`（`persistence.js` 僅儲存層存取 `localStorage` 且有 try/catch），確保能直接以 `node --test` 執行。
3. **跨分頁雙向同步**：Tab 3（「目標與 FIRE」）的基準參數與安全提領率直接讀寫 `state.params`，修改時須同步更新 Tab 1 控件（`syncInputsFromState()`）與 URL（`syncUrlSilently()`）。
4. **數字排版與安全性**：所有動態金額與表格數字須加上 `.tabular`（`font-variant-numeric: tabular-nums`）；任何寫入 `innerHTML` 的使用者文字（例如方案名稱、儲存方案名稱）必須經過 `escapeHtml()`。
5. **左側面板獨立滾動**：桌面版 `.control-panel` 必須保有 `max-height`、`overflow-y: auto` 與 `overscroll-behavior: contain`，避免左側過高時卡住無法滾動；`max-width: 960px` 以下則恢復自然整頁滾動。
6. **行動端新手簡約版與觸控圖表規則**：`≤ 768px` 預設進入簡約版（`:root:not([data-mobile-mode='full'])`），展開完整版時須保留頂部 `#mobileFullBanner` 與底部 `.mobile-full-bottom` 的切回簡約版入口；觸控裝置（`@media (max-width: 768px), (hover: none)`）的 `.chart-tooltip` 必須停靠於圖表下方不遮線，且支援 `✕` 關閉與點擊圖表外收起。
7. **每次更新同步知識庫與靜態快取版本號**：凡涉及架構、UI 模式、計算參數、URL/`localStorage` Schema 或互動行為異動時，**務必同步更新 `docs/ARCHITECTURE.md`（以及必要時的 `AGENTS.md` / `README.md`）**；若修改 `styles/main.css`、`js/*.js` 或 `favicon.svg`，記得同步遞增 `index.html` 的 `?v=` 版本參數，避免手機主畫面捷徑讀取舊快取。

## 4. 修改後必跑驗證指令

每次程式碼異動後，請在專案根目錄依序執行：

```bash
# 1. JS 語法檢查（逐檔檢查所有 ES Modules）
for f in js/*.js; do node --check "$f" || exit 1; done

# 2. 執行零依賴單元測試
node --test tests/finance.test.mjs

# 3. 驗證 js/app.js 引用的所有 DOM ID 皆存在於 index.html
node --input-type=module -e "
import fs from 'node:fs';
import assert from 'node:assert/strict';
const html = fs.readFileSync('./index.html', 'utf8');
const appJs = fs.readFileSync('./js/app.js', 'utf8');
const ids = [...appJs.matchAll(/\\\$\('([^']+)'\)/g)].map(m => m[1]);
const missing = ids.filter(id => !html.includes('id=\"' + id + '\"'));
assert.deepEqual(missing, [], 'Missing IDs: ' + missing.join(', '));
console.log('OK: verified ' + ids.length + ' DOM IDs');
"
```

## 5. 本機預覽與發布

- **本機預覽**：`python3 -m http.server 8000`，開啟 `http://localhost:8000`。
- **部署**：推送至 `origin master` 即自動觸發 `.github/workflows/static.yml` 部署到 GitHub Pages（`https://gnap114039.github.io/compound_interest_calculator/`）。
- **深度架構與迭代指南**：詳見 `docs/ARCHITECTURE.md`。
