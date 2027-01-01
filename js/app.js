import { DEFAULT_PARAMS, sanitizeParams, simulateCompoundInterest } from './finance.js';
import { calculateFireNumber, solveRequiredContribution, solveTimeToGoal } from './goalSeek.js';
import {
  escapeHtml,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  formatPercent,
  getCurrencySymbol,
  normalizeCurrency,
} from './format.js';
import {
  buildYearlyCsv,
  decodeStateFromSearch,
  encodeStateToQuery,
  loadMobileViewMode,
  loadSavedPlans,
  loadSavedTheme,
  saveMobileViewMode,
  savePlansToStorage,
  saveTheme,
} from './persistence.js';
import { CALCULATOR_PRESETS, createScenarioTemplate } from './presets.js';
import { renderCompareChart, renderMainChart } from './charts.js';

// ==================== APPLICATION STATE ====================
const initialUrlState = decodeStateFromSearch(window.location.search);

const state = {
  params: { ...initialUrlState.params },
  currency: initialUrlState.currency,
  activeTab: initialUrlState.tab,
  theme: loadSavedTheme(),
  mobileMode:
    initialUrlState.tab !== 'calculator' ? 'full' : loadMobileViewMode(), // 'simple' | 'full'

  // Chart & table UI state
  chartType: 'area', // 'area' | 'bar'
  showRealLine: true,
  showGrossLine: false,
  tableFilter: 'all', // 'all' | 'milestone'
  tableExpanded: true,

  // Saved plans
  savedPlans: loadSavedPlans(),

  // Compare state
  scenarios: createScenarioTemplate('rate', initialUrlState.params),
  compareMetric: 'nominal', // 'nominal' | 'real'

  // Goal & FIRE state
  goalMode: 'target', // 'target' | 'fire'
  goalAmount: 10000000,
  goalBasis: 'real', // 'real' | 'nominal'
  fireMonthlyIncome: 50000,

  // Cached latest results
  lastResult: null,
  lastGoalRequiredContrib: null,
  lastGoalTimeYears: null,
};

// ==================== DOM REFERENCES ====================
const $ = (id) => document.getElementById(id);

const els = {
  currencySelect: $('currencySelect'),
  btnBackToSimple: $('btnBackToSimple'),
  btnBackToSimpleBottom: $('btnBackToSimpleBottom'),
  btnSwitchToFull: $('btnSwitchToFull'),
  btnMobileShare: $('btnMobileShare'),
  mobileSimpleHero: $('mobileSimpleHero'),
  mobileHeroTitle: $('mobileHeroTitle'),
  mobileHeroMultiple: $('mobileHeroMultiple'),
  mobileHeroNominal: $('mobileHeroNominal'),
  mobileHeroReal: $('mobileHeroReal'),
  mobileHeroPrincipal: $('mobileHeroPrincipal'),
  mobileHeroInterest: $('mobileHeroInterest'),
  mobileSimpleFooter: $('mobileSimpleFooter'),
  themeIcon: $('themeIcon'),
  btnThemeToggle: $('btnThemeToggle'),
  btnShareUrl: $('btnShareUrl'),
  btnExportCsvTop: $('btnExportCsvTop'),
  btnExportCsvTable: $('btnExportCsvTable'),
  btnResetDefaults: $('btnResetDefaults'),
  presetGrid: $('presetGrid'),

  // Core inputs & sliders
  inputPrincipal: $('inputPrincipal'),
  rangePrincipal: $('rangePrincipal'),
  hintPrincipal: $('hintPrincipal'),

  inputContribution: $('inputContribution'),
  rangeContribution: $('rangeContribution'),
  labelContribution: $('labelContribution'),
  hintContribution: $('hintContribution'),

  inputAnnualRate: $('inputAnnualRate'),
  rangeAnnualRate: $('rangeAnnualRate'),
  hintAnnualRate: $('hintAnnualRate'),

  inputYears: $('inputYears'),
  rangeYears: $('rangeYears'),
  hintYears: $('hintYears'),

  // Advanced inputs & sliders
  inputInflation: $('inputInflation'),
  rangeInflation: $('rangeInflation'),
  hintInflation: $('hintInflation'),

  inputExpenseRatio: $('inputExpenseRatio'),
  rangeExpenseRatio: $('rangeExpenseRatio'),
  hintExpenseRatio: $('hintExpenseRatio'),

  inputContribGrowth: $('inputContribGrowth'),
  rangeContribGrowth: $('rangeContribGrowth'),
  hintContribGrowth: $('hintContribGrowth'),

  inputWithdrawalRate: $('inputWithdrawalRate'),
  rangeWithdrawalRate: $('rangeWithdrawalRate'),
  hintWithdrawalRate: $('hintWithdrawalRate'),

  effectiveRateBadge: $('effectiveRateBadge'),
  advancedSummaryBadges: $('advancedSummaryBadges'),

  // Saved plans
  savePlanForm: $('savePlanForm'),
  inputPlanName: $('inputPlanName'),
  savedPlanList: $('savedPlanList'),

  // KPIs
  kpiPrincipalShare: $('kpiPrincipalShare'),
  kpiPrincipalValue: $('kpiPrincipalValue'),
  kpiPrincipalExact: $('kpiPrincipalExact'),
  kpiPrincipalBreakdown: $('kpiPrincipalBreakdown'),

  kpiMultiple: $('kpiMultiple'),
  kpiFinalNominal: $('kpiFinalNominal'),
  kpiFinalNominalExact: $('kpiFinalNominalExact'),
  kpiNominalNote: $('kpiNominalNote'),

  kpiCompoundShare: $('kpiCompoundShare'),
  kpiTotalInterest: $('kpiTotalInterest'),
  kpiTotalInterestExact: $('kpiTotalInterestExact'),
  kpiReturnPct: $('kpiReturnPct'),

  kpiInflationBadge: $('kpiInflationBadge'),
  kpiFinalReal: $('kpiFinalReal'),
  kpiFinalRealExact: $('kpiFinalRealExact'),
  kpiInflationErosion: $('kpiInflationErosion'),

  kpiWithdrawalBadge: $('kpiWithdrawalBadge'),
  kpiPassiveReal: $('kpiPassiveReal'),
  kpiPassiveNominal: $('kpiPassiveNominal'),
  kpiFeeDrag: $('kpiFeeDrag'),

  // Insight & composition
  insightMessage: $('insightMessage'),
  btnSendToCompare: $('btnSendToCompare'),
  compBarPrincipal: $('compBarPrincipal'),
  compBarInterest: $('compBarInterest'),
  legendPrincipalPct: $('legendPrincipalPct'),
  legendInterestPct: $('legendInterestPct'),
  legendFeeNote: $('legendFeeNote'),

  // Chart & Table
  chkShowRealLine: $('chkShowRealLine'),
  chkShowGrossLine: $('chkShowGrossLine'),
  chartTypeSwitch: $('chartTypeSwitch'),
  mainChartStage: $('mainChartStage'),
  mainChartContainer: $('mainChartContainer'),
  mainChartTooltip: $('mainChartTooltip'),

  tableFilterSwitch: $('tableFilterSwitch'),
  btnToggleTable: $('btnToggleTable'),
  yearlyTableWrap: $('yearlyTableWrap'),
  yearlyTableBody: $('yearlyTableBody'),
  formulaGrid: $('formulaGrid'),

  // Compare
  btnSyncScenarios: $('btnSyncScenarios'),
  scenarioCardsGrid: $('scenarioCardsGrid'),
  compareMetricSwitch: $('compareMetricSwitch'),
  compareChartStage: $('compareChartStage'),
  compareChartContainer: $('compareChartContainer'),
  compareChartTooltip: $('compareChartTooltip'),
  compareTableBody: $('compareTableBody'),

  // Goal & FIRE
  goalModeSwitch: $('goalModeSwitch'),
  goalTargetInputs: $('goalTargetInputs'),
  goalFireInputs: $('goalFireInputs'),
  inputGoalAmount: $('inputGoalAmount'),
  rangeGoalAmount: $('rangeGoalAmount'),
  hintGoalAmount: $('hintGoalAmount'),
  goalBasisSwitch: $('goalBasisSwitch'),
  inputFireMonthly: $('inputFireMonthly'),
  rangeFireMonthly: $('rangeFireMonthly'),
  hintFireMonthly: $('hintFireMonthly'),
  inputFireSwr: $('inputFireSwr'),
  rangeFireSwr: $('rangeFireSwr'),
  hintFireSwr: $('hintFireSwr'),
  goalNetRateBadge: $('goalNetRateBadge'),
  goalFreqSwitch: $('goalFreqSwitch'),
  goalLabelContribution: $('goalLabelContribution'),
  goalInputPrincipal: $('goalInputPrincipal'),
  goalInputContribution: $('goalInputContribution'),
  goalInputAnnualRate: $('goalInputAnnualRate'),
  goalInputYears: $('goalInputYears'),
  goalInputInflation: $('goalInputInflation'),
  goalInputExpenseRatio: $('goalInputExpenseRatio'),

  goalHeadlineTitle: $('goalHeadlineTitle'),
  goalHeadlineSub: $('goalHeadlineSub'),
  goalProgressBadge: $('goalProgressBadge'),
  goalProgressFill: $('goalProgressFill'),
  goalCurrentProjected: $('goalCurrentProjected'),
  goalTargetDisplay: $('goalTargetDisplay'),
  goalReqLabel: $('goalReqLabel'),
  goalReqValue: $('goalReqValue'),
  goalReqSub: $('goalReqSub'),
  btnApplyRequiredContrib: $('btnApplyRequiredContrib'),
  goalTimeValue: $('goalTimeValue'),
  goalTimeSub: $('goalTimeSub'),
  btnApplyRequiredYears: $('btnApplyRequiredYears'),
  goalSensitivityBody: $('goalSensitivityBody'),

  toast: $('toast'),
};

// ==================== UTILITIES ====================
let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('visible');
  }, 2400);
}

function updateSliderFill(slider) {
  if (!slider) return;
  const min = Number(slider.min) || 0;
  const max = Number(slider.max) || 100;
  const val = Math.min(max, Math.max(min, Number(slider.value) || 0));
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  slider.style.background = `linear-gradient(to right, var(--accent-indigo) 0%, var(--accent-indigo) ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`;
}

function syncUrlSilently() {
  try {
    const qs = encodeStateToQuery({
      params: state.params,
      currency: state.currency,
      tab: state.activeTab,
    });
    const newUrl = `${window.location.pathname}?${qs}`;
    window.history.replaceState(null, '', newUrl);
  } catch {
    // Ignore in restricted iframe/file contexts
  }
}

const mobileMediaQuery = window.matchMedia('(max-width: 768px)');

function isMobileSimpleActive() {
  return mobileMediaQuery.matches && state.mobileMode !== 'full';
}

function applyMobileMode(mode, { persist = true } = {}) {
  state.mobileMode = mode === 'full' ? 'full' : 'simple';
  document.documentElement.setAttribute('data-mobile-mode', state.mobileMode);
  if (persist) {
    saveMobileViewMode(state.mobileMode);
  }
  if (state.mobileMode === 'simple' && state.activeTab !== 'calculator') {
    setActiveTab('calculator');
  } else {
    renderMainCalculator();
  }
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  saveTheme(theme);
  els.themeIcon.innerHTML =
    theme === 'dark'
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
}

function setActiveTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tab}`);
  });
  syncUrlSilently();

  if (tab === 'compare') {
    renderCompareView();
  } else if (tab === 'goal') {
    renderGoalView();
  } else {
    renderMainCalculator();
  }
}

// ==================== SYNC CONTROLS <-> STATE ====================
function syncInputsFromState() {
  const p = state.params;
  const symbol = getCurrencySymbol(state.currency);

  document.querySelectorAll('.currency-symbol').forEach((el) => {
    el.textContent = symbol;
  });

  if (els.currencySelect) {
    els.currencySelect.value = state.currency;
  }

  // Update contribution slider range based on frequency
  if (p.contributionFrequency === 'yearly') {
    els.labelContribution.textContent = '每年持續投入';
    els.rangeContribution.max = '1000000';
    els.rangeContribution.step = '10000';
  } else {
    els.labelContribution.textContent = '每月持續投入';
    els.rangeContribution.max = '100000';
    els.rangeContribution.step = '1000';
  }

  const pairs = [
    [els.inputPrincipal, els.rangePrincipal, p.initialPrincipal],
    [els.inputContribution, els.rangeContribution, p.contributionAmount],
    [els.inputAnnualRate, els.rangeAnnualRate, p.annualRate],
    [els.inputYears, els.rangeYears, p.years],
    [els.inputInflation, els.rangeInflation, p.inflationRate],
    [els.inputExpenseRatio, els.rangeExpenseRatio, p.expenseRatio],
    [els.inputContribGrowth, els.rangeContribGrowth, p.annualContributionGrowth],
    [els.inputWithdrawalRate, els.rangeWithdrawalRate, p.withdrawalRate],
  ];

  for (const [numEl, rangeEl, val] of pairs) {
    if (document.activeElement !== numEl) {
      numEl.value = String(val);
    }
    rangeEl.value = String(val);
    updateSliderFill(rangeEl);
  }

  // Segmented controls
  document.querySelectorAll('.segmented[data-param]').forEach((group) => {
    const paramKey = group.dataset.param;
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === p[paramKey]);
    });
  });

  // Field hints
  els.hintPrincipal.textContent = formatCompactCurrency(p.initialPrincipal, state.currency);
  els.hintContribution.textContent = `${formatCompactCurrency(p.contributionAmount, state.currency)} / ${p.contributionFrequency === 'monthly' ? '月' : '年'}`;
  els.hintAnnualRate.textContent = `${p.annualRate.toFixed(1)}%`;
  els.hintYears.textContent = `${p.years} 年`;
  els.hintInflation.textContent = `${p.inflationRate.toFixed(1)}%`;
  els.hintExpenseRatio.textContent = `${p.expenseRatio.toFixed(2)}%`;
  els.hintContribGrowth.textContent = `${p.annualContributionGrowth.toFixed(1)}%`;
  els.hintWithdrawalRate.textContent = `${p.withdrawalRate.toFixed(2)}%`;

  const netRate = p.annualRate - p.expenseRatio;
  els.effectiveRateBadge.textContent = `淨年化 ${netRate.toFixed(2)}%`;

  els.advancedSummaryBadges.innerHTML = [
    `通膨 ${p.inflationRate.toFixed(1)}%`,
    `費用 ${p.expenseRatio.toFixed(2)}%`,
    `年遞增 ${p.annualContributionGrowth.toFixed(1)}%`,
    `提領 ${p.withdrawalRate.toFixed(1)}%`,
  ]
    .map((txt) => `<span class="mini-badge tabular">${escapeHtml(txt)}</span>`)
    .join('');
}

// ==================== RENDER TAB 1: MAIN CALCULATOR ====================
function renderMainCalculator() {
  syncInputsFromState();
  const result = simulateCompoundInterest(state.params);
  state.lastResult = result;
  const { summary, rows, series, params } = result;
  const cur = state.currency;

  const interestPct = Math.max(0, Math.min(100, summary.compoundShare));
  const principalPct = Math.max(0, 100 - interestPct);
  const totalPeriodicContrib = Math.max(0, summary.totalPrincipal - params.initialPrincipal);

  // KPI 1: Total Principal (Out-of-pocket)
  els.kpiPrincipalShare.textContent = `本金佔 ${formatPercent(principalPct, 1)}`;
  els.kpiPrincipalValue.textContent = formatCompactCurrency(summary.totalPrincipal, cur);
  els.kpiPrincipalExact.textContent = formatCurrency(summary.totalPrincipal, cur);
  els.kpiPrincipalBreakdown.textContent = `起始 ${formatCompactCurrency(params.initialPrincipal, cur)} ＋ 持續投入 ${formatCompactCurrency(totalPeriodicContrib, cur)}`;

  // KPI 2: Total Interest
  els.kpiTotalInterest.textContent = formatCompactCurrency(summary.totalInterest, cur);
  els.kpiTotalInterestExact.textContent = formatCurrency(summary.totalInterest, cur);
  els.kpiCompoundShare.textContent = `複利佔 ${formatPercent(summary.compoundShare, 1)}`;
  els.kpiReturnPct.textContent = `累計報酬率：${formatPercent(summary.totalReturnPct, 1)}`;

  // KPI 3: Final Nominal
  els.kpiFinalNominal.textContent = formatCompactCurrency(summary.finalNominal, cur);
  els.kpiFinalNominalExact.textContent = formatCurrency(summary.finalNominal, cur);
  els.kpiMultiple.textContent = `成長 ${summary.multiple.toFixed(2)} 倍`;
  els.kpiNominalNote.textContent = `第 ${params.years} 年末帳面總資產`;

  // KPI 4: Real Purchasing Power (Today's dollars)
  els.kpiInflationBadge.textContent = `通膨 ${params.inflationRate.toFixed(1)}%`;
  els.kpiFinalReal.textContent = formatCompactCurrency(summary.finalReal, cur);
  els.kpiFinalRealExact.textContent = `相當於現在 ${formatCurrency(summary.finalReal, cur)}`;
  els.kpiInflationErosion.textContent =
    params.inflationRate > 0
      ? `受通膨影響，購買力折減：-${formatCompactCurrency(summary.inflationErosion, cur)}`
      : '未計入通膨折現（與名目金額相同）';

  // KPI 5: Passive Income & Fee Drag
  els.kpiWithdrawalBadge.textContent = `${params.withdrawalRate}% 法則`;
  els.kpiPassiveReal.textContent = `${formatCompactCurrency(summary.monthlyPassiveReal, cur)} / 月`;
  els.kpiPassiveNominal.textContent = `未來名目：${formatCurrency(summary.monthlyPassiveNominal, cur)} / 月`;
  els.kpiFeeDrag.textContent =
    summary.totalFeeDrag > 0
      ? `內扣費用總損耗：-${formatCompactCurrency(summary.totalFeeDrag, cur)}`
      : '內扣費用：0（無費用損耗）';

  // Mobile Simplified Sticky Hero Summary
  els.mobileHeroTitle.textContent = `${params.years} 年後預估總資產`;
  els.mobileHeroMultiple.textContent = `成長 ${summary.multiple.toFixed(2)} 倍`;
  els.mobileHeroNominal.textContent = formatCompactCurrency(summary.finalNominal, cur);
  els.mobileHeroReal.textContent =
    params.inflationRate > 0
      ? `折合今日約 ${formatCompactCurrency(summary.finalReal, cur)}`
      : '';
  els.mobileHeroPrincipal.textContent = formatCompactCurrency(summary.totalPrincipal, cur);
  els.mobileHeroInterest.textContent = `+${formatCompactCurrency(summary.totalInterest, cur)}`;

  // Insight & Composition Bar
  els.compBarPrincipal.style.width = `${principalPct.toFixed(1)}%`;
  els.compBarInterest.style.width = `${interestPct.toFixed(1)}%`;
  els.legendPrincipalPct.textContent = `${formatPercent(principalPct, 1)}（${formatCompactCurrency(summary.totalPrincipal, cur)}）`;
  els.legendInterestPct.textContent = `${formatPercent(interestPct, 1)}（${formatCompactCurrency(summary.totalInterest, cur)}）`;

  if (summary.crossoverYear !== null) {
    els.insightMessage.innerHTML = `<span class="pill pill-emerald">複利黃金交叉</span> <span>第 <strong>${summary.crossoverYear}</strong> 年起，當年利息收益首度超越當年投入本金，資產進入自動雪球加速期！</span>`;
  } else if (params.contributionAmount === 0) {
    els.insightMessage.innerHTML = `<span class="pill pill-indigo">單筆複利</span> <span>單筆本金經過 <strong>${params.years}</strong> 年複利滾存，資產成長為原本的 <strong>${summary.multiple.toFixed(2)} 倍</strong>。</span>`;
  } else {
    els.insightMessage.innerHTML = `<span class="pill pill-amber">累積蓄力期</span> <span>在目前 <strong>${params.years}</strong> 年期限內尚未達到複利黃金交叉（延長投資年期或提高報酬率可更快觸發）。</span>`;
  }

  els.legendFeeNote.textContent =
    summary.totalFeeDrag > 0
      ? `內扣費用 ${params.expenseRatio.toFixed(2)}% 累計減少資產 ${formatCompactCurrency(summary.totalFeeDrag, cur)}`
      : '';

  // Chart (use uncluttered stacked area chart in mobile simplified mode)
  const simpleMobile = isMobileSimpleActive();
  renderMainChart({
    container: els.mainChartContainer,
    stageEl: els.mainChartStage,
    tooltipEl: els.mainChartTooltip,
    series,
    rows,
    chartType: simpleMobile ? 'area' : state.chartType,
    showRealLine: simpleMobile ? false : state.showRealLine,
    showGrossLine: simpleMobile ? false : state.showGrossLine,
    currency: cur,
    crossoverYear: summary.crossoverYear,
  });

  // Yearly Table
  const displayRows =
    state.tableFilter === 'milestone'
      ? rows.filter((r) => r.year === 1 || r.year % 5 === 0 || r.year === rows.length)
      : rows;

  els.yearlyTableBody.innerHTML = displayRows
    .map((r) => {
      const isCrossFirst = r.year === summary.crossoverYear;
      const badge = isCrossFirst
        ? ` <span class="pill pill-emerald" style="font-size:0.65rem;margin-left:4px">黃金交叉</span>`
        : '';
      return `
        <tr class="${isCrossFirst ? 'row-crossover' : ''}">
          <td><strong>第 ${r.year} 年</strong>${badge}</td>
          <td>${escapeHtml(formatCurrency(r.annualContribution, cur))}</td>
          <td>${escapeHtml(formatCurrency(r.cumulativePrincipal, cur))}</td>
          <td style="color:var(--accent-emerald);font-weight:600">+${escapeHtml(formatCurrency(r.annualInterest, cur))}</td>
          <td style="color:var(--accent-emerald)">${escapeHtml(formatCurrency(r.cumulativeInterest, cur))}</td>
          <td><strong>${escapeHtml(formatCurrency(r.nominalBalance, cur))}</strong></td>
          <td style="color:var(--accent-amber)">${escapeHtml(formatCurrency(r.realBalance, cur))}</td>
          <td>${formatPercent(r.compoundShare, 1)}</td>
        </tr>
      `;
    })
    .join('');

  // Dynamic Formula Box
  const freqLabel = params.contributionFrequency === 'monthly' ? '每月' : '每年';
  const timingLabel = params.contributionTiming === 'beginning' ? '期初投入（先投入再計息）' : '期末投入（先計息再投入）';
  const compLabel =
    params.compoundingFrequency === 'monthly'
      ? '月複利（每年結息 12 次）'
      : params.compoundingFrequency === 'quarterly'
        ? '季複利（每年結息 4 次）'
        : '年複利（每年結息 1 次）';

  els.formulaGrid.innerHTML = `
    <div class="formula-box">
      <div class="formula-box-title">1. 複利與投入規則</div>
      <p class="formula-box-body">
        採用<strong>${freqLabel}定投</strong>、<strong>${timingLabel}</strong>與<strong>${compLabel}</strong>。
        淨年化報酬率 = ${params.annualRate.toFixed(2)}% − ${params.expenseRatio.toFixed(2)}% = <strong>${summary.effectiveNetRate.toFixed(2)}%</strong>。
        ${params.annualContributionGrowth > 0 ? `投入金額每年自動遞增 ${params.annualContributionGrowth.toFixed(1)}%。` : ''}
      </p>
    </div>
    <div class="formula-box">
      <div class="formula-box-title">2. 通膨折現（實質購買力）</div>
      <p class="formula-box-body">
        第 t 年實質購買力 = 名目資產 ÷ (1 + ${params.inflationRate.toFixed(1)}%)ᵗ。
        用來衡量未來帳面金額折合「今日物價水準」的真實消費能力。
      </p>
    </div>
    <div class="formula-box">
      <div class="formula-box-title">3. FIRE 提領與黃金交叉</div>
      <p class="formula-box-body">
        預估月領被動收入 = 期末資產 × ${params.withdrawalRate.toFixed(2)}% ÷ 12。
        「複利黃金交叉」指當年利息收益首度大於或等於當年投入本金的關鍵年份。
      </p>
    </div>
  `;

  syncUrlSilently();
}

// ==================== RENDER TAB 2: MULTI-SCENARIO COMPARISON ====================
function renderCompareView() {
  const cur = state.currency;
  const symbol = getCurrencySymbol(cur);

  // Render editable scenario cards
  els.scenarioCardsGrid.innerHTML = state.scenarios
    .map((sc, idx) => {
      const sim = simulateCompoundInterest(sc.params);
      const val =
        state.compareMetric === 'real' ? sim.summary.finalReal : sim.summary.finalNominal;
      return `
        <div class="card scenario-card" style="--scenario-color: ${sc.color}" data-scenario-index="${idx}">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="legend-dot" style="background:${sc.color};width:12px;height:12px"></span>
            <input type="text" class="scenario-title-input" data-sc-field="name" value="${escapeHtml(sc.name)}" aria-label="方案名稱" />
          </div>

          <div class="scenario-stat-banner">
            <span class="field-label">${state.compareMetric === 'real' ? '期末實質購買力' : '期末名目總資產'}</span>
            <strong class="tabular" style="font-size:1.12rem;color:${sc.color}">${escapeHtml(formatCompactCurrency(val, cur))}</strong>
          </div>

          <div class="scenario-mini-grid">
            <div class="field-group">
              <label class="field-label">起始本金</label>
              <div class="input-box">
                <span class="input-adorn">${symbol}</span>
                <input type="number" class="input-number" data-sc-field="initialPrincipal" value="${sc.params.initialPrincipal}" min="0" step="10000" />
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">${sc.params.contributionFrequency === 'monthly' ? '每月投入' : '每年投入'}</label>
              <div class="input-box">
                <span class="input-adorn">${symbol}</span>
                <input type="number" class="input-number" data-sc-field="contributionAmount" value="${sc.params.contributionAmount}" min="0" step="1000" />
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">年化報酬率</label>
              <div class="input-box">
                <input type="number" class="input-number" data-sc-field="annualRate" value="${sc.params.annualRate}" min="-20" max="50" step="0.5" />
                <span class="input-adorn">%</span>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">投資年期</label>
              <div class="input-box">
                <input type="number" class="input-number" data-sc-field="years" value="${sc.params.years}" min="1" max="80" step="1" />
                <span class="input-adorn">年</span>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">內扣費用率</label>
              <div class="input-box">
                <input type="number" class="input-number" data-sc-field="expenseRatio" value="${sc.params.expenseRatio}" min="0" max="10" step="0.05" />
                <span class="input-adorn">%</span>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">年通膨率</label>
              <div class="input-box">
                <input type="number" class="input-number" data-sc-field="inflationRate" value="${sc.params.inflationRate}" min="0" max="20" step="0.1" />
                <span class="input-adorn">%</span>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  updateCompareOutputs();
}

function updateCompareOutputs() {
  const cur = state.currency;
  const scenariosWithResults = state.scenarios.map((scenario) => ({
    scenario,
    result: simulateCompoundInterest(scenario.params),
  }));

  // Update stat banners inside cards without rebuilding inputs
  scenariosWithResults.forEach((item, idx) => {
    const card = els.scenarioCardsGrid.querySelector(`[data-scenario-index="${idx}"]`);
    if (card) {
      const val =
        state.compareMetric === 'real'
          ? item.result.summary.finalReal
          : item.result.summary.finalNominal;
      const strong = card.querySelector('.scenario-stat-banner strong');
      const label = card.querySelector('.scenario-stat-banner .field-label');
      if (strong) strong.textContent = formatCompactCurrency(val, cur);
      if (label) label.textContent = state.compareMetric === 'real' ? '期末實質購買力' : '期末名目總資產';
    }
  });

  renderCompareChart({
    container: els.compareChartContainer,
    stageEl: els.compareChartStage,
    tooltipEl: els.compareChartTooltip,
    scenariosWithResults,
    metric: state.compareMetric,
    currency: cur,
  });

  const baseVal =
    state.compareMetric === 'real'
      ? scenariosWithResults[0].result.summary.finalReal
      : scenariosWithResults[0].result.summary.finalNominal;

  const bestVal = Math.max(
    ...scenariosWithResults.map((x) =>
      state.compareMetric === 'real' ? x.result.summary.finalReal : x.result.summary.finalNominal,
    ),
  );

  els.compareTableBody.innerHTML = scenariosWithResults
    .map((item, idx) => {
      const { summary, params } = item.result;
      const metricVal =
        state.compareMetric === 'real' ? summary.finalReal : summary.finalNominal;
      const diff = metricVal - baseVal;
      const isWinner = metricVal === bestVal && bestVal > 0;
      const diffCell =
        idx === 0
          ? '<span style="color:var(--text-muted)">基準</span>'
          : `<span style="color:${diff >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'};font-weight:600">${diff >= 0 ? '+' : ''}${escapeHtml(formatCompactCurrency(diff, cur))}</span>`;

      return `
        <tr>
          <td>
            <span class="legend-item">
              <span class="legend-dot" style="background:${item.scenario.color}"></span>
              <strong>${escapeHtml(item.scenario.name)}</strong>
              ${isWinner ? '<span class="pill pill-emerald" style="font-size:0.65rem">最高</span>' : ''}
            </span>
          </td>
          <td>${params.annualRate.toFixed(1)}% / ${summary.effectiveNetRate.toFixed(2)}%</td>
          <td>${params.years} 年</td>
          <td>${escapeHtml(formatCurrency(summary.totalPrincipal, cur))}</td>
          <td><strong>${escapeHtml(formatCurrency(summary.finalNominal, cur))}</strong></td>
          <td style="color:var(--accent-amber)">${escapeHtml(formatCurrency(summary.finalReal, cur))}</td>
          <td>${diffCell}</td>
          <td style="color:var(--accent-cyan)">${escapeHtml(formatCurrency(summary.monthlyPassiveReal, cur))}</td>
          <td>${summary.crossoverYear ? `第 ${summary.crossoverYear} 年` : '未達標'}</td>
        </tr>
      `;
    })
    .join('');
}

// ==================== RENDER TAB 3: GOAL SEEK & FIRE ====================
function renderGoalView() {
  const cur = state.currency;
  const p = state.params;
  const isFire = state.goalMode === 'fire';
  const useReal = isFire ? true : state.goalBasis === 'real';

  els.goalTargetInputs.style.display = isFire ? 'none' : 'flex';
  els.goalFireInputs.style.display = isFire ? 'flex' : 'none';

  // Sync sliders & hints
  els.hintGoalAmount.textContent = formatCompactCurrency(state.goalAmount, cur);
  els.rangeGoalAmount.value = String(state.goalAmount);
  updateSliderFill(els.rangeGoalAmount);

  const multiplier = Math.round(100 / Math.max(0.5, p.withdrawalRate));
  els.hintFireMonthly.textContent = `${formatCompactCurrency(state.fireMonthlyIncome, cur)} / 月`;
  els.hintFireSwr.textContent = `${p.withdrawalRate.toFixed(2)}%（約 ${multiplier} 倍年支出）`;
  if (document.activeElement !== els.inputFireSwr) {
    els.inputFireSwr.value = String(p.withdrawalRate);
  }
  els.rangeFireMonthly.value = String(state.fireMonthlyIncome);
  els.rangeFireSwr.value = String(p.withdrawalRate);
  updateSliderFill(els.rangeFireMonthly);
  updateSliderFill(els.rangeFireSwr);

  // Sync bidirectional base-parameter inputs on Goal tab
  const netRate = p.annualRate - p.expenseRatio;
  els.goalNetRateBadge.textContent = `淨年化 ${netRate.toFixed(2)}%`;
  els.goalLabelContribution.textContent =
    p.contributionFrequency === 'monthly' ? '目前每月投入' : '目前每年投入';
  els.goalFreqSwitch.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === p.contributionFrequency);
  });

  const goalInputPairs = [
    [els.goalInputPrincipal, p.initialPrincipal],
    [els.goalInputContribution, p.contributionAmount],
    [els.goalInputAnnualRate, p.annualRate],
    [els.goalInputYears, p.years],
    [els.goalInputInflation, p.inflationRate],
    [els.goalInputExpenseRatio, p.expenseRatio],
  ];
  for (const [el, val] of goalInputPairs) {
    if (document.activeElement !== el) {
      el.value = String(val);
    }
  }

  const targetAmount = isFire
    ? calculateFireNumber(state.fireMonthlyIncome, p.withdrawalRate)
    : state.goalAmount;

  const baseSim = simulateCompoundInterest(p);
  const projected = useReal ? baseSim.summary.finalReal : baseSim.summary.finalNominal;
  const progressPct = targetAmount > 0 ? Math.min(100, (projected / targetAmount) * 100) : 100;

  // Progress Header
  if (isFire) {
    els.goalHeadlineTitle.textContent = `FIRE 財務自由目標門檻：${formatCompactCurrency(targetAmount, cur)}`;
    els.goalHeadlineSub.textContent = `以今日物價每月領取 ${formatCurrency(state.fireMonthlyIncome, cur)}、安全提領率 ${p.withdrawalRate.toFixed(2)}% 換算（已納入 ${p.inflationRate}% 通膨折現）`;
  } else {
    els.goalHeadlineTitle.textContent = `${useReal ? '實質購買力' : '名目資產'}目標進度：${formatCompactCurrency(targetAmount, cur)}`;
    els.goalHeadlineSub.textContent = `依目前條件投資 ${p.years} 年，預計可累積至 ${formatCompactCurrency(projected, cur)}`;
  }

  els.goalProgressBadge.textContent = `達成率 ${formatPercent(Math.min(999, targetAmount > 0 ? (projected / targetAmount) * 100 : 100), 1)}`;
  els.goalProgressBadge.className = `pill tabular ${progressPct >= 100 ? 'pill-emerald' : 'pill-indigo'}`;
  els.goalProgressFill.style.width = `${progressPct.toFixed(1)}%`;
  els.goalCurrentProjected.textContent = `目前 ${p.years} 年預估：${formatCurrency(projected, cur)}`;
  els.goalTargetDisplay.textContent = `目標門檻：${formatCurrency(targetAmount, cur)}`;

  // Solve 1: Required periodic contribution
  const contribSolved = solveRequiredContribution(p, targetAmount, useReal);
  const unitLabel = p.contributionFrequency === 'monthly' ? '每月' : '每年';
  els.goalReqLabel.textContent = `若要在 ${p.years} 年內達標，${unitLabel}需投入`;

  if (contribSolved.alreadyMet) {
    state.lastGoalRequiredContrib = 0;
    els.goalReqValue.textContent = `${formatCurrency(0, cur)} / ${p.contributionFrequency === 'monthly' ? '月' : '年'}`;
    els.goalReqSub.textContent = '僅靠現有起始本金複利即可在期限內達標！';
    els.btnApplyRequiredContrib.disabled = false;
  } else if (contribSolved.achievable) {
    const rounded = Math.ceil(contribSolved.requiredContribution / 100) * 100;
    state.lastGoalRequiredContrib = rounded;
    const diff = rounded - p.contributionAmount;
    els.goalReqValue.textContent = `${formatCurrency(rounded, cur)} / ${p.contributionFrequency === 'monthly' ? '月' : '年'}`;
    els.goalReqSub.textContent =
      diff > 0
        ? `比目前多投入 ${formatCurrency(diff, cur)}（達標時名目總資產 ${formatCompactCurrency(contribSolved.projectedNominal, cur)}）`
        : `比目前少投入 ${formatCurrency(Math.abs(diff), cur)} 即可達標`;
    els.btnApplyRequiredContrib.disabled = false;
  } else {
    state.lastGoalRequiredContrib = null;
    els.goalReqValue.textContent = '超出試算上限';
    els.goalReqSub.textContent = '請延長年期或調降目標金額';
    els.btnApplyRequiredContrib.disabled = true;
  }

  // Solve 2: Time to goal
  const timeSolved = solveTimeToGoal(p, targetAmount, useReal, 80);
  if (timeSolved.alreadyMet) {
    state.lastGoalTimeYears = 1;
    els.goalTimeValue.textContent = '已達成目標！';
    els.goalTimeSub.textContent = '目前起始本金已高於目標門檻';
    els.btnApplyRequiredYears.disabled = true;
  } else if (timeSolved.reachable) {
    state.lastGoalTimeYears = Math.max(1, Math.min(80, Math.ceil(timeSolved.totalMonths / 12)));
    const timeText =
      timeSolved.months > 0
        ? `${timeSolved.years} 年 ${timeSolved.months} 個月`
        : `${timeSolved.years} 年`;
    els.goalTimeValue.textContent = timeText;
    const yearDelta = timeSolved.totalMonths / 12 - p.years;
    els.goalTimeSub.textContent =
      yearDelta <= 0
        ? `比目前規劃的 ${p.years} 年提早約 ${Math.abs(yearDelta).toFixed(1)} 年達標`
        : `比目前規劃的 ${p.years} 年多需約 ${yearDelta.toFixed(1)} 年`;
    els.btnApplyRequiredYears.disabled = false;
  } else {
    state.lastGoalTimeYears = null;
    els.goalTimeValue.textContent = '超過 80 年';
    els.goalTimeSub.textContent = '建議提高投入金額或預期報酬率';
    els.btnApplyRequiredYears.disabled = true;
  }

  // Sensitivity Table across rates
  const baseRates = [4, 6, 8, 10, 12];
  if (!baseRates.includes(p.annualRate)) {
    baseRates.push(p.annualRate);
    baseRates.sort((a, b) => a - b);
  }

  els.goalSensitivityBody.innerHTML = baseRates
    .map((rate) => {
      const testParams = { ...p, annualRate: rate };
      const net = rate - p.expenseRatio;
      const req = solveRequiredContribution(testParams, targetAmount, useReal);
      const t = solveTimeToGoal(testParams, targetAmount, useReal, 80);
      const isCurrent = Math.abs(rate - p.annualRate) < 0.01;

      const reqText = req.alreadyMet
        ? `${formatCurrency(0, cur)}（本金已足）`
        : req.achievable
          ? `${formatCurrency(Math.ceil(req.requiredContribution / 100) * 100, cur)} / ${p.contributionFrequency === 'monthly' ? '月' : '年'}`
          : '超出上限';

      const timeText = t.alreadyMet
        ? '已達標'
        : t.reachable
          ? `${t.years} 年 ${t.months} 個月`
          : '> 80 年';

      return `
        <tr class="${isCurrent ? 'row-crossover' : ''}">
          <td><strong>${rate.toFixed(1)}%</strong>${isCurrent ? ' <span class="pill pill-indigo" style="font-size:0.65rem">目前</span>' : ''}</td>
          <td>${net.toFixed(2)}%</td>
          <td><strong>${escapeHtml(reqText)}</strong></td>
          <td>${escapeHtml(timeText)}</td>
        </tr>
      `;
    })
    .join('');
}

// ==================== SAVED PLANS & PRESETS ====================
function renderPresets() {
  els.presetGrid.innerHTML = CALCULATOR_PRESETS.map(
    (preset) => `
      <button type="button" class="preset-pill" data-preset-id="${preset.id}">
        <span class="preset-pill-title">${escapeHtml(preset.label)}</span>
        <span class="preset-pill-desc">${escapeHtml(preset.description)}</span>
      </button>
    `,
  ).join('');
}

function renderSavedPlans() {
  if (state.savedPlans.length === 0) {
    els.savedPlanList.innerHTML = `<p class="field-hint" style="margin:4px 0">尚無儲存方案，可在上方輸入名稱保存目前試算條件。</p>`;
    return;
  }

  els.savedPlanList.innerHTML = state.savedPlans
    .map((plan) => {
      const p = plan.params;
      const unit = p.contributionFrequency === 'monthly' ? '月' : '年';
      return `
        <div class="saved-plan-item" data-plan-id="${plan.id}">
          <div class="saved-plan-info" data-action="load" title="點擊載入此方案">
            <div class="saved-plan-name">${escapeHtml(plan.name)}</div>
            <div class="saved-plan-meta tabular">
              ${escapeHtml(formatCompactCurrency(p.initialPrincipal, plan.currency))} + ${escapeHtml(formatCompactCurrency(p.contributionAmount, plan.currency))}/${unit}・${p.annualRate}%・${p.years}年
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="delete" title="刪除此方案" aria-label="刪除此方案">✕</button>
        </div>
      `;
    })
    .join('');
}

// ==================== EXPORT & SHARE ====================
function exportCsv() {
  if (!state.lastResult) return;
  const csv = buildYearlyCsv(state.lastResult.rows, state.currency);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  link.href = url;
  link.download = `compound-interest-${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast('已匯出逐年資產明細 CSV 檔案');
}

async function copyShareUrl() {
  const qs = encodeStateToQuery({
    params: state.params,
    currency: state.currency,
    tab: state.activeTab,
  });
  const shareUrl = `${window.location.origin}${window.location.pathname}?${qs}`;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast('已複製試算分享連結至剪貼簿！');
      return;
    }
  } catch {
    // Fallback below
  }

  const temp = document.createElement('textarea');
  temp.value = shareUrl;
  temp.style.position = 'fixed';
  temp.style.opacity = '0';
  document.body.appendChild(temp);
  temp.select();
  document.execCommand('copy');
  document.body.removeChild(temp);
  showToast('已複製試算分享連結！');
}

// ==================== EVENT BINDING ====================
function bindNumericRangePair(numEl, rangeEl, paramKey) {
  numEl.addEventListener('input', () => {
    const val = Number(numEl.value);
    if (numEl.value.trim() !== '' && Number.isFinite(val)) {
      state.params = sanitizeParams({ ...state.params, [paramKey]: val });
      renderMainCalculator();
    }
  });
  numEl.addEventListener('blur', () => {
    state.params = sanitizeParams(state.params);
    renderMainCalculator();
  });
  rangeEl.addEventListener('input', () => {
    const val = Number(rangeEl.value);
    state.params = sanitizeParams({ ...state.params, [paramKey]: val });
    numEl.value = String(state.params[paramKey]);
    renderMainCalculator();
  });
}

function bindEvents() {
  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  // Currency select
  els.currencySelect.addEventListener('change', () => {
    state.currency = normalizeCurrency(els.currencySelect.value);
    renderMainCalculator();
    if (state.activeTab === 'compare') renderCompareView();
    if (state.activeTab === 'goal') renderGoalView();
    renderSavedPlans();
  });

  // Theme toggle
  els.btnThemeToggle.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  // Share & Export
  els.btnShareUrl.addEventListener('click', copyShareUrl);
  els.btnMobileShare.addEventListener('click', copyShareUrl);
  els.btnExportCsvTop.addEventListener('click', exportCsv);
  els.btnExportCsvTable.addEventListener('click', exportCsv);

  // Mobile Simple <-> Full mode toggle
  els.btnSwitchToFull.addEventListener('click', () => {
    applyMobileMode('full');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('已切換為完整專業版（含多方案比較與 FIRE 規劃）');
  });

  const returnToSimpleMode = () => {
    applyMobileMode('simple');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('已切回手機簡約版');
  };

  els.btnBackToSimple.addEventListener('click', returnToSimpleMode);
  els.btnBackToSimpleBottom.addEventListener('click', returnToSimpleMode);

  mobileMediaQuery.addEventListener('change', () => {
    renderMainCalculator();
  });

  // Reset defaults
  els.btnResetDefaults.addEventListener('click', () => {
    state.params = { ...DEFAULT_PARAMS };
    renderMainCalculator();
    showToast('已重設為預設試算參數');
  });

  // Presets
  els.presetGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-pill');
    if (!btn) return;
    const preset = CALCULATOR_PRESETS.find((item) => item.id === btn.dataset.presetId);
    if (!preset) return;
    state.params = { ...preset.params };
    renderMainCalculator();
    showToast(`已套用「${preset.label}」`);
  });

  // Main calculator paired inputs
  bindNumericRangePair(els.inputPrincipal, els.rangePrincipal, 'initialPrincipal');
  bindNumericRangePair(els.inputContribution, els.rangeContribution, 'contributionAmount');
  bindNumericRangePair(els.inputAnnualRate, els.rangeAnnualRate, 'annualRate');
  bindNumericRangePair(els.inputYears, els.rangeYears, 'years');
  bindNumericRangePair(els.inputInflation, els.rangeInflation, 'inflationRate');
  bindNumericRangePair(els.inputExpenseRatio, els.rangeExpenseRatio, 'expenseRatio');
  bindNumericRangePair(els.inputContribGrowth, els.rangeContribGrowth, 'annualContributionGrowth');
  bindNumericRangePair(els.inputWithdrawalRate, els.rangeWithdrawalRate, 'withdrawalRate');

  // Parameter segmented controls
  document.querySelectorAll('.segmented[data-param]').forEach((group) => {
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const paramKey = group.dataset.param;
      const newVal = btn.dataset.value;

      // Helpful auto-conversion when switching monthly <-> yearly contribution
      if (paramKey === 'contributionFrequency' && newVal !== state.params.contributionFrequency) {
        const converted =
          newVal === 'yearly'
            ? Math.round(state.params.contributionAmount * 12)
            : Math.round(state.params.contributionAmount / 12);
        state.params = sanitizeParams({
          ...state.params,
          contributionFrequency: newVal,
          contributionAmount: converted,
        });
      } else {
        state.params = sanitizeParams({ ...state.params, [paramKey]: newVal });
      }
      renderMainCalculator();
    });
  });

  // Chart toggles
  els.chkShowRealLine.addEventListener('change', () => {
    state.showRealLine = els.chkShowRealLine.checked;
    renderMainCalculator();
  });
  els.chkShowGrossLine.addEventListener('change', () => {
    state.showGrossLine = els.chkShowGrossLine.checked;
    renderMainCalculator();
  });
  els.chartTypeSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.chartType = btn.dataset.chartType;
    els.chartTypeSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderMainCalculator();
  });

  // Table filter & collapse
  els.tableFilterSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.tableFilter = btn.dataset.filter;
    els.tableFilterSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderMainCalculator();
  });
  els.btnToggleTable.addEventListener('click', () => {
    state.tableExpanded = !state.tableExpanded;
    els.yearlyTableWrap.classList.toggle('table-collapsed', !state.tableExpanded);
    els.btnToggleTable.textContent = state.tableExpanded ? '收合表格' : '展開表格';
  });

  // Send to compare
  els.btnSendToCompare.addEventListener('click', () => {
    state.scenarios = createScenarioTemplate('rate', state.params);
    setActiveTab('compare');
    showToast('已依目前試算參數建立 A/B/C 比較方案');
  });

  // Saved plans
  els.savePlanForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawName = els.inputPlanName.value.trim();
    const name = rawName || `方案 ${state.savedPlans.length + 1}`;
    const newPlan = {
      id: `plan-${Date.now()}`,
      name,
      createdAt: Date.now(),
      currency: state.currency,
      params: { ...state.params },
    };
    state.savedPlans = [newPlan, ...state.savedPlans].slice(0, 12);
    savePlansToStorage(state.savedPlans);
    els.inputPlanName.value = '';
    renderSavedPlans();
    showToast(`已儲存方案「${name}」`);
  });

  els.savedPlanList.addEventListener('click', (e) => {
    const item = e.target.closest('.saved-plan-item');
    if (!item) return;
    const planId = item.dataset.planId;
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    if (actionEl.dataset.action === 'delete') {
      state.savedPlans = state.savedPlans.filter((p) => p.id !== planId);
      savePlansToStorage(state.savedPlans);
      renderSavedPlans();
      showToast('已刪除儲存方案');
      return;
    }

    const plan = state.savedPlans.find((p) => p.id === planId);
    if (!plan) return;
    state.params = sanitizeParams(plan.params);
    state.currency = normalizeCurrency(plan.currency);
    renderMainCalculator();
    showToast(`已載入方案「${plan.name}」`);
  });

  // ==================== TAB 2 EVENTS ====================
  document.querySelectorAll('[data-compare-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scenarios = createScenarioTemplate(btn.dataset.compareTemplate, state.params);
      renderCompareView();
      showToast('已套用比較範本');
    });
  });

  els.btnSyncScenarios.addEventListener('click', () => {
    state.scenarios = state.scenarios.map((sc) => ({
      ...sc,
      params: { ...state.params },
    }));
    renderCompareView();
    showToast('三個方案已同步為主試算參數');
  });

  els.compareMetricSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.compareMetric = btn.dataset.metric;
    els.compareMetricSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    updateCompareOutputs();
  });

  els.scenarioCardsGrid.addEventListener('input', (e) => {
    const input = e.target.closest('[data-sc-field]');
    const card = e.target.closest('[data-scenario-index]');
    if (!input || !card) return;
    const idx = Number(card.dataset.scenarioIndex);
    const field = input.dataset.scField;
    const sc = state.scenarios[idx];
    if (!sc) return;

    if (field === 'name') {
      sc.name = input.value;
    } else {
      const val = Number(input.value);
      if (input.value.trim() !== '' && Number.isFinite(val)) {
        sc.params = sanitizeParams({ ...sc.params, [field]: val });
      }
    }
    updateCompareOutputs();
  });

  // ==================== TAB 3 EVENTS ====================
  els.goalModeSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.goalMode = btn.dataset.goalMode;
    els.goalModeSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderGoalView();
  });

  els.goalBasisSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.goalBasis = btn.dataset.basis;
    els.goalBasisSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderGoalView();
  });

  const bindGoalPair = (numEl, rangeEl, stateKey, min, max) => {
    numEl.addEventListener('input', () => {
      const val = Number(numEl.value);
      if (numEl.value.trim() !== '' && Number.isFinite(val)) {
        state[stateKey] = Math.min(max, Math.max(min, val));
        renderGoalView();
      }
    });
    rangeEl.addEventListener('input', () => {
      const val = Number(rangeEl.value);
      state[stateKey] = val;
      numEl.value = String(val);
      renderGoalView();
    });
  };

  bindGoalPair(els.inputGoalAmount, els.rangeGoalAmount, 'goalAmount', 10000, 1e10);
  bindGoalPair(els.inputFireMonthly, els.rangeFireMonthly, 'fireMonthlyIncome', 1000, 5000000);

  // Sync FIRE SWR bidirectionally with state.params.withdrawalRate
  els.inputFireSwr.addEventListener('input', () => {
    const val = Number(els.inputFireSwr.value);
    if (els.inputFireSwr.value.trim() !== '' && Number.isFinite(val)) {
      state.params = sanitizeParams({ ...state.params, withdrawalRate: val });
      syncInputsFromState();
      syncUrlSilently();
      renderGoalView();
    }
  });
  els.inputFireSwr.addEventListener('blur', () => {
    state.params = sanitizeParams(state.params);
    syncInputsFromState();
    renderGoalView();
  });
  els.rangeFireSwr.addEventListener('input', () => {
    const val = Number(els.rangeFireSwr.value);
    state.params = sanitizeParams({ ...state.params, withdrawalRate: val });
    els.inputFireSwr.value = String(state.params.withdrawalRate);
    syncInputsFromState();
    syncUrlSilently();
    renderGoalView();
  });

  // Bidirectional base-parameter controls on Goal tab
  els.goalFreqSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const newVal = btn.dataset.value;
    if (newVal === state.params.contributionFrequency) return;
    const converted =
      newVal === 'yearly'
        ? Math.round(state.params.contributionAmount * 12)
        : Math.round(state.params.contributionAmount / 12);
    state.params = sanitizeParams({
      ...state.params,
      contributionFrequency: newVal,
      contributionAmount: converted,
    });
    syncInputsFromState();
    syncUrlSilently();
    renderGoalView();
  });

  const bindGoalBaseParam = (inputEl, paramKey) => {
    inputEl.addEventListener('input', () => {
      const val = Number(inputEl.value);
      if (inputEl.value.trim() !== '' && Number.isFinite(val)) {
        state.params = sanitizeParams({ ...state.params, [paramKey]: val });
        syncInputsFromState();
        syncUrlSilently();
        renderGoalView();
      }
    });
    inputEl.addEventListener('blur', () => {
      state.params = sanitizeParams(state.params);
      syncInputsFromState();
      renderGoalView();
    });
  };

  bindGoalBaseParam(els.goalInputPrincipal, 'initialPrincipal');
  bindGoalBaseParam(els.goalInputContribution, 'contributionAmount');
  bindGoalBaseParam(els.goalInputAnnualRate, 'annualRate');
  bindGoalBaseParam(els.goalInputYears, 'years');
  bindGoalBaseParam(els.goalInputInflation, 'inflationRate');
  bindGoalBaseParam(els.goalInputExpenseRatio, 'expenseRatio');

  els.btnApplyRequiredContrib.addEventListener('click', () => {
    if (state.lastGoalRequiredContrib === null) return;
    state.params = sanitizeParams({
      ...state.params,
      contributionAmount: state.lastGoalRequiredContrib,
    });
    setActiveTab('calculator');
    showToast(
      `已套用每期投入 ${formatCurrency(state.lastGoalRequiredContrib, state.currency)} 至主試算`,
    );
  });

  els.btnApplyRequiredYears.addEventListener('click', () => {
    if (state.lastGoalTimeYears === null) return;
    state.params = sanitizeParams({
      ...state.params,
      years: state.lastGoalTimeYears,
    });
    setActiveTab('calculator');
    showToast(`已將投資年期調整為 ${state.lastGoalTimeYears} 年`);
  });
}

// ==================== BOOTSTRAP ====================
function init() {
  applyTheme(state.theme);
  document.documentElement.setAttribute('data-mobile-mode', state.mobileMode);
  renderPresets();
  renderSavedPlans();
  bindEvents();
  renderMainCalculator();
  if (state.activeTab !== 'calculator') {
    setActiveTab(state.activeTab);
  }
}

init();

// Clean up numeric helpers export if needed for debugging
export { formatNumber };
