import { sanitizeParams, simulateCompoundInterest } from './finance.js';

/**
 * Solves for the periodic contribution amount (monthly or yearly based on params.contributionFrequency)
 * needed to reach `targetAmount` within `params.years`.
 */
export function solveRequiredContribution(rawParams, targetAmount, useRealValue = false) {
  const params = sanitizeParams(rawParams);
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    return {
      achievable: true,
      alreadyMet: true,
      requiredContribution: 0,
      projectedNominal: params.initialPrincipal,
      projectedReal: params.initialPrincipal,
    };
  }

  const evaluate = (contributionAmount) => {
    const res = simulateCompoundInterest({ ...params, contributionAmount });
    return {
      value: useRealValue ? res.summary.finalReal : res.summary.finalNominal,
      nominal: res.summary.finalNominal,
      real: res.summary.finalReal,
    };
  };

  const zeroResult = evaluate(0);
  if (zeroResult.value >= targetAmount) {
    return {
      achievable: true,
      alreadyMet: true,
      requiredContribution: 0,
      projectedNominal: zeroResult.nominal,
      projectedReal: zeroResult.real,
    };
  }

  let low = 0;
  let high = Math.max(10000, targetAmount / Math.max(1, params.years));
  let guard = 0;
  while (evaluate(high).value < targetAmount && guard < 40) {
    high *= 2;
    guard++;
  }

  if (evaluate(high).value < targetAmount) {
    return {
      achievable: false,
      alreadyMet: false,
      requiredContribution: 0,
      projectedNominal: zeroResult.nominal,
      projectedReal: zeroResult.real,
    };
  }

  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (evaluate(mid).value >= targetAmount) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const solved = evaluate(high);
  return {
    achievable: true,
    alreadyMet: false,
    requiredContribution: high,
    projectedNominal: solved.nominal,
    projectedReal: solved.real,
  };
}

/**
 * Simulates month-by-month up to `maxYears` to find exact years & months needed to reach `targetAmount`.
 */
export function solveTimeToGoal(rawParams, targetAmount, useRealValue = false, maxYears = 80) {
  const params = sanitizeParams(rawParams);
  if (!Number.isFinite(targetAmount) || targetAmount <= 0 || params.initialPrincipal >= targetAmount) {
    return {
      reachable: true,
      alreadyMet: true,
      years: 0,
      months: 0,
      totalMonths: 0,
      finalBalanceAtGoal: params.initialPrincipal,
    };
  }

  const effectiveNetRate = params.annualRate - params.expenseRatio;
  const monthlyRate = effectiveNetRate / 100 / 12;
  const growthFactor = 1 + params.annualContributionGrowth / 100;
  const interval =
    params.compoundingFrequency === 'monthly'
      ? 1
      : params.compoundingFrequency === 'quarterly'
        ? 3
        : 12;

  let balance = params.initialPrincipal;
  let accruedInterest = 0;

  for (let totalMonth = 1; totalMonth <= maxYears * 12; totalMonth++) {
    const yearIdx = Math.floor((totalMonth - 1) / 12);
    const monthInYear = ((totalMonth - 1) % 12) + 1;
    const periodContribution = params.contributionAmount * Math.pow(growthFactor, yearIdx);

    const shouldContribute =
      params.contributionFrequency === 'monthly' ||
      (params.contributionFrequency === 'yearly' &&
        ((params.contributionTiming === 'beginning' && monthInYear === 1) ||
          (params.contributionTiming === 'end' && monthInYear === 12)));

    if (shouldContribute && params.contributionTiming === 'beginning') {
      balance += periodContribution;
    }

    accruedInterest += balance * monthlyRate;

    if (monthInYear % interval === 0) {
      balance += accruedInterest;
      accruedInterest = 0;
    }

    if (shouldContribute && params.contributionTiming === 'end') {
      balance += periodContribution;
    }

    const currentEffectiveBalance = balance + accruedInterest;
    const deflator = Math.pow(1 + params.inflationRate / 100, totalMonth / 12);
    const compareValue = useRealValue
      ? currentEffectiveBalance / deflator
      : currentEffectiveBalance;

    if (compareValue >= targetAmount) {
      return {
        reachable: true,
        alreadyMet: false,
        years: Math.floor(totalMonth / 12),
        months: totalMonth % 12,
        totalMonths: totalMonth,
        finalBalanceAtGoal: compareValue,
      };
    }
  }

  return {
    reachable: false,
    alreadyMet: false,
    years: maxYears,
    months: 0,
    totalMonths: maxYears * 12,
    finalBalanceAtGoal: balance,
  };
}

export function calculateFireNumber(desiredMonthlyIncome, withdrawalRatePct) {
  if (!Number.isFinite(desiredMonthlyIncome) || desiredMonthlyIncome <= 0) return 0;
  const safeRate = Math.max(0.5, Number(withdrawalRatePct) || 4) / 100;
  return (desiredMonthlyIncome * 12) / safeRate;
}
