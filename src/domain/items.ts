import type { Item, ItemCategory } from "./types";

export const ITEM_CATEGORIES: ItemCategory[] = ["Produce", "Dairy", "Meat", "Pantry", "Frozen", "Household", "Other"];

export const isItemCategory = (value: unknown): value is ItemCategory =>
  typeof value === "string" && (ITEM_CATEGORIES as string[]).includes(value);

/** The aisle an item belongs to for grouping; uncategorized items group under "Other". */
export const itemCategoryOf = (item: Item): ItemCategory => (isItemCategory(item.category) ? item.category : "Other");

export interface CreateItemOptions {
  qty?: number;
  price?: number;
  checked?: boolean;
  unit?: string;
  note?: string;
  category?: ItemCategory;
}

const cleanOptional = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export function createItem(name: string, id: string = crypto.randomUUID(), options: CreateItemOptions = {}): Item {
  const item: Item = {
    id,
    name: name.trim(),
    qty: Number.isFinite(options.qty) && (options.qty as number) >= 0 ? (options.qty as number) : 1,
    price: Number.isFinite(options.price) && (options.price as number) >= 0 ? (options.price as number) : 0,
    checked: options.checked ?? false,
  };
  const unit = cleanOptional(options.unit);
  if (unit) item.unit = unit;
  const note = cleanOptional(options.note);
  if (note) item.note = note;
  if (isItemCategory(options.category)) item.category = options.category;
  return item;
}

export const addItem = (items: Item[], name: string, options: Omit<CreateItemOptions, "checked"> = {}): Item[] =>
  name.trim() ? [...items, createItem(name, crypto.randomUUID(), options)] : items;

export const removeItem = (items: Item[], id: string): Item[] =>
  items.filter((i) => i.id !== id);

export const removeItems = (items: Item[], ids: ReadonlySet<string>): Item[] =>
  items.filter((i) => !ids.has(i.id));

export const updateItem = (items: Item[], id: string, patch: Partial<Omit<Item, "id">>): Item[] =>
  items.map((i) => (i.id === id ? { ...i, ...patch } : i));

export const setAllChecked = (items: Item[], checked: boolean): Item[] =>
  items.map((i) => ({ ...i, checked }));

/** Moves an item one step toward the front (-1) or back (+1) in manual order. */
export function moveItem(items: Item[], id: string, delta: -1 | 1): Item[] {
  const index = items.findIndex((i) => i.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// ---- quick-add shorthand ----

export interface ParsedItemInput {
  name: string;
  qty: number;
  unit?: string;
}

const SHORTHAND_UNITS = new Map<string, string>([
  ["kg", "kg"],
  ["kilogram", "kg"],
  ["kilograms", "kg"],
  ["g", "g"],
  ["gram", "g"],
  ["grams", "g"],
  ["mg", "mg"],
  ["l", "L"],
  ["liter", "L"],
  ["liters", "L"],
  ["litre", "L"],
  ["litres", "L"],
  ["ml", "ml"],
  ["pcs", "pcs"],
  ["pc", "pcs"],
  ["pieces", "pcs"],
  ["piece", "pcs"],
  ["pack", "pack"],
  ["packs", "pack"],
  ["box", "box"],
  ["boxes", "box"],
  ["can", "can"],
  ["cans", "can"],
  ["bottle", "bottle"],
  ["bottles", "bottle"],
  ["bunch", "bunch"],
  ["bunches", "bunch"],
]);

/**
 * Parses the fast-entry shorthand `"2 kg Chicken"` into qty 2, unit "kg", name "Chicken".
 * Anything that isn't a leading positive quantity (with an optional known unit) followed
 * by a name is returned untouched, so names like `"7up Soda"` or `"2% Milk"` stay as typed.
 */
export function parseItemShorthand(raw: string): ParsedItemInput {
  const text = raw.trim().replace(/\s+/g, " ");
  const fallback: ParsedItemInput = { name: text, qty: 1 };
  const match = /^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/.exec(text);
  if (!match) return fallback;
  const qty = Number(match[1]);
  if (!Number.isFinite(qty) || qty <= 0) return fallback;
  const [, , rawUnit, rest] = match;
  const name = rest.trim();
  if (!name) return fallback;
  if (rawUnit) {
    const unit = SHORTHAND_UNITS.get(rawUnit.toLowerCase());
    if (!unit) return fallback;
    return { name, qty, unit };
  }
  return { name, qty };
}

/** Case-insensitive exact-name lookup used for duplicate prompts. Accents are ignored. */
export function findItemByName(items: Item[], name: string): Item | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  return items.find((i) => i.name.trim().toLowerCase() === needle) ?? null;
}

// ---- sorting & grouping (display order only; stored order is the manual order) ----

export type ItemSort = "manual" | "name" | "recent" | "price";

export const ITEM_SORTS: ItemSort[] = ["manual", "name", "recent", "price"];

export const isItemSort = (value: unknown): value is ItemSort =>
  typeof value === "string" && (ITEM_SORTS as string[]).includes(value);

export function sortItems(items: Item[], sort: ItemSort): Item[] {
  switch (sort) {
    case "name":
      return [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    case "recent":
      // Items have no timestamps; adds append, so reversing is newest-first.
      return [...items].reverse();
    case "price":
      return [...items].sort(
        (a, b) => b.price - a.price || b.qty * b.price - a.qty * a.price || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    case "manual":
    default:
      return [...items];
  }
}

export interface ItemCategoryGroup {
  category: ItemCategory;
  items: Item[];
}

/** Groups items by aisle in fixed category order, omitting empty aisles. Uncategorized items land in "Other". */
export function groupItemsByCategory(items: Item[]): ItemCategoryGroup[] {
  return ITEM_CATEGORIES.map((category) => ({
    category,
    items: items.filter((item) => itemCategoryOf(item) === category),
  })).filter((group) => group.items.length > 0);
}
