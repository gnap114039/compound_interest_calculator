/**
 * Core compound interest simulation engine.
 * Pure ES module with zero external dependencies.
 */

export const DEFAULT_PARAMS = Object.freeze({
  initialPrincipal: 100000,
  contributionAmount: 10000,
  contributionFrequency: 'monthly', // 'monthly' | 'yearly'
  annualRate: 8,
  compoundingFrequency: 'monthly', // 'monthly' | 'quarterly' | 'yearly'
  contributionTiming: 'beginning', // 'beginning' | 'end'
  years: 20,
  inflationRate: 2,
  expenseRatio: 0.1,
  annualContributionGrowth: 0,
  withdrawalRate: 4,
});

function clampNumber(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeParams(raw = {}) {
  const merged = { ...DEFAULT_PARAMS, ...raw };
  return {
    initialPrincipal: clampNumber(merged.initialPrincipal, 0, 1e12, DEFAULT_PARAMS.initialPrincipal),
    contributionAmount: clampNumber(merged.contributionAmount, 0, 1e11, DEFAULT_PARAMS.contributionAmount),
    contributionFrequency: merged.contributionFrequency === 'yearly' ? 'yearly' : 'monthly',
    annualRate: clampNumber(merged.annualRate, -20, 50, DEFAULT_PARAMS.annualRate),
    compoundingFrequency: ['monthly', 'quarterly', 'yearly'].includes(merged.compoundingFrequency)
      ? merged.compoundingFrequency
      : 'monthly',
    contributionTiming: merged.contributionTiming === 'end' ? 'end' : 'beginning',
    years: Math.round(clampNumber(merged.years, 1, 80, DEFAULT_PARAMS.years)),
    inflationRate: clampNumber(merged.inflationRate, 0, 20, DEFAULT_PARAMS.inflationRate),
    expenseRatio: clampNumber(merged.expenseRatio, 0, 10, DEFAULT_PARAMS.expenseRatio),
    annualContributionGrowth: clampNumber(
      merged.annualContributionGrowth,
      0,
      30,
      DEFAULT_PARAMS.annualContributionGrowth,
    ),
    withdrawalRate: clampNumber(merged.withdrawalRate, 0.5, 15, DEFAULT_PARAMS.withdrawalRate),
  };
}

function getCompoundingIntervalMonths(freq) {
  if (freq === 'monthly') return 1;
  if (freq === 'quarterly') return 3;
  return 12;
}

/**
 * Simulates nominal balances at monthly granularity.
 * When contributionFrequency='yearly', compoundingFrequency='yearly',
 * contributionTiming='beginning', expenseRatio=0, annualContributionGrowth=0:
 *   Year y balance = (prev + yearlyContribution) * (1 + r)
 * matching the original calculator formula exactly.
 */
function runNominalLoop(params, netAnnualRatePct) {
  const interval = getCompoundingIntervalMonths(params.compoundingFrequency);
  const monthlyRate = netAnnualRatePct / 100 / 12;
  const growthFactor = 1 + params.annualContributionGrowth / 100;

  let balance = params.initialPrincipal;
  let cumulativePrincipal = params.initialPrincipal;
  const snapshots = [];

  for (let year = 1; year <= params.years; year++) {
    const scale = Math.pow(growthFactor, year - 1);
    const periodContribution = params.contributionAmount * scale;
    let annualContribution = 0;
    let accruedInterest = 0;
    let yearCapitalizedInterest = 0;

    for (let month = 1; month <= 12; month++) {
      const shouldContribute =
        params.contributionFrequency === 'monthly' ||
        (params.contributionFrequency === 'yearly' &&
          ((params.contributionTiming === 'beginning' && month === 1) ||
            (params.contributionTiming === 'end' && month === 12)));

      if (shouldContribute && params.contributionTiming === 'beginning') {
        balance += periodContribution;
        cumulativePrincipal += periodContribution;
        annualContribution += periodContribution;
      }

      accruedInterest += balance * monthlyRate;

      if (month % interval === 0) {
        balance += accruedInterest;
        yearCapitalizedInterest += accruedInterest;
        accruedInterest = 0;
      }

      if (shouldContribute && params.contributionTiming === 'end') {
        balance += periodContribution;
        cumulativePrincipal += periodContribution;
        annualContribution += periodContribution;
      }
    }

    snapshots.push({
      annualContribution,
      cumulativePrincipal,
      annualInterest: yearCapitalizedInterest,
      balance,
    });
  }

  return snapshots;
}

export function simulateCompoundInterest(rawParams) {
  const params = sanitizeParams(rawParams);
  const effectiveNetRate = params.annualRate - params.expenseRatio;

  const netSnapshots = runNominalLoop(params, effectiveNetRate);
  const grossSnapshots =
    params.expenseRatio > 0 ? runNominalLoop(params, params.annualRate) : netSnapshots;

  const withdrawalFactor = params.withdrawalRate / 100 / 12;

  const year0 = {
    year: 0,
    annualContribution: params.initialPrincipal,
    cumulativePrincipal: params.initialPrincipal,
    annualInterest: 0,
    cumulativeInterest: 0,
    nominalBalance: params.initialPrincipal,
    realBalance: params.initialPrincipal,
    grossNominalBalance: params.initialPrincipal,
    feeDrag: 0,
    compoundShare: 0,
    totalReturnPct: 0,
    monthlyPassiveNominal: params.initialPrincipal * withdrawalFactor,
    monthlyPassiveReal: params.initialPrincipal * withdrawalFactor,
    isCrossover: false,
  };

  let crossoverYear = null;

  const rows = netSnapshots.map((snap, idx) => {
    const year = idx + 1;
    const grossSnap = grossSnapshots[idx];
    const inflationDeflator = Math.pow(1 + params.inflationRate / 100, year);
    const nominalBalance = snap.balance;
    const realBalance = nominalBalance / inflationDeflator;
    const grossNominalBalance = grossSnap.balance;
    const feeDrag = Math.max(0, grossNominalBalance - nominalBalance);
    const cumulativeInterest = nominalBalance - snap.cumulativePrincipal;
    const compoundShare =
      nominalBalance > 0 ? Math.max(0, (cumulativeInterest / nominalBalance) * 100) : 0;
    const totalReturnPct =
      snap.cumulativePrincipal > 0 ? (cumulativeInterest / snap.cumulativePrincipal) * 100 : 0;

    const isCrossover =
      snap.annualContribution > 0 && snap.annualInterest >= snap.annualContribution;
    if (isCrossover && crossoverYear === null) {
      crossoverYear = year;
    }

    return {
      year,
      annualContribution: snap.annualContribution,
      cumulativePrincipal: snap.cumulativePrincipal,
      annualInterest: snap.annualInterest,
      cumulativeInterest,
      nominalBalance,
      realBalance,
      grossNominalBalance,
      feeDrag,
      compoundShare,
      totalReturnPct,
      monthlyPassiveNominal: nominalBalance * withdrawalFactor,
      monthlyPassiveReal: realBalance * withdrawalFactor,
      isCrossover,
    };
  });

  const last = rows[rows.length - 1] ?? year0;
  const multiple =
    last.cumulativePrincipal > 0 ? last.nominalBalance / last.cumulativePrincipal : 0;

  return {
    params,
    rows,
    series: [year0, ...rows],
    summary: {
      finalNominal: last.nominalBalance,
      finalReal: last.realBalance,
      totalPrincipal: last.cumulativePrincipal,
      totalInterest: last.cumulativeInterest,
      inflationErosion: Math.max(0, last.nominalBalance - last.realBalance),
      totalFeeDrag: last.feeDrag,
      multiple,
      compoundShare: last.compoundShare,
      totalReturnPct: last.totalReturnPct,
      monthlyPassiveNominal: last.monthlyPassiveNominal,
      monthlyPassiveReal: last.monthlyPassiveReal,
      crossoverYear,
      effectiveNetRate,
    },
  };
}
