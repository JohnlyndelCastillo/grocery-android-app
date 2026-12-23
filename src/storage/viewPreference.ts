const COMPACT_VIEW_KEY = "grocery-compact-view-v1";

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
