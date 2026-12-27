import type { CurrencyCode, Item, Receipt, ReceiptLine } from "./types";
import { cartTotal, lineTotal, roundForCurrency } from "./totals";

export interface ReceiptContext {
  currency: CurrencyCode;
  budget: number | null;
  now?: Date;
  id?: string;
  listId?: string | null;
  listName?: string | null;
  storeName?: string | null;
  remainingBudgetAtTime?: number | null;
}

// Only checked (in-cart) items are bought, so only those go on the receipt.
// Returns null when the cart is empty: there is nothing to save.
export function buildReceipt(
  items: Item[],
  {
    currency,
    budget,
    now = new Date(),
    id = crypto.randomUUID(),
    listId = null,
    listName = null,
    storeName = null,
    remainingBudgetAtTime = null,
  }: ReceiptContext,
): Receipt | null {
  const bought = items.filter((i) => i.checked);
  if (bought.length === 0) return null;
  return {
    id,
    finishedAt: now.toISOString(),
    currency,
    lines: bought.map(({ name, qty, price, unit, note, category }) => ({
      name,
      qty,
      price,
      ...(unit ? { unit } : {}),
      ...(note ? { note } : {}),
      ...(category ? { category } : {}),
    })),
    total: cartTotal(items, currency),
    budget,
    budgetScope: "trip",
    listId,
    listName,
    storeName,
    remainingBudgetAtTime,
  };
}

export type ReceiptLineInput = ReceiptLine;

export interface ReceiptMetadataChanges {
  /** Trimmed; empty clears the store snapshot to null. */
  storeName?: string | null;
  /** ISO timestamp; an unparseable value rejects the whole edit. */
  finishedAt?: string;
  /** Trimmed; empty removes the note. */
  note?: string;
}

/** Edits a receipt's metadata snapshot only — lines, total, budget, and currency are untouched. */
export function updateReceipt(receipts: Receipt[], receiptId: string, changes: ReceiptMetadataChanges): Receipt[] {
  if (changes.finishedAt !== undefined) {
    const date = new Date(changes.finishedAt);
    if (Number.isNaN(date.getTime())) return receipts;
  }
  return receipts.map((receipt) => {
    if (receipt.id !== receiptId) return receipt;
    const next: Receipt = { ...receipt };
    if (changes.storeName !== undefined) next.storeName = changes.storeName?.trim() ? changes.storeName.trim() : null;
    if (changes.finishedAt !== undefined) next.finishedAt = new Date(changes.finishedAt).toISOString();
    if (changes.note !== undefined) {
      const note = changes.note.trim();
      if (note) next.note = note;
      else delete next.note;
    }
    return next;
  });
}

/**
 * Appends a forgotten line to a receipt and recomputes its total from all lines,
 * rounded in the receipt's own currency. Blank names and negative/non-finite
 * quantities or prices are rejected (the list is returned unchanged).
 */
export function addReceiptLine(receipts: Receipt[], receiptId: string, line: ReceiptLine): Receipt[] {
  const name = line.name?.trim();
  if (!name || !Number.isFinite(line.qty) || line.qty < 0 || !Number.isFinite(line.price) || line.price < 0) return receipts;
  const cleanLine: ReceiptLine = {
    name,
    qty: line.qty,
    price: line.price,
    ...(line.unit?.trim() ? { unit: line.unit.trim() } : {}),
    ...(line.note?.trim() ? { note: line.note.trim() } : {}),
    ...(line.category ? { category: line.category } : {}),
  };
  return receipts.map((receipt) => {
    if (receipt.id !== receiptId) return receipt;
    const lines = [...receipt.lines, cleanLine];
    const total = roundForCurrency(
      lines.reduce((sum, entry) => sum + lineTotal({ ...entry, id: "", checked: true }, receipt.currency), 0),
      receipt.currency,
    );
    // Keep the budget remainder in step with the new total instead of leaving the finish-time snapshot stale.
    const remainingBudgetAtTime =
      receipt.budget === null ? receipt.remainingBudgetAtTime : roundForCurrency(receipt.budget - total, receipt.currency);
    return { ...receipt, lines, total, remainingBudgetAtTime };
  });
}

// Newest receipt first.
export const addReceipt = (receipts: Receipt[], receipt: Receipt): Receipt[] => [receipt, ...receipts];

export const removeReceipt = (receipts: Receipt[], id: string): Receipt[] =>
  receipts.filter((r) => r.id !== id);

/** Purchased lines become fresh, fully unchecked items. The receipt is never changed. */
export function itemsFromReceipt(receipt: Receipt, id: () => string = () => crypto.randomUUID()): Item[] {
  return receipt.lines.map((line) => ({
    id: id(),
    name: line.name,
    qty: line.qty,
    price: line.price,
    checked: false,
    ...(line.unit ? { unit: line.unit } : {}),
    ...(line.note ? { note: line.note } : {}),
    ...(line.category ? { category: line.category } : {}),
  }));
}

/** The receipt's lines at the given indexes (out-of-range indexes ignored), as fresh unchecked items. */
export function itemsFromReceiptLines(
  receipt: Receipt,
  lineIndexes: readonly number[],
  id: () => string = () => crypto.randomUUID(),
): Item[] {
  const wanted = new Set(lineIndexes);
  const subset = { ...receipt, lines: receipt.lines.filter((_, index) => wanted.has(index)) };
  return itemsFromReceipt(subset, id);
}
