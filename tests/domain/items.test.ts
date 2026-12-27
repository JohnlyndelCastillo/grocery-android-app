import { describe, expect, it } from "vitest";
import { addItem, createItem, findItemByName, groupItemsByCategory, isItemCategory, moveItem, parseItemShorthand, removeItem, removeItems, setAllChecked, sortItems, updateItem } from "../../src/domain/items";

const base = [createItem("Rice", "1"), createItem("Eggs", "2")];

describe("items", () => {
  it("creates a trimmed item with defaults", () => {
    expect(createItem("  Milk ", "m")).toEqual({ id: "m", name: "Milk", qty: 1, price: 0, checked: false });
  });

  it("ignores blank names", () => {
    expect(addItem(base, "   ")).toBe(base);
  });

  it("adds without mutating the original", () => {
    const next = addItem(base, "Soap");
    expect(next).toHaveLength(3);
    expect(base).toHaveLength(2);
  });

  it("removes one or many by id", () => {
    expect(removeItem(base, "1").map((i) => i.id)).toEqual(["2"]);
    expect(removeItems(base, new Set(["1", "2"]))).toEqual([]);
  });

  it("updates only the matching item", () => {
    const next = updateItem(base, "2", { price: 9, checked: true });
    expect(next[1]).toMatchObject({ price: 9, checked: true });
    expect(next[0]).toBe(base[0]);
    expect(base[1].price).toBe(0);
  });

  it("creates items with unit, note and category, trimming text and dropping blanks", () => {
    expect(createItem("Chicken", "c", { unit: " kg ", note: " ripe ", category: "Meat" })).toEqual({
      id: "c", name: "Chicken", qty: 1, price: 0, checked: false, unit: "kg", note: "ripe", category: "Meat",
    });
    expect(createItem("Milk", "m", { unit: "  ", note: "" })).toEqual({ id: "m", name: "Milk", qty: 1, price: 0, checked: false });
  });

  it("adds items with quick-add options", () => {
    const next = addItem(base, "Bread", { qty: 2, price: 45, unit: "pack", category: "Pantry" });
    expect(next[2]).toMatchObject({ name: "Bread", qty: 2, price: 45, unit: "pack", category: "Pantry", checked: false });
  });

  it("moves items one step without mutating the original order", () => {
    expect(moveItem(base, "2", -1).map((i) => i.id)).toEqual(["2", "1"]);
    expect(moveItem(base, "1", 1).map((i) => i.id)).toEqual(["2", "1"]);
    expect(moveItem(base, "1", -1)).toBe(base);
    expect(moveItem(base, "missing", 1)).toBe(base);
    expect(base.map((i) => i.id)).toEqual(["1", "2"]);
  });

  it("finds a duplicate item by case-insensitive name", () => {
    expect(findItemByName(base, "  rice ")?.id).toBe("1");
    expect(findItemByName(base, "RICE")?.id).toBe("1");
    expect(findItemByName(base, "Milk")).toBeNull();
    expect(findItemByName(base, "   ")).toBeNull();
  });

  it("checks and unchecks everything", () => {
    expect(setAllChecked(base, true).every((i) => i.checked)).toBe(true);
    expect(setAllChecked(setAllChecked(base, true), false).some((i) => i.checked)).toBe(false);
  });
});

describe("parseItemShorthand", () => {
  it("parses quantity and unit from the front of the name", () => {
    expect(parseItemShorthand("2 kg Chicken")).toEqual({ name: "Chicken", qty: 2, unit: "kg" });
    expect(parseItemShorthand("500g Rice")).toEqual({ name: "Rice", qty: 500, unit: "g" });
    expect(parseItemShorthand("1.5 L Milk")).toEqual({ name: "Milk", qty: 1.5, unit: "L" });
    expect(parseItemShorthand("3 pcs Eggs")).toEqual({ name: "Eggs", qty: 3, unit: "pcs" });
  });

  it("parses a bare leading quantity without a unit", () => {
    expect(parseItemShorthand("2 Chicken")).toEqual({ name: "Chicken", qty: 2 });
  });

  it("leaves ordinary names and number-like names untouched", () => {
    expect(parseItemShorthand("Chicken")).toEqual({ name: "Chicken", qty: 1 });
    expect(parseItemShorthand("7up Soda")).toEqual({ name: "7up Soda", qty: 1 });
    expect(parseItemShorthand("2% Milk")).toEqual({ name: "2% Milk", qty: 1 });
    expect(parseItemShorthand("2")).toEqual({ name: "2", qty: 1 });
    expect(parseItemShorthand("0 kg Chicken")).toEqual({ name: "0 kg Chicken", qty: 1 });
  });
});

describe("sortItems", () => {
  const items = [
    createItem("banana", "1", { qty: 1, price: 10 }),
    createItem("Apple", "2", { qty: 5, price: 30 }),
    createItem("cherry", "3", { qty: 1, price: 20 }),
  ];

  it("keeps manual order, sorts A-Z, newest-first, and priciest first", () => {
    expect(sortItems(items, "manual").map((i) => i.id)).toEqual(["1", "2", "3"]);
    expect(sortItems(items, "name").map((i) => i.id)).toEqual(["2", "1", "3"]);
    expect(sortItems(items, "recent").map((i) => i.id)).toEqual(["3", "2", "1"]);
    expect(sortItems(items, "price").map((i) => i.id)).toEqual(["2", "3", "1"]);
    expect(items.map((i) => i.id)).toEqual(["1", "2", "3"]); // original untouched
  });
});

describe("groupItemsByCategory", () => {
  it("groups in fixed aisle order and puts uncategorized items in Other", () => {
    const items = [
      createItem("Milk", "1", { category: "Dairy" }),
      createItem("Rice", "2"),
      createItem("Apple", "3", { category: "Produce" }),
      createItem("Bread", "4", { category: "Other" }),
      createItem("Eggs", "5", { category: "Dairy" }),
    ];
    const groups = groupItemsByCategory(items);
    expect(groups.map((g) => g.category)).toEqual(["Produce", "Dairy", "Other"]);
    expect(groups[1].items.map((i) => i.id)).toEqual(["1", "5"]);
    expect(groups[2].items.map((i) => i.id)).toEqual(["2", "4"]);
    expect(isItemCategory("Dairy")).toBe(true);
    expect(isItemCategory("dairy")).toBe(false);
    expect(isItemCategory(undefined)).toBe(false);
  });
});
