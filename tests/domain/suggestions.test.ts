import { describe, expect, it } from "vitest";
import { buildItemSuggestions } from "../../src/domain/suggestions";
import { makeItem, makeList, makeReceipt, makeState, makeStore } from "../helpers/appState";

describe("buildItemSuggestions", () => {
  it("prefers the newest receipt price memory over list items", () => {
    const state = makeState({
      lists: [makeList("Weekly", [makeItem({ id: "1", name: "Rice", qty: 1, price: 40, unit: "g" })])],
      receipts: [
        makeReceipt({
          id: "new",
          finishedAt: "2026-11-20T10:00:00.000Z",
          storeName: "Market",
          lines: [{ name: "Rice", qty: 2, price: 55, unit: "kg", category: "Pantry" }],
        }),
        makeReceipt({
          id: "old",
          finishedAt: "2026-11-01T10:00:00.000Z",
          storeName: "Bakery",
          lines: [{ name: "Rice", qty: 1, price: 50 }],
        }),
      ],
    });
    const [suggestion] = buildItemSuggestions(state, { currency: "PHP" });
    expect(suggestion).toMatchObject({ name: "Rice", price: 55, unit: "kg", category: "Pantry", storeName: "Market" });
  });

  it("ignores receipts from other currencies when a currency is requested", () => {
    const state = makeState({
      receipts: [makeReceipt({ id: "usd", currency: "USD", lines: [{ name: "Rice", qty: 1, price: 9 }] })],
      lists: [makeList("Weekly", [makeItem({ id: "1", name: "Rice", price: 40 })])],
    });
    const [suggestion] = buildItemSuggestions(state, { currency: "PHP" });
    expect(suggestion).toMatchObject({ name: "Rice", price: 40 });
    const [anyCurrency] = buildItemSuggestions(state);
    expect(anyCurrency.price).toBe(9);
  });

  it("falls back to list items, resolving the store name", () => {
    const store = makeStore({ id: "s1", name: "Market" });
    const state = makeState({
      stores: [store],
      lists: [makeList("Weekly", [makeItem({ id: "1", name: "Milk", price: 120, unit: "L", category: "Dairy" })], { storeId: "s1" })],
    });
    expect(buildItemSuggestions(state)[0]).toMatchObject({ name: "Milk", price: 120, unit: "L", category: "Dairy", storeName: "Market" });
  });

  it("omits zero prices and dedupes names case-insensitively", () => {
    const state = makeState({
      lists: [
        makeList("A", [makeItem({ id: "1", name: "Soap", price: 0 })], { id: "a", updatedAt: "2026-11-02T00:00:00.000Z" }),
        makeList("B", [makeItem({ id: "2", name: "soap", price: 35 })], { id: "b", updatedAt: "2026-11-01T00:00:00.000Z" }),
      ],
    });
    const suggestions = buildItemSuggestions(state);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].price).toBeUndefined();
  });

  it("ranks prefix matches before substring matches for a query", () => {
    const state = makeState({
      lists: [
        makeList("Weekly", [
          makeItem({ id: "1", name: "Brown rice" }),
          makeItem({ id: "2", name: "Rice cakes" }),
          makeItem({ id: "3", name: "Rice" }),
        ]),
      ],
    });
    expect(buildItemSuggestions(state, { query: "rice" }).map((s) => s.name)).toEqual(["Rice cakes", "Rice", "Brown rice"]);
    expect(buildItemSuggestions(state, { query: "ric", limit: 1 }).map((s) => s.name)).toEqual(["Rice cakes"]);
  });
});
