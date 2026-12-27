export type ItemCategory = "Produce" | "Dairy" | "Meat" | "Pantry" | "Frozen" | "Household" | "Other";

// The shape of one grocery item. TypeScript checks every use of it.
// `unit`, `note`, and `category` are optional so items saved before Phase 2 keep loading unchanged.
export interface Item {
  id: string;
  name: string;
  qty: number;
  price: number; // price per unit
  checked: boolean; // true = already in the cart
  unit?: string; // e.g. "kg", "pcs", "pack"
  note?: string; // e.g. "low sodium", "ripe"
  category?: ItemCategory; // aisle grouping; omitted means uncategorized
}

export type CurrencyCode = "PHP" | "VND" | "USD";

// One purchased line, frozen at the moment the trip was finished.
export interface ReceiptLine {
  name: string;
  qty: number;
  price: number; // price per unit
  unit?: string;
  note?: string;
  category?: ItemCategory;
}

// A saved snapshot of a finished trip. It copies the data instead of pointing at
// items, so later edits or deletes on the list never change an old receipt.
export interface Receipt {
  id: string;
  finishedAt: string; // ISO timestamp
  currency: CurrencyCode; // the currency in use then, so old receipts keep their formatting
  lines: ReceiptLine[];
  total: number;
  budget: number | null; // this trip's budget, if one was set
  /** Legacy receipts omit this and used a daily budget. */
  budgetScope?: "day" | "trip";
  // Context snapshots. Optional so receipts saved before v3 keep loading.
  listId?: string | null;
  listName?: string | null;
  storeName?: string | null;
  // What was left of this trip's budget when the receipt was saved.
  remainingBudgetAtTime?: number | null;
  /** Optional free-text note added when editing the receipt (Phase 3). */
  note?: string;
}

// A named shopping list. Items stay in the existing shape so the grocery row
// components and their tests keep working unchanged.
export interface ShoppingList {
  id: string;
  name: string;
  storeId: string | null;
  items: Item[];
  /** Limit for the current shopping trip on this list; cleared when the trip is finished. */
  tripBudget?: number | null;
  /** Pinned lists stay at the top of Home and Lists regardless of `updatedAt` (Phase 3). */
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  lastShoppedAt: string | null;
  archivedAt: string | null;
}

// A store is only a grouping label for lists. Deleting one never deletes a list
// or a receipt; it just clears the association.
export interface Store {
  id: string;
  name: string;
  color: string;
}

// The single versioned record written to local storage from v3 onward.
export interface AppStateV2 {
  schemaVersion: 2;
  lists: ShoppingList[];
  stores: Store[];
  receipts: Receipt[];
  activeListId: string | null;
  /** Optional monthly spending target in the currently selected currency (Phase 3). */
  monthlyBudgetTarget?: number | null;
}
