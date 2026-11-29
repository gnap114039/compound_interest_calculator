export const CURRENCIES = Object.freeze({
  TWD: { code: 'TWD', symbol: 'NT$', label: 'NT$ 新台幣 (TWD)', unitStyle: 'zh' },
  USD: { code: 'USD', symbol: 'US$', label: 'US$ 美元 (USD)', unitStyle: 'en' },
  MYR: { code: 'MYR', symbol: 'RM', label: 'RM 馬幣 (MYR)', unitStyle: 'en' },
  CNY: { code: 'CNY', symbol: 'CN¥', label: 'CN¥ 人民幣 (CNY)', unitStyle: 'zh' },
  SGD: { code: 'SGD', symbol: 'S$', label: 'S$ 新幣 (SGD)', unitStyle: 'en' },
  HKD: { code: 'HKD', symbol: 'HK$', label: 'HK$ 港幣 (HKD)', unitStyle: 'zh' },
  JPY: { code: 'JPY', symbol: 'JP¥', label: 'JP¥ 日圓 (JPY)', unitStyle: 'zh' },
  EUR: { code: 'EUR', symbol: '€', label: '€ 歐元 (EUR)', unitStyle: 'en' },
});

export const CURRENCY_LIST = Object.values(CURRENCIES);

export function normalizeCurrency(code) {
  return CURRENCIES[code] ? code : 'TWD';
}

export function getCurrencyConfig(currency = 'TWD') {
  return CURRENCIES[normalizeCurrency(currency)];
}

export function getCurrencySymbol(currency = 'TWD') {
  return getCurrencyConfig(currency).symbol;
}

export function formatCurrency(value, currency = 'TWD', decimals = 0) {
  const symbol = getCurrencySymbol(currency);
  if (!Number.isFinite(value)) return `${symbol}0`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}${symbol}${formatted}`;
}

export function formatCompactCurrency(value, currency = 'TWD') {
  const { symbol, unitStyle } = getCurrencyConfig(currency);
  if (!Number.isFinite(value)) return `${symbol}0`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (unitStyle === 'zh') {
    if (abs >= 1e8) {
      return `${sign}${symbol}${(abs / 1e8).toFixed(2)} 億`;
    }
    if (abs >= 1e4) {
      const wan = abs / 1e4;
      return `${sign}${symbol}${wan >= 1000 ? wan.toFixed(0) : wan.toFixed(1)} 萬`;
    }
    return formatCurrency(value, currency, 0);
  }

  if (abs >= 1e9) return `${sign}${symbol}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${symbol}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${(abs / 1e3).toFixed(1)}K`;
  return formatCurrency(value, currency, 0);
}

export function formatAxisTick(value, currency = 'TWD') {
  if (!Number.isFinite(value)) return '0';
  if (value === 0) return '0';
  const { unitStyle } = getCurrencyConfig(currency);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (unitStyle === 'zh') {
    if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(1)}億`;
    if (abs >= 1e4) {
      const wan = abs / 1e4;
      return `${sign}${wan >= 100 ? Math.round(wan) : wan.toFixed(1).replace(/\.0$/, '')}萬`;
    }
    return `${sign}${Math.round(abs)}`;
  }

  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(0)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatPercent(value, decimals = 1) {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(decimals)}%`;
}

export function formatNumber(value, decimals = 0) {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
