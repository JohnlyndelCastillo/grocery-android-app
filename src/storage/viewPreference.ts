import { isItemSort, type ItemSort } from "../domain/items";

const COMPACT_VIEW_KEY = "grocery-compact-view-v1";
const ITEM_SORT_KEY = "grocery-item-sort-v1";
const GROUP_BY_AISLE_KEY = "grocery-group-by-aisle-v1";

export function loadCompactView(): boolean {
  try {
    return localStorage.getItem(COMPACT_VIEW_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveCompactView(compact: boolean): void {
  try {
    localStorage.setItem(COMPACT_VIEW_KEY, String(compact));
  } catch {
    // The current view still works when storage is unavailable.
  }
}

export function loadItemSort(): ItemSort {
  try {
    const raw = localStorage.getItem(ITEM_SORT_KEY);
    return isItemSort(raw) ? raw : "manual";
  } catch {
    return "manual";
  }
}

export function saveItemSort(sort: ItemSort): void {
  try {
    localStorage.setItem(ITEM_SORT_KEY, sort);
  } catch {
    // The current view still works when storage is unavailable.
  }
}

export function loadGroupByAisle(): boolean {
  try {
    return localStorage.getItem(GROUP_BY_AISLE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveGroupByAisle(grouped: boolean): void {
  try {
    localStorage.setItem(GROUP_BY_AISLE_KEY, String(grouped));
  } catch {
    // The current view still works when storage is unavailable.
  }
}
