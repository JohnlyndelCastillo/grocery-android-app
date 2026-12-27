import { localDateKey, localMonthKey } from "./dates";
import { activeListOf, liveLists, mostRecentList } from "./lists";
import { normalizeSearchText } from "./search";
import { cartTotal, checkedCount, plannedTotal, roundForCurrency } from "./totals";
import type { AppStateV2, CurrencyCode, Receipt, ShoppingList } from "./types";

export interface TodaySpending {
  /** Receipts in the selected currency plus the active list's in-cart total. */
  amount: number;
  receiptTotal: number;
  cartTotal: number;
  /** Number of receipts from today excluded because they were saved in another currency. */
  otherCurrencyReceipts: number;
}

export function spentToday(state: AppStateV2, currency: CurrencyCode, now: Date = new Date()): TodaySpending {
  const today = localDateKey(now);
  const active = activeListOf(state);
  const cart = active ? cartTotal(active.items, currency) : 0;
  let receiptTotal = 0;
  let otherCurrencyReceipts = 0;
  for (const receipt of state.receipts) {
    if (localDateKey(new Date(receipt.finishedAt)) !== today) continue;
    if (receipt.currency !== currency) {
      otherCurrencyReceipts += 1;
      continue;
    }
    receiptTotal += receipt.total;
  }
  return {
    amount: roundForCurrency(receiptTotal + cart, currency),
    receiptTotal: roundForCurrency(receiptTotal, currency),
    cartTotal: cart,
    otherCurrencyReceipts,
  };
}

export interface MonthSpending {
  total: number;
  tripCount: number;
  otherCurrencyReceipts: number;
  stores: string[];
}

/** Actual receipt spending for the current local month, excluding receipts in other currencies. */
export function monthSpending(receipts: Receipt[], currency: CurrencyCode, now: Date = new Date()): MonthSpending {
  const month = localMonthKey(now);
  const sameCurrency: Receipt[] = [];
  let otherCurrencyReceipts = 0;
  for (const receipt of receipts) {
    const date = new Date(receipt.finishedAt);
    if (Number.isNaN(date.getTime()) || localMonthKey(date) !== month) continue;
    if (receipt.currency !== currency) otherCurrencyReceipts += 1;
    else sameCurrency.push(receipt);
  }
  return {
    total: roundForCurrency(sameCurrency.reduce((sum, receipt) => sum + receipt.total, 0), currency),
    tripCount: sameCurrency.length,
    otherCurrencyReceipts,
    stores: [...new Set(sameCurrency.map((receipt) => receipt.storeName).filter((name): name is string => Boolean(name)))],
  };
}

export interface MonthInsight {
  month: string; // "2026-11"
  total: number;
  tripCount: number;
  averageTripCost: number;
}

export interface StoreSpending {
  name: string;
  total: number;
  tripCount: number;
}

export interface SpendingInsights {
  current: MonthInsight;
  previous: MonthInsight;
  /** Current minus previous month total (same currency). */
  changeAmount: number;
  /** Percent change vs. last month, or null when last month had no spending in this currency. */
  changePercent: number | null;
  /** Current-month spending grouped by store snapshot, largest first. */
  byStore: StoreSpending[];
  /** Receipts from the current month excluded because they were saved in another currency. */
  otherCurrencyReceipts: number;
}

const monthInsightFor = (receipts: Receipt[], currency: CurrencyCode, month: string): MonthInsight => {
  const inMonth = receipts.filter((receipt) => receipt.currency === currency && localMonthKey(new Date(receipt.finishedAt)) === month);
  const total = roundForCurrency(inMonth.reduce((sum, receipt) => sum + receipt.total, 0), currency);
  return {
    month,
    total,
    tripCount: inMonth.length,
    averageTripCost: inMonth.length > 0 ? roundForCurrency(total / inMonth.length, currency) : 0,
  };
};

/** Month-over-month comparison, average trip cost, and current-month breakdown by store for one currency. */
export function spendingInsights(receipts: Receipt[], currency: CurrencyCode, now: Date = new Date()): SpendingInsights {
  const currentMonth = localMonthKey(now);
  const previousMonth = localMonthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const current = monthInsightFor(receipts, currency, currentMonth);
  const previous = monthInsightFor(receipts, currency, previousMonth);
  const changeAmount = roundForCurrency(current.total - previous.total, currency);
  const changePercent = previous.total > 0 ? Math.round((changeAmount / previous.total) * 1000) / 10 : null;

  const byStoreMap = new Map<string, StoreSpending>();
  let otherCurrencyReceipts = 0;
  for (const receipt of receipts) {
    const date = new Date(receipt.finishedAt);
    if (Number.isNaN(date.getTime()) || localMonthKey(date) !== currentMonth) continue;
    if (receipt.currency !== currency) {
      otherCurrencyReceipts += 1;
      continue;
    }
    const name = receipt.storeName?.trim() || receipt.listName?.trim() || "Shopping trip";
    const existing = byStoreMap.get(name);
    if (existing) {
      existing.total = roundForCurrency(existing.total + receipt.total, currency);
      existing.tripCount += 1;
    } else {
      byStoreMap.set(name, { name, total: roundForCurrency(receipt.total, currency), tripCount: 1 });
    }
  }
  const byStore = [...byStoreMap.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return { current, previous, changeAmount, changePercent, byStore, otherCurrencyReceipts };
}

/**
 * Total spending per month for the last `months` months (oldest first, current month last),
 * in one currency. Months with no spending come back as explicit zeros so charts keep their shape.
 */
export function monthlySpendingSeries(receipts: Receipt[], currency: CurrencyCode, now: Date = new Date(), months = 6): MonthInsight[] {
  const series: MonthInsight[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const month = localMonthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1));
    series.push(monthInsightFor(receipts, currency, month));
  }
  return series;
}

export interface PriceSighting {
  name: string;
  price: number;
  finishedAt: string;
  storeName: string | null;
  currency: CurrencyCode;
}

interface SightingWithReceipt extends PriceSighting {
  receiptId: string;
}

/** Every sighting of an item name across receipts, newest first (same currency as the given receipts). */
function sightingsByName(receipts: Receipt[], currency: CurrencyCode): Map<string, SightingWithReceipt[]> {
  const sorted = [...receipts]
    .filter((receipt) => receipt.currency === currency && !Number.isNaN(new Date(receipt.finishedAt).getTime()))
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const groups = new Map<string, SightingWithReceipt[]>();
  for (const receipt of sorted) {
    for (const line of receipt.lines) {
      const key = normalizeSearchText(line.name);
      if (!key) continue;
      const sighting: SightingWithReceipt = {
        name: line.name,
        price: line.price,
        finishedAt: receipt.finishedAt,
        storeName: receipt.storeName ?? receipt.listName ?? null,
        currency: receipt.currency,
        receiptId: receipt.id,
      };
      const group = groups.get(key);
      if (group) group.push(sighting);
      else groups.set(key, [sighting]);
    }
  }
  return groups;
}

/** The most recent price paid per item name in one currency, newest sighting first. */
export function latestPriceSightings(receipts: Receipt[], currency: CurrencyCode): PriceSighting[] {
  return [...sightingsByName(receipts, currency).values()]
    .map((group) => group[0])
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .map(({ receiptId: _receiptId, ...sighting }) => sighting);
}

/** The price paid for `name` on the most recent earlier receipt (same currency), if any. */
export function previousPriceSighting(receipts: Receipt[], receipt: Receipt, name: string): PriceSighting | null {
  const key = normalizeSearchText(name);
  if (!key) return null;
  const at = new Date(receipt.finishedAt).getTime();
  const group = sightingsByName(receipts, receipt.currency).get(key) ?? [];
  const previous = group.find((sighting) => sighting.receiptId !== receipt.id && new Date(sighting.finishedAt).getTime() < at);
  if (!previous) return null;
  const { receiptId: _receiptId, ...sighting } = previous;
  return sighting;
}

export interface PriceChange {
  name: string;
  /** Most recent price paid. */
  currentPrice: number;
  /** Price before that. */
  previousPrice: number;
  changeAmount: number;
  changePercent: number | null;
  finishedAt: string;
  storeName: string | null;
  /** Every sighting, oldest first — for drawing the trend. */
  history: PriceSighting[];
}

/** Items whose latest price differs from the time before it, most recently changed first. */
export function priceChanges(receipts: Receipt[], currency: CurrencyCode): PriceChange[] {
  const changes: PriceChange[] = [];
  for (const group of sightingsByName(receipts, currency).values()) {
    if (group.length < 2) continue;
    const [latest, previous] = group;
    const changeAmount = roundForCurrency(latest.price - previous.price, currency);
    if (changeAmount === 0) continue;
    changes.push({
      name: latest.name,
      currentPrice: latest.price,
      previousPrice: previous.price,
      changeAmount,
      changePercent: previous.price > 0 ? Math.round((changeAmount / previous.price) * 1000) / 10 : null,
      finishedAt: latest.finishedAt,
      storeName: latest.storeName,
      history: [...group].reverse().map(({ receiptId: _receiptId, ...sighting }) => sighting),
    });
  }
  return changes.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}

/**
 * The list Home offers to continue: pinned lists first, then in-cart work,
 * then the most recently used list.
 */
export function continueList(state: AppStateV2): ShoppingList | null {
  const live = liveLists(state.lists);
  const pinned = live.filter((list) => list.pinned);
  if (pinned.length > 0) {
    const pinnedWithCart = pinned.filter((list) => list.items.some((item) => item.checked));
    const pool = pinnedWithCart.length > 0 ? pinnedWithCart : pinned;
    return [...pool].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }
  const withCart = live
    .filter((list) => list.items.some((item) => item.checked))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (withCart.length > 0) return withCart[0];
  const lastUsed = live
    .filter((list) => list.lastShoppedAt !== null)
    .sort((a, b) => (b.lastShoppedAt ?? "").localeCompare(a.lastShoppedAt ?? ""));
  const active = activeListOf(state);
  return lastUsed[0] ?? mostRecentList(live) ?? (active && active.archivedAt === null ? active : null);
}

export interface ListSummary {
  itemCount: number;
  doneCount: number;
  planned: number;
  inCart: number;
  progress: number; // 0..1
}

export function listSummary(list: ShoppingList, currency?: CurrencyCode): ListSummary {
  const itemCount = list.items.length;
  const doneCount = checkedCount(list.items);
  return {
    itemCount,
    doneCount,
    planned: plannedTotal(list.items, currency),
    inCart: cartTotal(list.items, currency),
    progress: itemCount === 0 ? 0 : doneCount / itemCount,
  };
}

export function recentReceipts(state: AppStateV2, limit = 3): Receipt[] {
  return [...state.receipts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, limit);
}

export interface ReceiptMonth {
  key: string; // "2026-11"
  receipts: Receipt[];
}

/** Newest month first, newest receipt first inside each month. */
export function receiptsByMonth(receipts: Receipt[]): ReceiptMonth[] {
  const sorted = [...receipts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const months: ReceiptMonth[] = [];
  for (const receipt of sorted) {
    const date = new Date(receipt.finishedAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const month = months.find((entry) => entry.key === key);
    if (month) month.receipts.push(receipt);
    else months.push({ key, receipts: [receipt] });
  }
  return months;
}
