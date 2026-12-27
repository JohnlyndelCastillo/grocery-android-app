import type { CurrencyCode, Item } from "./types";

/** VND has no minor unit (no xu in everyday prices); PHP and USD round to centavos/cents. */
export const currencyFractionDigits = (currency: CurrencyCode): number => (currency === "VND" ? 0 : 2);

export const roundAmount = (n: number, fractionDigits: number): number => {
  const factor = 10 ** fractionDigits;
  return Math.round(n * factor) / factor;
};

export const roundForCurrency = (n: number, currency: CurrencyCode): number =>
  roundAmount(n, currencyFractionDigits(currency));

// Round to centavos so float noise (0.1 + 0.2) never reaches the screen.
export const round2 = (n: number): number => roundAmount(n, 2);

// The currency argument is optional so existing currency-agnostic callers keep the
// historic two-decimal behaviour; pass it wherever the currency is known (VND totals
// then round to whole đồng instead of carrying meaningless fractional amounts).
export const lineTotal = (i: Item, currency?: CurrencyCode): number =>
  currency ? roundForCurrency(i.qty * i.price, currency) : round2(i.qty * i.price);

export const plannedTotal = (items: Item[], currency?: CurrencyCode): number =>
  currency
    ? roundForCurrency(items.reduce((sum, i) => sum + lineTotal(i, currency), 0), currency)
    : round2(items.reduce((sum, i) => sum + lineTotal(i), 0));

export const cartTotal = (items: Item[], currency?: CurrencyCode): number =>
  plannedTotal(items.filter((i) => i.checked), currency);

export const checkedCount = (items: Item[]): number =>
  items.filter((i) => i.checked).length;
