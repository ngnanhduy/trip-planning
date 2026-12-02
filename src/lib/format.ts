import { config } from '../config';
import { intlLocale, messages } from '../i18n';

/** Decimal places used for amounts in the configured currency (VND has none). */
export const MONEY_DECIMALS = ['VND', 'JPY', 'KRW', 'IDR'].includes(config.currency) ? 0 : 2;

/** One formatter per language; null when the currency code is unknown (plain numbers then). */
const moneyFormats = new Map<string, Intl.NumberFormat | null>();

function moneyFormat(locale: string): Intl.NumberFormat | null {
  if (!moneyFormats.has(locale)) {
    let format: Intl.NumberFormat | null = null;
    try {
      format = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: config.currency,
        maximumFractionDigits: MONEY_DECIMALS,
      });
    } catch {
      /* unknown currency code */
    }
    moneyFormats.set(locale, format);
  }
  return moneyFormats.get(locale) ?? null;
}

/** "150.000 ₫" in Vietnamese, "₫150,000" in English. */
export function formatMoney(amount: number): string {
  const locale = intlLocale();
  const format = moneyFormat(locale);
  if (format) return format.format(amount);
  return `${amount.toLocaleString(locale)} ${config.currency}`;
}

/** Reads a cost cell: "150000", "150,000", "1.500.000 ₫", "12.5" → number. */
export function parseCost(value: string): number | null {
  let v = value.replace(/[^\d.,-]/g, '');
  if (!v) return null;
  const separators = v.match(/[.,]/g)?.length ?? 0;
  if (separators > 1 || /[.,]\d{3}$/.test(v)) v = v.replace(/[.,]/g, '');
  else v = v.replace(',', '.');
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * What a money box accepts, applied as you type or paste: digits only, plus "." and "," when the
 * currency has decimals (parseCost works out which is which). VND has none, so "150.000" becomes "150000".
 */
export function cleanAmount(value: string): string {
  return value.replace(MONEY_DECIMALS > 0 ? /[^\d.,]/g : /\D/g, '');
}

export function relativeTime(timestamp: number, now: number): string {
  const t = messages().time;
  const s = Math.max(0, Math.round((now - timestamp) / 1000));
  if (s < 10) return t.justNow;
  if (s < 60) return t.secondsAgo(s);
  const m = Math.round(s / 60);
  if (m < 60) return t.minutesAgo(m);
  return new Date(timestamp).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' });
}

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Short random ID, e.g. "p_k3x9a0m2q7zt". Works on plain http too (unlike crypto.randomUUID). */
export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return typeof err === 'string' ? err : messages().common.somethingWentWrong;
}
