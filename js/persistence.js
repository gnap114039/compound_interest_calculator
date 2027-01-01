import { DEFAULT_PARAMS, sanitizeParams } from './finance.js';
import { normalizeCurrency } from './format.js';

const SAVED_PLANS_KEY = 'compound_calc_saved_plans_v2';
const THEME_KEY = 'compound_calc_theme_v2';
const MOBILE_MODE_KEY = 'compound_calc_mobile_mode_v1';

function parseNum(raw, fallback) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function decodeStateFromSearch(search) {
  const qs = new URLSearchParams(search);

  const cfMap = { m: 'monthly', y: 'yearly' };
  const compMap = { m: 'monthly', q: 'quarterly', y: 'yearly' };
  const timingMap = { b: 'beginning', e: 'end' };
  const tabMap = { calculator: 'calculator', compare: 'compare', goal: 'goal' };

  const params = sanitizeParams({
    initialPrincipal: parseNum(qs.get('p'), DEFAULT_PARAMS.initialPrincipal),
    contributionAmount: parseNum(qs.get('c'), DEFAULT_PARAMS.contributionAmount),
    contributionFrequency: cfMap[qs.get('cf')] ?? DEFAULT_PARAMS.contributionFrequency,
    annualRate: parseNum(qs.get('r'), DEFAULT_PARAMS.annualRate),
    compoundingFrequency: compMap[qs.get('comp')] ?? DEFAULT_PARAMS.compoundingFrequency,
    contributionTiming: timingMap[qs.get('t')] ?? DEFAULT_PARAMS.contributionTiming,
    years: parseNum(qs.get('y'), DEFAULT_PARAMS.years),
    inflationRate: parseNum(qs.get('inf'), DEFAULT_PARAMS.inflationRate),
    expenseRatio: parseNum(qs.get('fee'), DEFAULT_PARAMS.expenseRatio),
    annualContributionGrowth: parseNum(qs.get('g'), DEFAULT_PARAMS.annualContributionGrowth),
    withdrawalRate: parseNum(qs.get('wr'), DEFAULT_PARAMS.withdrawalRate),
  });

  const currency = normalizeCurrency(qs.get('cur'));
  const tab = tabMap[qs.get('tab')] ?? 'calculator';

  return { params, currency, tab };
}

export function encodeStateToQuery({ params, currency, tab }) {
  const qs = new URLSearchParams();
  qs.set('p', String(params.initialPrincipal));
  qs.set('c', String(params.contributionAmount));
  qs.set('cf', params.contributionFrequency === 'monthly' ? 'm' : 'y');
  qs.set('r', String(params.annualRate));
  qs.set(
    'comp',
    params.compoundingFrequency === 'monthly'
      ? 'm'
      : params.compoundingFrequency === 'quarterly'
        ? 'q'
        : 'y',
  );
  qs.set('t', params.contributionTiming === 'beginning' ? 'b' : 'e');
  qs.set('y', String(params.years));
  qs.set('inf', String(params.inflationRate));
  qs.set('fee', String(params.expenseRatio));
  qs.set('g', String(params.annualContributionGrowth));
  qs.set('wr', String(params.withdrawalRate));
  qs.set('cur', currency);
  if (tab && tab !== 'calculator') {
    qs.set('tab', tab);
  }
  return qs.toString();
}

export function buildYearlyCsv(rows, currency = 'TWD') {
  const headers = [
    '年份',
    `當年投入(${currency})`,
    `累計本金(${currency})`,
    `當年利息(${currency})`,
    `累計利息(${currency})`,
    `名目總資產(${currency})`,
    `實質購買力(${currency})`,
    `累計費用損耗(${currency})`,
    '複利佔比(%)',
    '累計報酬率(%)',
    `預估月領被動收入-名目(${currency})`,
    `預估月領被動收入-實質(${currency})`,
  ];

  const lines = rows.map((row) =>
    [
      row.year,
      row.annualContribution.toFixed(2),
      row.cumulativePrincipal.toFixed(2),
      row.annualInterest.toFixed(2),
      row.cumulativeInterest.toFixed(2),
      row.nominalBalance.toFixed(2),
      row.realBalance.toFixed(2),
      row.feeDrag.toFixed(2),
      row.compoundShare.toFixed(2),
      row.totalReturnPct.toFixed(2),
      row.monthlyPassiveNominal.toFixed(2),
      row.monthlyPassiveReal.toFixed(2),
    ].join(','),
  );

  // Prefix UTF-8 BOM so Excel opens Traditional Chinese cleanly
  return `\uFEFF${[headers.join(','), ...lines].join('\n')}`;
}

export function loadSavedPlans() {
  try {
    const raw = localStorage.getItem(SAVED_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlansToStorage(plans) {
  try {
    localStorage.setItem(SAVED_PLANS_KEY, JSON.stringify(plans));
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    // fallback
  }
  return 'dark';
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadMobileViewMode() {
  try {
    const stored = localStorage.getItem(MOBILE_MODE_KEY);
    if (stored === 'full' || stored === 'simple') return stored;
  } catch {
    // fallback
  }
  return 'simple';
}

export function saveMobileViewMode(mode) {
  try {
    localStorage.setItem(MOBILE_MODE_KEY, mode === 'full' ? 'full' : 'simple');
  } catch {
    // Ignore
  }
}
