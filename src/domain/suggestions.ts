import { normalizeSearchText } from "./search";
import type { AppStateV2, CurrencyCode, ItemCategory } from "./types";

/**
 * Price memory for quick-add: the most recent known unit price, unit, category, and store
 * for an item name, learned from past receipts first and then from existing lists.
 */
export interface ItemSuggestion {
  name: string;
  /** Last known unit price in the requested currency. Omitted when never priced. */
  price?: number;
  unit?: string;
  note?: string;
  category?: ItemCategory;
  storeName?: string | null;
}

export interface SuggestionOptions {
  /** Only receipts made in this currency count as price memory. Lists have no currency, so they always count. */
  currency?: CurrencyCode;
  query?: string;
  limit?: number;
}

/**
 * Builds the suggestion index. Newer knowledge wins per normalized name: receipts are
 * scanned newest first, then lists most-recently-updated first, and the first entry seen
 * for a name is kept whole (price/unit/category/store from the same sighting).
 */
export function buildItemSuggestions(state: AppStateV2, { currency, query = "", limit = 8 }: SuggestionOptions = {}): ItemSuggestion[] {
  const byName = new Map<string, ItemSuggestion>();
  const remember = (candidate: ItemSuggestion) => {
    const key = normalizeSearchText(candidate.name);
    if (!key || byName.has(key)) return;
    byName.set(key, candidate);
  };

  const receipts = [...state.receipts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  for (const receipt of receipts) {
    if (currency && receipt.currency !== currency) continue;
    for (const line of receipt.lines) {
      remember({
        name: line.name,
        ...(line.price > 0 ? { price: line.price } : {}),
        ...(line.unit ? { unit: line.unit } : {}),
        ...(line.note ? { note: line.note } : {}),
        ...(line.category ? { category: line.category } : {}),
        storeName: receipt.storeName ?? receipt.listName ?? null,
      });
    }
  }

  const lists = [...state.lists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const list of lists) {
    const store = list.storeId ? state.stores.find((entry) => entry.id === list.storeId) : undefined;
    for (const item of list.items) {
      remember({
        name: item.name,
        ...(item.price > 0 ? { price: item.price } : {}),
        ...(item.unit ? { unit: item.unit } : {}),
        ...(item.note ? { note: item.note } : {}),
        ...(item.category ? { category: item.category } : {}),
        storeName: store?.name ?? null,
      });
    }
  }

  const needle = normalizeSearchText(query);
  const all = [...byName.values()];
  if (!needle) return all.slice(0, limit);
  const startsWith: ItemSuggestion[] = [];
  const contains: ItemSuggestion[] = [];
  for (const suggestion of all) {
    const key = normalizeSearchText(suggestion.name);
    if (key.startsWith(needle)) startsWith.push(suggestion);
    else if (key.includes(needle)) contains.push(suggestion);
  }
  return [...startsWith, ...contains].slice(0, limit);
}
