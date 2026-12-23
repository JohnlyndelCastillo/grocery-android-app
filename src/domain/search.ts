import { localMonthKey } from "./dates";
import type { Item, Receipt, ShoppingList } from "./types";

export type ListFilter = "all" | "active" | "archived";
export type ReceiptView = "all" | "this-month" | "by-store";

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function matches(query: string, ...values: string[]): boolean {
  const needle = normalizeSearchText(query);
  return !needle || values.some((value) => normalizeSearchText(value).includes(needle));
}

export function filterLists(lists: ShoppingList[], query: string, filter: ListFilter = "all"): ShoppingList[] {
  return lists.filter((list) => {
    const archived = list.archivedAt !== null;
    if (filter === "active" && archived) return false;
    if (filter === "archived" && !archived) return false;
    return matches(query, list.name);
  });
}

export function filterItems(items: Item[], query: string): Item[] {
  return items.filter((item) => matches(query, item.name));
}

export function filterReceipts(receipts: Receipt[], query: string, view: ReceiptView = "all", now: Date = new Date()): Receipt[] {
  const month = localMonthKey(now);
  return receipts.filter((receipt) => {
    const date = new Date(receipt.finishedAt);
    if (Number.isNaN(date.getTime())) return false;
    if (view === "this-month" && localMonthKey(date) !== month) return false;
    return matches(query, receipt.listName ?? "", receipt.storeName ?? "", ...receipt.lines.map((line) => line.name));
  });
}

export interface ReceiptStoreGroup {
  key: string;
  name: string;
  receipts: Receipt[];
}

export function receiptsByStore(receipts: Receipt[]): ReceiptStoreGroup[] {
  const groups = new Map<string, ReceiptStoreGroup>();
  const sorted = [...receipts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  for (const receipt of sorted) {
    const name = receipt.storeName?.trim() || "No store";
    const key = normalizeSearchText(name) || "no-store";
    const group = groups.get(key);
    if (group) group.receipts.push(receipt);
    else groups.set(key, { key, name, receipts: [receipt] });
  }
  return [...groups.values()].sort((a, b) => {
    if (a.key === "no store") return 1;
    if (b.key === "no store") return -1;
    return a.name.localeCompare(b.name);
  });
}
