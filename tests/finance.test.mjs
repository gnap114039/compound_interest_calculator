import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_PARAMS, simulateCompoundInterest } from '../js/finance.js';
import { formatCompactCurrency, formatCurrency } from '../js/format.js';
import { calculateFireNumber, solveRequiredContribution, solveTimeToGoal } from '../js/goalSeek.js';
import { buildYearlyCsv, decodeStateFromSearch, encodeStateToQuery } from '../js/persistence.js';

function assertClose(actual, expected, tolerance = 1e-2) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test('matches original Python/JS formula for annual beginning-of-year contribution & annual compounding', () => {
  let expected = 30000;
  for (let i = 0; i < 25; i++) {
    expected = (expected + 20000) * 1.125;
  }

  const result = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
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
  });

  assertClose(result.summary.finalNominal, expected, 1e-4);
  assert.equal(result.summary.totalPrincipal, 30000 + 25 * 20000);
  assert.equal(result.summary.totalFeeDrag, 0);
  assertClose(result.summary.finalReal, expected, 1e-4);
});

test('matches standard monthly ordinary annuity formula for end-of-month contributions', () => {
  const P = 100000;
  const PMT = 10000;
  const r = 0.06 / 12;
  const n = 10 * 12;
  const expected = P * Math.pow(1 + r, n) + PMT * ((Math.pow(1 + r, n) - 1) / r);

  const result = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
    initialPrincipal: P,
    contributionAmount: PMT,
    contributionFrequency: 'monthly',
    annualRate: 6,
    compoundingFrequency: 'monthly',
    contributionTiming: 'end',
    years: 10,
    inflationRate: 0,
    expenseRatio: 0,
    annualContributionGrowth: 0,
  });

  assertClose(result.summary.finalNominal, expected, 0.05);
});

test('calculates inflation real purchasing power, fee drag, and golden crossover year', () => {
  const result = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
    initialPrincipal: 500000,
    contributionAmount: 10000,
    contributionFrequency: 'monthly',
    annualRate: 8,
    compoundingFrequency: 'monthly',
    contributionTiming: 'beginning',
    years: 20,
    inflationRate: 2.5,
    expenseRatio: 0.5,
    annualContributionGrowth: 0,
  });

  const expectedReal = result.summary.finalNominal / Math.pow(1.025, 20);
  assertClose(result.summary.finalReal, expectedReal, 0.05);
  assertClose(result.summary.inflationErosion, result.summary.finalNominal - expectedReal, 0.05);
  assert.ok(result.summary.totalFeeDrag > 0);
  assert.ok(result.summary.crossoverYear !== null && result.summary.crossoverYear <= 20);
});

test('applies annual contribution growth escalation correctly', () => {
  const result = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
    initialPrincipal: 0,
    contributionAmount: 10000,
    contributionFrequency: 'yearly',
    annualRate: 0,
    compoundingFrequency: 'yearly',
    contributionTiming: 'beginning',
    years: 3,
    inflationRate: 0,
    expenseRatio: 0,
    annualContributionGrowth: 10,
  });

  // 10000 + 11000 + 12100 = 33100
  assertClose(result.summary.totalPrincipal, 33100, 1e-4);
  assertClose(result.summary.finalNominal, 33100, 1e-4);
});

test('solves required contribution and time to goal accurately', () => {
  const target = 10000000;
  const solvedNominal = solveRequiredContribution(DEFAULT_PARAMS, target, false);
  assert.equal(solvedNominal.achievable, true);
  assertClose(solvedNominal.projectedNominal, target, 1);

  const solvedReal = solveRequiredContribution(DEFAULT_PARAMS, target, true);
  assert.equal(solvedReal.achievable, true);
  assertClose(solvedReal.projectedReal, target, 1);
  assert.ok(solvedReal.requiredContribution > solvedNominal.requiredContribution);

  const base = simulateCompoundInterest(DEFAULT_PARAMS);
  const timeResult = solveTimeToGoal(DEFAULT_PARAMS, base.summary.finalNominal, false);
  assert.equal(timeResult.reachable, true);
  assert.equal(timeResult.years, DEFAULT_PARAMS.years);
  assert.equal(timeResult.months, 0);
});

test('calculates FIRE target number from monthly passive income', () => {
  assert.equal(calculateFireNumber(50000, 4), 15000000);
});

test('round-trips URL query state and builds UTF-8 BOM CSV', () => {
  const original = {
    params: {
      ...DEFAULT_PARAMS,
      initialPrincipal: 250000,
      contributionAmount: 15000,
      annualRate: 9.5,
      years: 25,
      inflationRate: 2.5,
      expenseRatio: 0.25,
      annualContributionGrowth: 3,
    },
    currency: 'USD',
    tab: 'goal',
  };

  const query = encodeStateToQuery(original);
  const decoded = decodeStateFromSearch(`?${query}`);
  assert.deepEqual(decoded, original);

  const res = simulateCompoundInterest({ ...DEFAULT_PARAMS, years: 5 });
  const csv = buildYearlyCsv(res.rows, 'TWD');
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).split('\n');
  assert.equal(lines.length, 6);
  assert.ok(lines[0].includes('名目總資產(TWD)'));
});

test('handles extreme edge cases safely without NaN (zero inputs, 1 year, negative rate)', () => {
  const zeroRes = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
    initialPrincipal: 0,
    contributionAmount: 0,
    years: 1,
    annualRate: 0,
  });
  assert.equal(zeroRes.summary.finalNominal, 0);
  assert.equal(zeroRes.summary.multiple, 0);
  assert.equal(Number.isNaN(zeroRes.summary.compoundShare), false);

  const negRes = simulateCompoundInterest({
    ...DEFAULT_PARAMS,
    initialPrincipal: 100000,
    contributionAmount: 0,
    years: 5,
    annualRate: -5,
    expenseRatio: 0,
    inflationRate: 2,
  });
  assert.ok(negRes.summary.finalNominal > 0 && negRes.summary.finalNominal < 100000);
  assert.ok(negRes.summary.finalReal < negRes.summary.finalNominal);
  assert.equal(negRes.summary.crossoverYear, null);
});

test('supports MYR, CNY, and additional currencies in formatting and URL persistence', () => {
  assert.equal(formatCurrency(125000, 'MYR'), 'RM125,000');
  assert.equal(formatCompactCurrency(1500000, 'MYR'), 'RM1.50M');
  assert.equal(formatCurrency(500000, 'CNY'), 'CN¥500,000');
  assert.equal(formatCompactCurrency(500000, 'CNY'), 'CN¥50.0 萬');
  assert.equal(formatCurrency(1000, 'EUR'), '€1,000');

  for (const cur of ['MYR', 'CNY', 'SGD', 'HKD', 'JPY', 'EUR']) {
    const query = encodeStateToQuery({ params: DEFAULT_PARAMS, currency: cur, tab: 'calculator' });
    const decoded = decodeStateFromSearch(`?${query}`);
    assert.equal(decoded.currency, cur);
  }
  assert.equal(decodeStateFromSearch('?cur=INVALID').currency, 'TWD');
});
