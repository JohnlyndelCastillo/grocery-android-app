import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createList } from "../../src/domain/lists";
import type { CurrencyCode, Item } from "../../src/domain/types";
import { useGroceryList } from "../../src/ui/hooks/useGroceryList";
import { makeItem, makeList, makeReceipt, makeState, makeStorage, makeStore } from "../helpers/appState";
import { renderHook } from "../helpers/renderHook";

const rice: Item = makeItem({ id: "1", name: "Rice", qty: 2, price: 50, checked: true }); // 100, in the cart
const eggs: Item = makeItem({ id: "2", name: "Eggs", qty: 1, price: 30, checked: false }); // 30, still needed

function setup(items: Item[] = [rice, eggs], budget: number | null = null, selectedListId: string | null = null) {
  const test = makeStorage(makeState({ lists: [makeList("My list", items)], activeListId: "list-1" }), budget);
  const hook = renderHook(() => useGroceryList(test.storage, selectedListId));
  return { ...test, ...hook };
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("useGroceryList: derived values", () => {
  it("splits items by tab and totals them", () => {
    const { result } = setup();
    expect(result.current.visibleItems.map((i) => i.name)).toEqual(["Eggs"]);
    expect(result.current.doneCount).toBe(1);
    expect(result.current.cartText).toContain("PHP\u00a0100");
    expect(result.current.plannedText).toContain("PHP\u00a0130");
    expect(result.current.spentToday.amount).toBe(100);

    act(() => result.current.changeTab("cart"));
    expect(result.current.visibleItems.map((i) => i.name)).toEqual(["Rice"]);
  });

  it("reports when the current trip cart passes its budget", () => {
    expect(setup([rice, eggs], 150).result.current.overBudget).toBe(false);
    expect(setup([rice, eggs], 50).result.current.overBudget).toBe(true);
  });

  it("keeps other receipts out of the current trip budget status", () => {
    const test = makeStorage(
      makeState({
        lists: [makeList("My list", [rice])],
        activeListId: "list-1",
        receipts: [makeReceipt({ id: "today", finishedAt: new Date().toISOString(), total: 150 })],
      }),
      200,
    );
    const { result } = renderHook(() => useGroceryList(test.storage));
    expect(result.current.spentToday.amount).toBe(250);
    expect(result.current.budgetStatus).toEqual({ state: "left", amount: 100 });
  });

  it("shows a selected list even when it is not the active one", () => {
    const other = makeList("Other", [makeItem({ id: "9", name: "Milk", checked: false })], { id: "other" });
    const test = makeStorage(makeState({ lists: [makeList("My list", [rice]), other], activeListId: "list-1" }));
    const { result } = renderHook(() => useGroceryList(test.storage, "other"));
    expect(result.current.items.map((item) => item.name)).toEqual(["Milk"]);
  });
});

describe("useGroceryList: items", () => {
  it("saves every change to the whole app state", () => {
    const { result, saved } = setup();
    act(() => result.current.addItem("Milk"));
    expect(result.current.items.map((i) => i.name)).toEqual(["Rice", "Eggs", "Milk"]);
    expect(saved().lists[0].items).toEqual(result.current.items);

    act(() => result.current.setQty("2", 6));
    expect(result.current.items.find((i) => i.id === "2")?.qty).toBe(6);
    expect(saved().lists[0].items.find((item) => item.id === "2")?.qty).toBe(6);
  });

  it("'mark all in cart' can check and uncheck everything", () => {
    const { result } = setup();
    act(() => result.current.checkAll(true));
    expect(result.current.doneCount).toBe(2);
    act(() => result.current.checkAll(false));
    expect(result.current.doneCount).toBe(0);
  });
});

describe("useGroceryList: selecting and deleting", () => {
  it("checking an item removes it from the selection", () => {
    const { result } = setup([eggs, { ...rice, checked: false }]);
    act(() => result.current.toggleSelectionMode());
    act(() => result.current.changeSelection("1", true));
    expect(result.current.selectedIds.has("1")).toBe(true);
    act(() => result.current.setChecked("1", true));
    expect(result.current.selectedIds.size).toBe(0);
  });

  it("asks nothing when no item is selected", () => {
    const { result } = setup();
    act(() => result.current.requestDeleteSelected());
    expect(result.current.pendingDelete).toBeNull();
  });

  it("deletes the selection after confirming, leaves select mode, and offers undo", () => {
    const { result, saved } = setup();
    act(() => result.current.toggleSelectionMode());
    act(() => result.current.changeSelection("2", true));
    act(() => result.current.requestDeleteSelected());
    expect(result.current.pendingDelete?.prompt).toBe("This will permanently remove 1 item from your list.");
    expect(result.current.items).toHaveLength(2); // nothing is deleted until confirmed

    act(() => result.current.confirmDelete());
    expect(result.current.items.map((i) => i.name)).toEqual(["Rice"]);
    expect(saved().lists[0].items).toEqual([rice]);
    expect(result.current.pendingDelete).toBeNull();
    expect(result.current.selectionMode).toBe(false);
    expect(result.current.undo?.message).toBe("1 item deleted.");
  });

  it("cancelling a delete changes nothing", () => {
    const { result } = setup();
    act(() => result.current.requestDeleteOne("2", "Eggs"));
    expect(result.current.pendingDelete?.prompt).toBe("This will permanently remove Eggs from your list.");
    act(() => result.current.cancelDelete());
    act(() => result.current.confirmDelete()); // nothing pending: a no-op
    expect(result.current.items).toHaveLength(2);
    expect(result.current.undo).toBeNull();
  });

  it("undo puts the items back, and the banner expires after 6 seconds", () => {
    vi.useFakeTimers();
    const { result, saved } = setup();
    act(() => result.current.quickDelete("2", "Eggs"));
    expect(result.current.undo?.message).toBe("Eggs deleted.");

    act(() => result.current.undoDelete());
    expect(result.current.items.map((i) => i.name).sort()).toEqual(["Eggs", "Rice"]);
    expect(saved().lists[0].items.map((item) => item.name).sort()).toEqual(["Eggs", "Rice"]);
    expect(result.current.undo).toBeNull();

    act(() => result.current.quickDelete("2", "Eggs"));
    act(() => { vi.advanceTimersByTime(5999); });
    expect(result.current.undo).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.undo).toBeNull();
  });
});

describe("useGroceryList: budget and currency", () => {
  it("moves a saved daily budget onto the active list once", () => {
    const legacyList = makeList("Legacy list", [rice]);
    const test = makeStorage(makeState({ lists: [legacyList], activeListId: legacyList.id }), 300);
    const { result } = renderHook(() => useGroceryList(test.storage));
    expect(result.current.tripBudget).toBe(300);
    expect(test.saved().lists[0].tripBudget).toBe(300);
    expect(test.storage.saveDailyBudget).toHaveBeenLastCalledWith(null);
  });

  it("keeps trip budgets separate when switching lists", () => {
    const first = makeList("First", [rice], { id: "first", tripBudget: 100 });
    const second = makeList("Second", [eggs], { id: "second", tripBudget: 250 });
    const test = makeStorage(makeState({ lists: [first, second], activeListId: first.id }));
    const firstHook = renderHook(() => useGroceryList(test.storage, "first"));
    const secondHook = renderHook(() => useGroceryList(test.storage, "second"));
    expect(firstHook.result.current.tripBudget).toBe(100);
    expect(secondHook.result.current.tripBudget).toBe(250);
    act(() => firstHook.result.current.saveTripBudget("125"));
    expect(firstHook.result.current.tripBudget).toBe(125);
    expect(secondHook.result.current.tripBudget).toBe(250);
  });

  it("saves a trip budget, ignores an invalid one, and clears on empty", () => {
    const { result, saved } = setup();
    act(() => result.current.saveTripBudget("120"));
    expect(result.current.tripBudget).toBe(120);
    expect(saved().lists[0].tripBudget).toBe(120);

    act(() => result.current.saveTripBudget("-5"));
    expect(result.current.tripBudget).toBe(120);

    act(() => result.current.saveTripBudget(""));
    expect(result.current.tripBudget).toBeNull();
  });

  it("switches to a supported currency and rejects anything else", () => {
    const { result } = setup();
    act(() => result.current.changeCurrency("USD"));
    expect(result.current.currency).toBe("USD");
    expect(localStorage.getItem("grocery-currency-v1")).toBe("USD");

    act(() => result.current.changeCurrency("XXX" as CurrencyCode));
    expect(result.current.currency).toBe("USD");
  });
});

describe("useGroceryList: finishing a trip", () => {
  it("saves a receipt of the cart, resets the list, marks it shopped and returns to the needed tab", () => {
    const { result, saved } = setup([rice, eggs], 150);
    act(() => result.current.changeTab("cart"));
    act(() => result.current.finishTrip());

    expect(result.current.receipts).toHaveLength(1);
    expect(result.current.receipts[0]).toMatchObject({
      lines: [{ name: "Rice", qty: 2, price: 50 }],
      total: 100,
      budget: 150,
      budgetScope: "trip",
      currency: "PHP",
      listId: "list-1",
      listName: "My list",
      storeName: null,
      remainingBudgetAtTime: 50,
    });
    expect(saved().receipts).toHaveLength(1);
    expect(result.current.tripBudget).toBeNull();
    expect(saved().lists[0].tripBudget).toBeNull();
    expect(result.current.doneCount).toBe(0);
    expect(result.current.items).toHaveLength(2); // the list itself is kept
    expect(result.current.activeList?.lastShoppedAt).not.toBeNull();
    expect(result.current.activeTab).toBe("needed");
    expect(result.current.notice).toContain("Receipt saved");
  });

  it("snapshots the store name", () => {
    const store = makeStore({ id: "store-1", name: "Market" });
    const test = makeStorage(makeState({ lists: [makeList("Weekly", [rice], { storeId: "store-1" })], stores: [store], activeListId: "list-1" }), 150);
    const { result } = renderHook(() => useGroceryList(test.storage));
    act(() => result.current.finishTrip());
    expect(result.current.receipts[0].storeName).toBe("Market");
  });

  it("does nothing when the cart is empty", () => {
    const { result, saved } = setup([{ ...rice, checked: false }, eggs]);
    act(() => result.current.finishTrip());
    expect(result.current.receipts).toEqual([]);
    expect(saved().receipts).toEqual([]);
    expect(result.current.notice).toBeNull();
  });

  it("keeps newest receipts first, remembers the currency used, and can delete one", () => {
    const { result } = setup([rice]);
    act(() => result.current.changeCurrency("USD"));
    act(() => result.current.finishTrip());
    act(() => result.current.checkAll(true));
    act(() => result.current.finishTrip());
    expect(result.current.receipts).toHaveLength(2);
    expect(result.current.receipts[0].currency).toBe("USD");

    const id = result.current.receipts[1].id;
    act(() => result.current.deleteReceipt(id));
    expect(result.current.receipts.map((r) => r.id)).not.toContain(id);
  });

  it("the confirmation notice expires after 4 seconds", () => {
    vi.useFakeTimers();
    const { result } = setup();
    act(() => result.current.finishTrip());
    act(() => { vi.advanceTimersByTime(3999); });
    expect(result.current.notice).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.notice).toBeNull();
  });
});

describe("useGroceryList: phase 2 items, suggestions and repeat", () => {
  it("adds items with qty, price, unit and category options", () => {
    const { result, saved } = setup();
    act(() => result.current.addItem("Chicken", { qty: 2, price: 180, unit: "kg", category: "Meat" }));
    expect(result.current.items[2]).toMatchObject({ name: "Chicken", qty: 2, price: 180, unit: "kg", category: "Meat", checked: false });
    expect(saved().lists[0].items[2].unit).toBe("kg");
  });

  it("finds an existing item by name for the duplicate prompt", () => {
    const { result } = setup();
    expect(result.current.findItemByName("EGGS")?.id).toBe("2");
    expect(result.current.findItemByName("Milk")).toBeNull();
  });

  it("edits unit, note and category, clearing them when emptied", () => {
    const { result } = setup();
    act(() => result.current.editItem("2", { name: "Eggs", qty: 12, price: 8, unit: "pcs", note: "brown", category: "Dairy" }));
    expect(result.current.items[1]).toMatchObject({ unit: "pcs", note: "brown", category: "Dairy" });
    act(() => result.current.editItem("2", { name: "Eggs", qty: 12, price: 8, unit: " ", note: "", category: undefined }));
    expect(result.current.items[1].unit).toBeUndefined();
    expect(result.current.items[1].note).toBeUndefined();
    expect(result.current.items[1].category).toBeUndefined();
  });

  it("moves an item up and down in manual order", () => {
    const { result } = setup();
    act(() => result.current.moveItem("2", -1));
    expect(result.current.items.map((i) => i.id)).toEqual(["2", "1"]);
    act(() => result.current.moveItem("2", 1));
    expect(result.current.items.map((i) => i.id)).toEqual(["1", "2"]);
  });

  it("exposes same-currency price memory as suggestions", () => {
    const receipt = makeReceipt({
      id: "r1", currency: "PHP", storeName: "Market",
      lines: [{ name: "Rice", qty: 2, price: 55, unit: "kg", category: "Pantry" }],
    });
    const otherCurrency = makeReceipt({ id: "r2", currency: "USD", lines: [{ name: "Milk", qty: 1, price: 3 }] });
    const test = makeStorage(makeState({ lists: [makeList("My list", [eggs])], activeListId: "list-1", receipts: [receipt, otherCurrency] }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    expect(result.current.itemSuggestions.find((s) => s.name === "Rice")).toMatchObject({ price: 55, unit: "kg", category: "Pantry", storeName: "Market" });
    expect(result.current.itemSuggestions.some((s) => s.name === "Milk")).toBe(false); // USD receipt excluded under PHP
  });

  it("reports planned-vs-budget separately from cart-vs-budget", () => {
    const { result } = setup([rice, eggs], 100);
    expect(result.current.plannedAmount).toBe(130);
    expect(result.current.plannedBudgetStatus).toEqual({ state: "over", amount: 30 });
    expect(result.current.budgetStatus).toEqual({ state: "exact", amount: 0 });
  });

  it("repeats only the selected receipt lines into a new list", () => {
    const receipt = makeReceipt({
      id: "r1", listName: "Weekly",
      lines: [
        { name: "Rice", qty: 2, price: 50, unit: "kg" },
        { name: "Milk", qty: 1, price: 120, unit: "L", category: "Dairy" },
      ],
    });
    const test = makeStorage(makeState({ receipts: [receipt] }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    let list: ReturnType<typeof result.current.repeatReceipt> = null;
    act(() => { list = result.current.repeatReceipt("r1", { lineIndexes: [1] }); });
    expect(list!.items).toEqual([expect.objectContaining({ name: "Milk", unit: "L", category: "Dairy", checked: false })]);
    expect(result.current.lists).toHaveLength(1);
  });

  it("merges selected receipt lines into an existing list instead of creating one", () => {
    const receipt = makeReceipt({
      id: "r1", listName: "Weekly",
      lines: [
        { name: "Rice", qty: 2, price: 50 },
        { name: "Milk", qty: 1, price: 120 },
      ],
    });
    const target = makeList("Pantry", [eggs]);
    const test = makeStorage(makeState({ lists: [target], activeListId: "list-1", receipts: [receipt] }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    let merged: ReturnType<typeof result.current.repeatReceipt> = null;
    act(() => { merged = result.current.repeatReceipt("r1", { lineIndexes: [0], targetListId: "list-1" }); });
    expect(merged!.id).toBe("list-1");
    expect(result.current.lists).toHaveLength(1);
    expect(result.current.lists[0].items.map((i) => i.name)).toEqual(["Eggs", "Rice"]);
    expect(test.saved().lists[0].items.map((i) => i.name)).toEqual(["Eggs", "Rice"]);
  });

  it("returns null when merging into a missing list or repeating no lines", () => {
    const receipt = makeReceipt({ id: "r1", lines: [{ name: "Rice", qty: 1, price: 50 }] });
    const test = makeStorage(makeState({ lists: [makeList("Pantry", [eggs])], activeListId: "list-1", receipts: [receipt] }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    act(() => { expect(result.current.repeatReceipt("r1", { targetListId: "missing" })).toBeNull(); });
    act(() => { expect(result.current.repeatReceipt("r1", { lineIndexes: [] })).toBeNull(); });
    expect(result.current.lists).toHaveLength(1);
    expect(result.current.lists[0].items).toHaveLength(1);
  });
});

describe("useGroceryList: phase 3", () => {
  it("saves, rounds and clears the monthly spending target", () => {
    const { result, saved } = setup();
    act(() => result.current.saveMonthlyBudgetTarget("1000.456"));
    expect(result.current.monthlyBudgetTarget).toBe(1000.46);
    expect(saved().monthlyBudgetTarget).toBe(1000.46);
    act(() => result.current.saveMonthlyBudgetTarget("-5"));
    expect(result.current.monthlyBudgetTarget).toBe(1000.46); // invalid is ignored
    act(() => result.current.saveMonthlyBudgetTarget(""));
    expect(result.current.monthlyBudgetTarget).toBeNull();
  });

  it("edits receipt metadata and adds a forgotten line", () => {
    const receipt = makeReceipt({ id: "r1", storeName: "Market", lines: [{ name: "Rice", qty: 2, price: 50 }] });
    const test = makeStorage(makeState({ receipts: [receipt] }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    act(() => result.current.updateReceipt("r1", { storeName: " Corner shop ", note: "weekly", finishedAt: "2026-11-03T09:00:00.000Z" }));
    expect(result.current.receipts[0]).toMatchObject({ storeName: "Corner shop", note: "weekly", finishedAt: "2026-11-03T09:00:00.000Z" });
    act(() => result.current.addReceiptLine("r1", { name: "Milk", qty: 1, price: 120 }));
    expect(result.current.receipts[0].lines).toHaveLength(2);
    expect(result.current.receipts[0].total).toBe(220);
    expect(test.saved().receipts[0].total).toBe(220);
  });

  it("pins and unpins a list", () => {
    const { result, saved } = setup();
    act(() => result.current.setListPinned("list-1", true));
    expect(result.current.lists[0].pinned).toBe(true);
    expect(saved().lists[0].pinned).toBe(true);
    act(() => result.current.setListPinned("list-1", false));
    expect(result.current.lists[0].pinned).toBe(false);
  });

  it("exposes spending insights and price changes for the selected currency", () => {
    const thisMonth = new Date();
    const lastMonth = new Date(thisMonth.getFullYear(), thisMonth.getMonth() - 1, 15);
    const receipts = [
      makeReceipt({ id: "cur", finishedAt: thisMonth.toISOString(), total: 600, storeName: "Market", lines: [{ name: "Rice", qty: 1, price: 55 }] }),
      makeReceipt({ id: "prev", finishedAt: lastMonth.toISOString(), total: 500, storeName: "Market", lines: [{ name: "Rice", qty: 1, price: 50 }] }),
    ];
    const test = makeStorage(makeState({ receipts }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    expect(result.current.spendingInsights.current.total).toBe(600);
    expect(result.current.spendingInsights.previous.total).toBe(500);
    expect(result.current.priceChanges).toEqual([
      expect.objectContaining({ name: "Rice", currentPrice: 55, previousPrice: 50 }),
    ]);
  });
});

describe("useGroceryList: batched actions use the latest state", () => {
  it("keeps every addItem and mutation made in the same event", () => {
    const { result, saved } = setup();
    const api = result.current; // captured once, before any re-render
    act(() => {
      api.addItem("Milk");
      api.addItem("Bread");
      api.setQty("2", 5);
      api.setPrice("2", 40);
    });
    expect(result.current.items.map((i) => i.name)).toEqual(["Rice", "Eggs", "Milk", "Bread"]);
    expect(result.current.items.find((i) => i.id === "2")).toMatchObject({ qty: 5, price: 40 });
    expect(saved().lists[0].items.map((i) => i.name)).toEqual(["Rice", "Eggs", "Milk", "Bread"]);
  });

  it("finishes a trip with items checked in the same event", () => {
    const { result, saved } = setup([rice, eggs], 500);
    const api = result.current;
    act(() => {
      api.setChecked("2", true);
      api.finishTrip();
    });
    expect(saved().receipts).toHaveLength(1);
    expect(saved().receipts[0]).toMatchObject({ total: 130, remainingBudgetAtTime: 370 });
    expect(saved().receipts[0].lines.map((line) => line.name)).toEqual(["Rice", "Eggs"]);
  });

  it("duplicates a list including items added in the same event", () => {
    const { result } = setup();
    const api = result.current;
    let copy: ReturnType<typeof api.duplicateList> = null;
    act(() => {
      api.addItem("Milk");
      copy = api.duplicateList("list-1");
    });
    expect(copy!.items.map((i) => i.name)).toEqual(["Rice", "Eggs", "Milk"]);
    expect(result.current.lists).toHaveLength(2);
  });

  it("deleting with undo in one event restores exactly what was deleted", () => {
    const { result } = setup();
    const api = result.current;
    act(() => {
      api.addItem("Milk");
      api.quickDelete("2", "Eggs");
    });
    expect(result.current.items.map((i) => i.name)).toEqual(["Rice", "Milk"]);
    act(() => result.current.undoDelete());
    expect(result.current.items.map((i) => i.name).sort()).toEqual(["Eggs", "Milk", "Rice"]);
  });
});

describe("useGroceryList: lists", () => {
  it("creates a list, makes it active and opens its empty editing session", () => {
    const { result } = setup([], null);
    let created: ReturnType<typeof result.current.createList> = null;
    act(() => { created = result.current.createList("  Weekly shop  "); });
    expect(created).toMatchObject({ name: "Weekly shop", items: [] });
    expect(result.current.lists.map((list) => list.name)).toEqual(["My list", "Weekly shop"]);
    expect(result.current.state.activeListId).toBe(created!.id);
    expect(result.current.activeList?.name).toBe("Weekly shop");
    expect(result.current.activeTab).toBe("needed");
  });

  it("ignores a blank list name", () => {
    const { result } = setup();
    act(() => { expect(result.current.createList("   ")).toBeNull(); });
    expect(result.current.lists).toHaveLength(1);
  });

  it("renames, duplicates, archives, restores and deletes lists", () => {
    const { result } = setup([rice, eggs]);
    act(() => result.current.renameList("list-1", "Weekly"));
    expect(result.current.lists[0].name).toBe("Weekly");

    let copy: ReturnType<typeof result.current.duplicateList> = null;
    act(() => { copy = result.current.duplicateList("list-1"); });
    expect(copy).toMatchObject({ name: "Weekly copy", storeId: null });
    expect(copy!.items.every((item) => !item.checked)).toBe(true);
    expect(copy!.items.map((item) => item.id)).not.toEqual(["1", "2"]);
    expect(result.current.lists).toHaveLength(2);
    expect(result.current.state.activeListId).toBe(copy!.id);

    act(() => result.current.archiveList(copy!.id));
    expect(result.current.findList(copy!.id)?.archivedAt).not.toBeNull();
    expect(result.current.state.activeListId).toBe("list-1");

    act(() => result.current.restoreList(copy!.id));
    expect(result.current.findList(copy!.id)?.archivedAt).toBeNull();

    act(() => result.current.deleteList(copy!.id));
    expect(result.current.lists.map((list) => list.id)).toEqual(["list-1"]);
  });

  it("edits a list's name and store, and moves it between stores", () => {
    const market = makeStore({ id: "market", name: "Market" });
    const bakery = makeStore({ id: "bakery", name: "Bakery" });
    const test = makeStorage(makeState({ lists: [makeList("Weekly", [rice])], stores: [market, bakery], activeListId: "list-1" }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    act(() => result.current.updateList("list-1", "  Bakery weekly  ", "bakery"));
    expect(result.current.lists[0]).toMatchObject({ name: "Bakery weekly", storeId: "bakery" });
    act(() => result.current.moveListToStore("list-1", null));
    expect(result.current.lists[0].storeId).toBeNull();
    expect(test.saved().lists[0].storeId).toBeNull();
  });

  it("switches the active list and resets tab and selection", () => {
    const other = makeList("Other", [makeItem({ id: "9", name: "Milk" })], { id: "other" });
    const test = makeStorage(makeState({ lists: [makeList("My list", [rice]), other], activeListId: "list-1" }));
    const { result } = renderHook(() => useGroceryList(test.storage));
    act(() => result.current.changeTab("cart"));
    act(() => result.current.toggleSelectionMode());
    act(() => result.current.selectList("other"));
    expect(result.current.activeList?.name).toBe("Other");
    expect(result.current.activeTab).toBe("needed");
    expect(result.current.selectionMode).toBe(false);
  });

  it("repeats a receipt as a new unchecked list, matching the store by name", () => {
    const store = makeStore({ id: "store-1", name: "Market" });
    const receipt = makeReceipt({ id: "r1", listName: "Weekly", storeName: "Market", lines: [{ name: "Rice", qty: 2, price: 50 }] });
    const test = makeStorage(makeState({ stores: [store], receipts: [receipt] }));
    const { result } = renderHook(() => useGroceryList(test.storage));

    let list: ReturnType<typeof result.current.repeatReceipt> = null;
    act(() => { list = result.current.repeatReceipt("r1"); });
    expect(list).toMatchObject({ name: "Repeat of Weekly", storeId: "store-1" });
    expect(list!.items).toEqual([expect.objectContaining({ name: "Rice", qty: 2, price: 50, checked: false })]);
    expect(result.current.state.activeListId).toBe(list!.id);
    expect(result.current.receipts).toEqual([receipt]); // the receipt is untouched
  });

  it("returns null when repeating a missing receipt", () => {
    const { result } = setup();
    act(() => { expect(result.current.repeatReceipt("missing")).toBeNull(); });
  });
});

describe("useGroceryList: stores", () => {
  it("creates, renames, recolors and deletes stores", () => {
    const { result } = setup();
    let store: ReturnType<typeof result.current.createStore> = null;
    act(() => { store = result.current.createStore("Market", "#4d7b66"); });
    expect(store).toMatchObject({ name: "Market", color: "#4d7b66" });

    act(() => { expect(result.current.createStore("market")).toBeNull(); });
    act(() => result.current.renameStore(store!.id, "Grocer"));
    expect(result.current.stores[0].name).toBe("Grocer");
    act(() => result.current.recolorStore(store!.id, "#c08819"));
    expect(result.current.stores[0].color).toBe("#c08819");
    act(() => result.current.deleteStore(store!.id));
    expect(result.current.stores).toEqual([]);
  });
});

describe("useGroceryList: creating a list helper", () => {
  it("uses createList with the supplied items", () => {
    const list = createList("Test", { id: "x", items: [rice] });
    expect(list.items).toEqual([rice]);
  });
});
