import { describe, expect, it } from "vitest";
import { filterItems, filterLists, filterReceipts, normalizeSearchText, receiptsByStore } from "../../src/domain/search";
import { makeItem, makeList, makeReceipt } from "../helpers/appState";

describe("search text", () => {
  it("ignores case, accents and repeated whitespace", () => {
    expect(normalizeSearchText("  Crème   BRÛLÉE ")).toBe("creme brulee");
  });
});

describe("list and item search", () => {
  const active = makeList("Bákery run", [], { id: "active" });
  const archived = makeList("Market run", [], { id: "archived", archivedAt: "2026-11-01T00:00:00.000Z" });

  it("matches list names and applies active or archived filters", () => {
    expect(filterLists([active, archived], "BAKERY").map((list) => list.id)).toEqual(["active"]);
    expect(filterLists([active, archived], "", "active").map((list) => list.id)).toEqual(["active"]);
    expect(filterLists([active, archived], "", "archived").map((list) => list.id)).toEqual(["archived"]);
  });

  it("matches item names without regard to accents", () => {
    const items = [makeItem({ id: "1", name: "Café beans" }), makeItem({ id: "2", name: "Rice" })];
    expect(filterItems(items, "cafe").map((item) => item.id)).toEqual(["1"]);
    expect(filterItems(items, "")).toEqual(items);
  });
});

describe("receipt search and views", () => {
  const now = new Date(2026, 10, 22, 12);
  const recent = makeReceipt({ id: "recent", finishedAt: new Date(2026, 10, 20, 12).toISOString(), listName: "Weekly shop", storeName: "Market", lines: [{ name: "Rice", qty: 1, price: 20 }] });
  const otherStore = makeReceipt({ id: "bakery", finishedAt: new Date(2026, 10, 18, 12).toISOString(), listName: "Bread", storeName: "Bakery", lines: [{ name: "Bread", qty: 1, price: 30 }] });
  const old = makeReceipt({ id: "old", finishedAt: new Date(2026, 9, 20, 12).toISOString(), listName: "Old trip", storeName: "Market", lines: [] });

  it("searches list names, stores and purchased items", () => {
    expect(filterReceipts([recent, otherStore, old], "weekly", "all", now).map((receipt) => receipt.id)).toEqual(["recent"]);
    expect(filterReceipts([recent, otherStore, old], "bakery", "all", now).map((receipt) => receipt.id)).toEqual(["bakery"]);
    expect(filterReceipts([recent, otherStore, old], "rice", "all", now).map((receipt) => receipt.id)).toEqual(["recent"]);
  });

  it("filters the current local month and groups trips by store", () => {
    expect(filterReceipts([recent, otherStore, old], "", "this-month", now).map((receipt) => receipt.id)).toEqual(["recent", "bakery"]);
    const groups = receiptsByStore([recent, otherStore, old]);
    expect(groups.map((group) => group.name)).toEqual(["Bakery", "Market"]);
    expect(groups[1].receipts.map((receipt) => receipt.id)).toEqual(["recent", "old"]);
  });
});
