export const CALCULATOR_PRESETS = [
  {
    id: 'starter',
    label: '小資定期定額',
    description: '本金 10 萬・月投 1 萬・8%・20 年',
    params: {
      initialPrincipal: 100000,
      contributionAmount: 10000,
      contributionFrequency: 'monthly',
      annualRate: 8,
      compoundingFrequency: 'monthly',
      contributionTiming: 'beginning',
      years: 20,
      inflationRate: 2,
      expenseRatio: 0.1,
      annualContributionGrowth: 0,
      withdrawalRate: 4,
    },
  },
  {
    id: 'etf-index',
    label: '指數 ETF 存股',
    description: '本金 50 萬・月投 2 萬・7.5%・25 年',
    params: {
      initialPrincipal: 500000,
      contributionAmount: 20000,
      contributionFrequency: 'monthly',
      annualRate: 7.5,
      compoundingFrequency: 'monthly',
      contributionTiming: 'beginning',
      years: 25,
      inflationRate: 2.2,
      expenseRatio: 0.08,
      annualContributionGrowth: 3,
      withdrawalRate: 4,
    },
  },
  {
    id: 'aggressive',
    label: '積極財富累積',
    description: '本金 30 萬・月投 3 萬・10%・20 年',
    params: {
      initialPrincipal: 300000,
      contributionAmount: 30000,
      contributionFrequency: 'monthly',
      annualRate: 10,
      compoundingFrequency: 'monthly',
      contributionTiming: 'beginning',
      years: 20,
      inflationRate: 2.5,
      expenseRatio: 0.2,
      annualContributionGrowth: 3,
      withdrawalRate: 4,
    },
  },
  {
    id: 'legacy-annual',
    label: '經典舊版年投',
    description: '本金 3 萬・年投 2 萬・12.5%・25 年',
    params: {
      initialPrincipal: 30000,
      contributionAmount: 20000,
      contributionFrequency: 'yearly',
      annualRate: 12.5,
      compoundingFrequency: 'yearly',
      contributionTiming: 'beginning',
      years: 25,
      inflationRate: 0,
      expenseRatio: 0,
      annualContributionGrowth: 0,
      withdrawalRate: 4,
    },
  },
];

export const SCENARIO_COLORS = ['#6366f1', '#10b981', '#f59e0b'];

export function createScenarioTemplate(type, base) {
  if (type === 'contribution') {
    return [
      {
        id: 'a',
        name: '方案 A（目前投入）',
        color: SCENARIO_COLORS[0],
        params: { ...base },
      },
      {
        id: 'b',
        name: '方案 B（加碼 1.5x）',
        color: SCENARIO_COLORS[1],
        params: { ...base, contributionAmount: Math.round(base.contributionAmount * 1.5) },
      },
      {
        id: 'c',
        name: '方案 C（加碼 2x）',
        color: SCENARIO_COLORS[2],
        params: { ...base, contributionAmount: Math.round(base.contributionAmount * 2) },
      },
    ];
  }

  if (type === 'time') {
    return [
      {
        id: 'a',
        name: '方案 A（短 5 年）',
        color: SCENARIO_COLORS[0],
        params: { ...base, years: Math.max(5, base.years - 5) },
      },
      {
        id: 'b',
        name: '方案 B（目前年期）',
        color: SCENARIO_COLORS[1],
        params: { ...base },
      },
      {
        id: 'c',
        name: '方案 C（早 5 年開始）',
        color: SCENARIO_COLORS[2],
        params: { ...base, years: Math.min(60, base.years + 5) },
      },
    ];
  }

  return [
    {
      id: 'a',
      name: '方案 A（保守配置）',
      color: SCENARIO_COLORS[0],
      params: { ...base, annualRate: Math.max(2, Number((base.annualRate - 2.5).toFixed(1))) },
    },
    {
      id: 'b',
      name: '方案 B（穩健基準）',
      color: SCENARIO_COLORS[1],
      params: { ...base },
    },
    {
      id: 'c',
      name: '方案 C（積極成長）',
      color: SCENARIO_COLORS[2],
      params: { ...base, annualRate: Math.min(25, Number((base.annualRate + 2.5).toFixed(1))) },
    },
  ];
}
