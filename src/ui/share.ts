import { cartTotal, lineTotal, plannedTotal } from "../domain/totals";
import type { Receipt, ShoppingList } from "../domain/types";
import { budgetStatus } from "../domain/budget";
import { formatReceiptDate, makeMoney, type Money } from "./format";

const itemLine = (name: string, qty: number, unit: string | undefined, price: number, money: Money, extras: string[] = []): string => {
  const parts = [unit, ...extras].filter(Boolean);
  const suffix = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  return `- ${name} x${qty}${suffix}: ${money.format(lineTotal({ id: "", name, qty, price, checked: true }, money.currency))}`;
};

/** Clean plain text for sharing or copying a whole list. */
export function formatListAsText(list: ShoppingList, storeName: string | null, money: Money): string {
  const lines = [`${list.name}${storeName ? ` (${storeName})` : ""}`];
  if (list.items.length === 0) {
    lines.push("", "(no items)");
  } else {
    lines.push("");
    for (const item of list.items) {
      const extras = [item.category, item.note].filter((part): part is string => Boolean(part));
      lines.push(itemLine(item.name, item.qty, item.unit, item.price, money, extras));
    }
  }
  lines.push("", `Planned total: ${money.format(plannedTotal(list.items, money.currency))}`);
  lines.push(`In cart: ${money.format(cartTotal(list.items, money.currency))}`);
  return lines.join("\n");
}

/** Clean plain text for sharing or copying a saved receipt, in the receipt's own currency. */
export function formatReceiptAsText(receipt: Receipt): string {
  const money = makeMoney(receipt.currency);
  const context = receipt.storeName ?? receipt.listName ?? "Shopping trip";
  const lines = [`Receipt - ${context}`, formatReceiptDate(receipt.finishedAt)];
  if (receipt.note) lines.push(`Note: ${receipt.note}`);
  lines.push("", "Items:");
  for (const line of receipt.lines) {
    const extras = [line.category, line.note].filter((part): part is string => Boolean(part));
    lines.push(itemLine(line.name, line.qty, line.unit, line.price, money, extras));
  }
  lines.push("", `Total: ${money.format(receipt.total)}`);
  if (receipt.budget !== null) {
    const status = budgetStatus(receipt.total, receipt.budget, receipt.currency);
    lines.push(`${receipt.budgetScope === "trip" ? "Trip budget" : "Daily budget"}: ${money.format(receipt.budget)}`);
    if (status.state === "over") lines.push(`Over by: ${money.format(status.amount)}`);
    else if (status.state !== "none") lines.push(`Left: ${money.format(status.amount)}`);
  }
  return lines.join("\n");
}

export type ShareOutcome = "shared" | "copied" | "dismissed" | "failed";

/**
 * Shares text via the Web Share API when available, otherwise copies it to the
 * clipboard. Dismissing the native share sheet reports "dismissed" (not an error),
 * and a failed share falls back to copying.
 */
export async function shareOrCopyText(text: string, title?: string): Promise<ShareOutcome> {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  if (nav && typeof nav.share === "function") {
    try {
      await nav.share({ title, text });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "dismissed";
      // Fall through to clipboard copy.
    }
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return "copied";
    }
  } catch {
    // Clipboard unavailable or denied.
  }
  return "failed";
}
