import { describe, expect, it } from "vitest";
import { addReceipt, addReceiptLine, buildReceipt, itemsFromReceipt, removeReceipt, updateReceipt } from "../../src/domain/receipts";
import type { Item } from "../../src/domain/types";

const rice: Item = { id: "1", name: "Rice", qty: 2, price: 50, checked: true };
const eggs: Item = { id: "2", name: "Eggs", qty: 1, price: 30, checked: false };
const ctx = { currency: "PHP" as const, budget: 150, now: new Date("2026-10-30T08:00:00Z"), id: "r1" };

describe("buildReceipt", () => {
  it("includes only checked items and totals them", () => {
    expect(buildReceipt([rice, eggs], ctx)).toEqual({
      id: "r1",
      finishedAt: "2026-10-30T08:00:00.000Z",
      currency: "PHP",
      lines: [{ name: "Rice", qty: 2, price: 50 }],
      total: 100,
      budget: 150,
      budgetScope: "trip",
      listId: null,
      listName: null,
      storeName: null,
      remainingBudgetAtTime: null,
    });
  });

  it("snapshots the list, store and remaining budget context", () => {
    const receipt = buildReceipt([rice], {
      ...ctx,
      listId: "list-1",
      listName: "Weekly shop",
      storeName: "Market",
      remainingBudgetAtTime: 50,
    })!;
    expect(receipt).toMatchObject({
      listId: "list-1",
      listName: "Weekly shop",
      storeName: "Market",
      remainingBudgetAtTime: 50,
    });
  });

  it("returns null when nothing is in the cart", () => {
    expect(buildReceipt([eggs], ctx)).toBeNull();
    expect(buildReceipt([], ctx)).toBeNull();
  });

  it("copies the data so later item edits don't change the receipt", () => {
    const items = [{ ...rice }];
    const receipt = buildReceipt(items, ctx)!;
    items[0].price = 999;
    expect(receipt.lines[0].price).toBe(50);
  });
});

  it("snapshots unit, note and category onto receipt lines", () => {
    const detailed: Item = { ...rice, unit: "kg", note: "ripe", category: "Produce" };
    const receipt = buildReceipt([detailed], ctx)!;
    expect(receipt.lines[0]).toEqual({ name: "Rice", qty: 2, price: 50, unit: "kg", note: "ripe", category: "Produce" });
  });

describe("updateReceipt", () => {
  const base = buildReceipt([rice], ctx)!;

  it("edits store, date and note without touching lines or total", () => {
    const next = updateReceipt([base], base.id, {
      storeName: "  Corner shop ",
      finishedAt: "2026-11-02T09:30:00.000Z",
      note: " weekly ",
    })[0];
    expect(next).toMatchObject({
      storeName: "Corner shop",
      finishedAt: "2026-11-02T09:30:00.000Z",
      note: "weekly",
      total: 100,
      lines: [{ name: "Rice", qty: 2, price: 50 }],
    });
  });

  it("clears store and note when given blanks, and rejects an invalid date", () => {
    const cleared = updateReceipt([{ ...base, storeName: "Market", note: "old" }], base.id, { storeName: " ", note: "" })[0];
    expect(cleared.storeName).toBeNull();
    expect(cleared.note).toBeUndefined();
    const list = [base];
    expect(updateReceipt(list, base.id, { finishedAt: "not-a-date" })).toBe(list);
    expect(updateReceipt(list, "missing", { note: "x" })).toEqual(list);
  });
});

describe("addReceiptLine", () => {
  it("appends a forgotten line and recomputes the total in the receipt currency", () => {
    const base = buildReceipt([rice], ctx)!; // 2 x 50 = 100 PHP
    const next = addReceiptLine([base], base.id, { name: " Milk ", qty: 1, price: 120, unit: "L", category: "Dairy" })[0];
    expect(next.lines).toHaveLength(2);
    expect(next.lines[1]).toEqual({ name: "Milk", qty: 1, price: 120, unit: "L", category: "Dairy" });
    expect(next.total).toBe(220);
    expect(next.remainingBudgetAtTime).toBe(-70); // 150 budget - 220 new total, no longer the stale finish-time snapshot
  });

  it("rounds VND totals to whole đồng", () => {
    const receipt = { ...buildReceipt([rice], ctx)!, currency: "VND" as const, total: 100 };
    const next = addReceiptLine([receipt], receipt.id, { name: "Tea", qty: 1, price: 50.6 })[0];
    expect(next.total).toBe(151);
  });

  it("rejects blank names and invalid quantities or prices", () => {
    const base = buildReceipt([rice], ctx)!;
    const list = [base];
    expect(addReceiptLine(list, base.id, { name: " ", qty: 1, price: 1 })).toBe(list);
    expect(addReceiptLine(list, base.id, { name: "Milk", qty: -1, price: 1 })).toBe(list);
    expect(addReceiptLine(list, base.id, { name: "Milk", qty: 1, price: Number.NaN })).toBe(list);
  });
});

describe("receipt list helpers", () => {
  it("puts the newest receipt first and can remove by id", () => {
    const a = buildReceipt([rice], { ...ctx, id: "a" })!;
    const b = buildReceipt([rice], { ...ctx, id: "b" })!;
    const list = addReceipt(addReceipt([], a), b);
    expect(list.map((r) => r.id)).toEqual(["b", "a"]);
    expect(removeReceipt(list, "b").map((r) => r.id)).toEqual(["a"]);
  });
});

describe("itemsFromReceipt", () => {
  it("turns purchased lines into fresh unchecked items", () => {
    const receipt = buildReceipt([rice, eggs], ctx)!;
    let n = 0;
    const items = itemsFromReceipt(receipt, () => `new-${++n}`);
    expect(items).toEqual([{ id: "new-1", name: "Rice", qty: 2, price: 50, checked: false }]);
  });

  it("restores unit, note and category from receipt lines", () => {
    const detailed: Item = { ...rice, unit: "kg", note: "ripe", category: "Produce" };
    const receipt = buildReceipt([detailed], ctx)!;
    expect(itemsFromReceipt(receipt, () => "x")[0]).toMatchObject({ unit: "kg", note: "ripe", category: "Produce", checked: false });
  });

  it("keeps every line, including a zero quantity", () => {
    const receipt = buildReceipt([{ ...rice, qty: 0 }], ctx)!;
    expect(itemsFromReceipt(receipt, () => "x")).toEqual([{ id: "x", name: "Rice", qty: 0, price: 50, checked: false }]);
  });
});
