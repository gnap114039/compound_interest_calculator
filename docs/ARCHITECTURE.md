# 系統架構與技術迭代指南（ARCHITECTURE）

本文件詳述「複利計算機 Pro」的模組架構、財務計算數學模型、狀態資料結構、視覺設計規範與常見功能擴充手冊，方便跨 Session 快速理解並安全迭代。

---

## 1. 整體架構與模組依賴

本專案採**零依賴純靜態 ES Modules 分層架構**，分為「純邏輯核心層」、「視覺圖表層」與「狀態／控制器層」：

```mermaid
flowchart TD
    HTML["index.html + styles/main.css"] --> APP["js/app.js (狀態管理 / DOM 控制器)"]
    APP --> FIN["js/finance.js (複利模擬引擎)"]
    APP --> GOAL["js/goalSeek.js (目標反推 / FIRE)"]
    APP --> FMT["js/format.js (多幣別 / 格式化 / XSS 跳脫)"]
    APP --> PERSIST["js/persistence.js (URL 分享 / LocalStorage / CSV)"]
    APP --> PRESET["js/presets.js (快速情境 / 比較範本)"]
    APP --> CHART["js/charts.js (自研互動式 SVG 圖表)"]

    GOAL --> FIN
    PERSIST --> FIN
    PERSIST --> FMT
    CHART --> FMT

    TEST["tests/finance.test.mjs (Node 內建測試)"] --> FIN
    TEST --> GOAL
    TEST --> FMT
    TEST --> PERSIST
```

### 分層原則
1. **純邏輯層**（`finance.js`, `goalSeek.js`, `format.js`, `presets.js`）：完全不依賴 DOM，輸入純物件、輸出純結果，可於 Node 20+ 直接執行測試。
2. **圖表渲染層**（`charts.js`）：接收資料陣列與容器節點，產生響應式 SVG 並綁定滑鼠／觸控十字線與防溢位浮動 Tooltip。
3. **控制器層**（`app.js`）：維護單一 `state` 物件，協調 3 個功能分頁的同步渲染與使用者事件。

---

## 2. 財務計算引擎規格（`js/finance.js` & `js/goalSeek.js`）

### 2.1 核心參數（`CalculatorParams`）
所有輸入皆經由 `sanitizeParams()` 進行型別轉換與安全上下限裁切（避免 `NaN`、負年期或非整數年期造成錯誤）：

| 欄位 | 類型 / 範圍 | 預設值 | 說明 |
| :--- | :--- | :--- | :--- |
| `initialPrincipal` | `0 ~ 1e12` | `100000` | 起始本金 |
| `contributionAmount` | `0 ~ 1e11` | `10000` | 每期持續投入金額 |
| `contributionFrequency` | `'monthly' \| 'yearly'` | `'monthly'` | 投入頻率（每月 / 每年定投） |
| `annualRate` | `-20 ~ 50` (%) | `8` | 預期名目年化報酬率 |
| `compoundingFrequency` | `'monthly' \| 'quarterly' \| 'yearly'` | `'monthly'` | 複利結息頻率（每 1 / 3 / 12 個月滾入本金） |
| `contributionTiming` | `'beginning' \| 'end'` | `'beginning'` | 期初投入（先投入再計息）或期末投入 |
| `years` | 整數 `1 ~ 80` | `20` | 投資年期 |
| `inflationRate` | `0 ~ 20` (%) | `2` | 年通膨率（折算今日實質購買力） |
| `expenseRatio` | `0 ~ 10` (%) | `0.1` | 年內扣費用率 / 管理費 |
| `annualContributionGrowth` | `0 ~ 30` (%) | `0` | 每年投入金額自動遞增比例（加薪調整） |
| `withdrawalRate` | `0.5 ~ 15` (%) | `4` | 退休安全提領率（預設 4% 法則） |

### 2.2 月粒度模擬邏輯（`runNominalLoop`）
為了讓「每月／每年投入」與「月／季／年複利」任意排列組合皆精準一致，引擎以**月為步進單位**模擬：
- **淨年化報酬率**：$r_{\text{net}} = \frac{\text{annualRate} - \text{expenseRatio}}{100}$，每月應計利率為 $r_{\text{net}} / 12$。
- **每年投入遞增**：第 $y$ 年（從 1 起算）的單期投入為 $\text{contributionAmount} \times (1 + g)^{y-1}$。
- **結息滾入**：每月累積 `accruedInterest += balance * (r_net / 12)`，於結息月份（月複利每月、季複利第 3/6/9/12 月、年複利第 12 月）將 `accruedInterest` 滾入 `balance`。
- **向後相容驗證**：當年投＋年複利＋期初＋零費用＋零遞增時，每年末精準等價於 `(prev + yearlyContribution) * (1 + r)`，與舊版 `interest_calculator.py` 結果完全一致。

### 2.3 衍生指標定義
- **實質購買力（折合今日物價）**：$\text{realBalance}_t = \frac{\text{nominalBalance}_t}{(1 + \text{inflationRate}/100)^t}$。
- **內扣費用總損耗（`feeDrag`）**：同步以 `expenseRatio = 0` 重跑取得 `grossNominalBalance`，差額 `grossNominalBalance - nominalBalance` 即為複利放大的費用總損耗。
- **複利黃金交叉（`crossoverYear`）**：首度出現 `annualContribution > 0 && annualInterest >= annualContribution` 的年份。
- **預估月領被動收入**：名目為 `nominalBalance * (withdrawalRate / 100) / 12`，實質（折合今日物價）為 `realBalance * (withdrawalRate / 100) / 12`。

### 2.4 目標反推與 FIRE 演算法（`js/goalSeek.js`）
- **`solveRequiredContribution`**：在固定年期、報酬率、通膨與費用條件下，以 60 輪二分搜尋法（Binary Search）精準求得每期應投金額（同時支援名目目標與實質購買力目標）。
- **`solveTimeToGoal`**：逐月模擬最長至 `maxYears = 80` 年，精確回傳達標所需 `years` 與 `months`。
- **`calculateFireNumber`**：$\text{FIRE 門檻} = \frac{\text{期望月生活費} \times 12}{\text{安全提領率}}$（採今日購買力基準）。

---

## 3. 資料持久化與分享 Schema（`js/persistence.js`）

### 3.1 URL Query Parameters
所有參數皆即時靜默同步至網址列（`history.replaceState`），方便直接複製分享：

| Query Key | 對應欄位 | 值格式 |
| :--- | :--- | :--- |
| `p` | `initialPrincipal` | 數字 |
| `c` | `contributionAmount` | 數字 |
| `cf` | `contributionFrequency` | `m` (monthly) / `y` (yearly) |
| `r` | `annualRate` | 數字 |
| `comp` | `compoundingFrequency` | `m` / `q` / `y` |
| `t` | `contributionTiming` | `b` (beginning) / `e` (end) |
| `y` | `years` | 整數 |
| `inf` | `inflationRate` | 數字 |
| `fee` | `expenseRatio` | 數字 |
| `g` | `annualContributionGrowth` | 數字 |
| `wr` | `withdrawalRate` | 數字 |
| `cur` | `currency` | `TWD` \| `USD` \| `MYR` \| `CNY` \| `SGD` \| `HKD` \| `JPY` \| `EUR` |
| `tab` | `activeTab` | `compare` \| `goal`（預設 `calculator` 省略） |

### 3.2 `localStorage` Keys
- `compound_calc_saved_plans_v2`：最多保存 12 筆使用者命名方案（`{ id, name, createdAt, currency, params }`）。
- `compound_calc_theme_v2`：`'dark'` 或 `'light'`（初次造訪會參考 `prefers-color-scheme`）。
- `compound_calc_mobile_mode_v1`：`'simple'` 或 `'full'`（手機 `≤ 768px` 預設進入新手簡約版；若網址帶入 `tab=compare` 或 `tab=goal` 則自動以 `'full'` 開啟）。

### 3.3 CSV 匯出格式
- 輸出前綴加上 UTF-8 BOM（`\uFEFF`），確保 macOS / Windows 版 Excel 直接雙擊開啟繁體中文欄位不會亂碼。

---

## 4. UI 設計系統與版面規範（`styles/main.css` & `js/charts.js`）

### 4.1 語意色彩系統
| 變數 | 色碼 | 金融語意 |
| :--- | :--- | :--- |
| `--accent-indigo` | `#6366f1` | 投入本金 / 主互動控件 |
| `--accent-emerald` | `#10b981` | 複利淨報酬 / 黃金交叉 / 正向差距 |
| `--accent-amber` | `#f59e0b` | 實質購買力 / 通膨折現曲線 |
| `--accent-cyan` | `#06b6d4` | FIRE 月領被動收入 |
| `--accent-rose` | `#f43f5e` | 費用損耗 / 零費用對照線 / 負向差距 |

### 4.2 關鍵排版決策
- **3 + 2 雙層 KPI 卡片**：第一排依「自掏腰包本金 ＋ 複利獲利 ＝ 期末名目總資產」呈現核心資產等式；第二排呈現「折合今日實質購買力」與「折合今日月領被動收入」。
- **左側控制面板獨立滾動**：桌面版（`> 960px`）`.control-panel` 設為 `position: sticky; top: 78px; max-height: calc(100vh - 92px); overflow-y: auto; overscroll-behavior: contain;`，讓左側調參與右側看圖表互不卡住。
- **第三頁同頁雙向編輯**：Tab 3 左側內建可編輯基準投資條件，與 Tab 1 共用 `state.params` 雙向即時同步。
- **行動端新手簡約版（`≤ 768px`）**：透過 `@media (max-width: 768px)` 搭配 `:root:not([data-mobile-mode='full'])` 自動啟用（桌面版 `> 768px` 完全不受影響）。
  - 簡約版提供單排頁首、上方吸頂即時結果摘要卡（`#mobileSimpleHero`）、橫向快速情境膠囊、4 個核心輸入、乾淨 2 色堆疊面積圖，以及底部「展開完整專業版」入口。
  - 切換至手機完整版（`data-mobile-mode="full"`）時，頁首改為 `position: static` 避免佔據畫面，並在頂部（`#mobileFullBanner`）與底部（`.mobile-full-bottom`）皆提供醒目的「`← 切回簡約版`」按鈕。
- **自研互動 SVG 圖表**：
  - 使用固定邏輯 `viewBox` 實現響應式縮放。
  - `computeNiceScale()` 自動計算友善 Y 軸刻度，`getYearTickStep()` 動態調整 X 軸年份間距避免重疊。
  - **桌機 vs 觸控雙模式 Tooltip**（`bindChartInteractions`）：桌機滑鼠懸停時由 `positionTooltip()` 自動計算浮動位置與右緣反轉；手機／觸控裝置（`@media (max-width: 768px), (hover: none)`）則改為停靠於圖表正下方（`position: static`），完全不遮擋線圖，支援 `touchstart`/`touchmove`、卡片右上角 `✕` 關閉與點擊圖表外自動收起，並透過 `AbortController` 避免重繪造成事件監聽洩漏。

---

## 5. 常見迭代擴充手冊（Playbook）

### 5.1 新增支援的貨幣類型
1. 在 `js/format.js` 的 `CURRENCIES` 新增幣別設定（`code`、`symbol`、`label`、`unitStyle: 'zh' | 'en'`）。
2. 在 `index.html` 的 `#currencySelect` 加入對應 `<option>`。
3. 在 `tests/finance.test.mjs` 補上格式化與 URL 編解碼斷言。
（`js/persistence.js`、`js/charts.js`、`js/app.js` 皆會自動沿用 `CURRENCIES` 設定，不需額外修改。）

### 5.2 新增快速試算範本或比較範本
- 編輯 `js/presets.js` 中的 `CALCULATOR_PRESETS` 或 `createScenarioTemplate()` 即可自動渲染。

### 5.3 新增進階財務參數（例如：資本利得稅率、股息稅或單次大額投入）
1. 在 `js/finance.js` 的 `DEFAULT_PARAMS` 與 `sanitizeParams()` 定義新欄位與安全範圍。
2. 於 `runNominalLoop()` / `simulateCompoundInterest()` 實作對應數學邏輯，並在 `tests/finance.test.mjs` 新增數學驗證案例。
3. 在 `js/persistence.js` 的 `decodeStateFromSearch()` 與 `encodeStateToQuery()` 補上短參數鍵名，並保持對舊分享連結的預設值向後相容。
4. 在 `index.html` 新增控制項並於 `js/app.js` 綁定更新與渲染。

### 5.4 新增圖表模式或新功能分頁
1. 於 `index.html` 的 `.nav-tabs` 新增分頁按鈕（`data-tab="<name>"`）與對應 `<section id="panel-<name>" class="tab-panel">`。
2. 於 `js/persistence.js` 的 `tabMap` 註冊分頁名稱以支援網址直連。
3. 若需新圖表，在 `js/charts.js` 依循 `renderMainChart` 模式新增純渲染函式，並於 `js/app.js` 的 `setActiveTab()` 中觸發渲染。

---

## 6. 測試與 CI/CD 流程

- **測試**：執行 `node --test tests/finance.test.mjs`（不需安裝任何測試套件，直接採用 Node 內建 `node:test` 與 `node:assert/strict`）。
- **部署**：`.github/workflows/static.yml` 監聽 `master` 分支推送，透過 GitHub Actions（`checkout@v4` → `configure-pages@v5` → `upload-pages-artifact@v3` → `deploy-pages@v4`）直接發布整個 repo 靜態檔至 GitHub Pages。
- **靜態資源快取破除（Cache Busting）**：`index.html` 載入 `favicon.svg`、`styles/main.css` 與 `js/app.js` 時附加 `?v=` 版本參數（例如 `?v=20270101b`），確保手機瀏覽器與主畫面捷徑（Home Screen Shortcut）重整後立即取得最新版本。
- **文件同步維護**：每次完成架構或功能迭代後，須同步更新 `docs/ARCHITECTURE.md`、`AGENTS.md` 與 `README.md`，保持跨 Session 知識庫與程式碼一致。
