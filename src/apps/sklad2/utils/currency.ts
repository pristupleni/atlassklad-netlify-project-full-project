import { CurrencyCode, ExchangeRates } from '../types';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  decimals: number;
}

export const CURRENCIES: CurrencyMeta[] = [
  { code: 'KGS', name: 'Кыргызский сом', symbol: 'сом', decimals: 0 },
  { code: 'RUB', name: 'Российский рубль', symbol: '₽', decimals: 0 },
  { code: 'USD', name: 'Доллар США', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Евро', symbol: '€', decimals: 2 },
  { code: 'KZT', name: 'Казахстанский тенге', symbol: '₸', decimals: 0 },
  { code: 'UZS', name: 'Узбекский сум', symbol: 'сўм', decimals: 0 },
  { code: 'CNY', name: 'Китайский юань', symbol: '¥', decimals: 2 },
  { code: 'AED', name: 'Дирхам ОАЭ', symbol: 'AED', decimals: 2 },
];

/**
 * How many KGS (base accounting currency) equals 1 unit of target currency.
 */
export const DEFAULT_RATES_TO_KGS: ExchangeRates = {
  KGS: 1,
  RUB: 0.92,
  USD: 87.0,
  EUR: 94.5,
  KZT: 0.175,
  UZS: 0.0068,
  CNY: 12.1,
  AED: 23.7,
};

export function convertFromKgs(amountKgs: number, targetCurrency: CurrencyCode, rates: ExchangeRates): number {
  const rate = rates[targetCurrency] || 1;
  return amountKgs / rate;
}

export function convertToKgs(amountInCurrency: number, sourceCurrency: CurrencyCode, rates: ExchangeRates): number {
  const rate = rates[sourceCurrency] || 1;
  return amountInCurrency * rate;
}

export function formatMoney(
  amountKgs: number,
  currency: CurrencyCode,
  rates: ExchangeRates
): string {
  const meta = CURRENCIES.find((c) => c.code === currency) || CURRENCIES[0];
  const converted = convertFromKgs(amountKgs, currency, rates);
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: meta.decimals,
  }).format(converted);

  if (currency === 'USD' || currency === 'EUR' || currency === 'CNY') {
    return `${meta.symbol}${formatted}`;
  }
  return `${formatted} ${meta.symbol}`;
}
