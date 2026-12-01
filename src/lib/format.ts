import { config } from '../config';

/** Decimal places used for amounts in the configured currency (VND has none). */
export const MONEY_DECIMALS = ['VND', 'JPY', 'KRW', 'IDR'].includes(config.currency) ? 0 : 2;

let moneyFormat: Intl.NumberFormat | null = null;
try {
  moneyFormat = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: config.currency,
    maximumFractionDigits: MONEY_DECIMALS,
  });
} catch {
  moneyFormat = null; // unknown currency code — fall back to plain numbers
}

export function formatMoney(amount: number): string {
  if (moneyFormat) return moneyFormat.format(amount);
  return `${amount.toLocaleString()} ${config.currency}`;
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

export function relativeTime(timestamp: number, now: number): string {
  const s = Math.max(0, Math.round((now - timestamp) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return new Date(timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Short random ID, e.g. "p_k3x9a0m2q7zt". Works on plain http too (unlike crypto.randomUUID). */
export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return typeof err === 'string' ? err : 'Something went wrong';
}
