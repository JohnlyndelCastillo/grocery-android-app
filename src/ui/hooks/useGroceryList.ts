import { useEffect, useMemo, useRef, useState } from "react";
import { budgetStatus, parseBudget } from "../../domain/budget";
import {
  addList as addListToState,
  addStore as addStoreToState,
  archiveList as archiveListInState,
  createList,
  createStore,
  deleteList as deleteListInState,
  deleteStore as deleteStoreInState,
  duplicateList as duplicateListInState,
  activeListOf,
  findList,
  markListShopped,
  moveListToStore as moveListToStoreInState,
  recolorStore as recolorStoreInState,
  renameList as renameListInState,
  renameStore as renameStoreInState,
  restoreList as restoreListInState,
  setListPinned as setListPinnedInState,
  setListTripBudget,
  setMonthlyBudgetTarget as setMonthlyBudgetTargetInState,
  setActiveList as setActiveListInState,
  storeName,
  updateList as updateListInState,
  updateListItems,
} from "../../domain/lists";
import {
  addItem,
  findItemByName,
  isItemCategory,
  moveItem as moveItemInList,
  removeItems,
  setAllChecked,
  updateItem,
  type CreateItemOptions,
} from "../../domain/items";
import {
  addReceipt,
  addReceiptLine as addReceiptLineToReceipts,
  buildReceipt,
  itemsFromReceipt,
  itemsFromReceiptLines,
  removeReceipt,
  updateReceipt as updateReceiptInReceipts,
  type ReceiptMetadataChanges,
  type ReceiptLineInput,
} from "../../domain/receipts";
import { mergeStates } from "../../domain/backup";
import { buildItemSuggestions, type ItemSuggestion } from "../../domain/suggestions";
import { priceChanges as computePriceChanges, spendingInsights as computeSpendingInsights, spentToday } from "../../domain/selectors";
import { cartTotal, checkedCount, plannedTotal, roundForCurrency } from "../../domain/totals";
import type { AppStateV2, CurrencyCode, Item, ShoppingList, Store } from "../../domain/types";
import { isCurrency, loadCurrency, saveCurrency } from "../../storage/currency";
import type { GroceryStorage } from "../../storage/storage";
import { budgetMessage, makeMoney } from "../format";
import type { Tab, UndoAction } from "../types";

const UNDO_MS = 6000;
const NOTICE_MS = 4000;
const countLabel = (n: number): string => `${n} ${n === 1 ? "item" : "items"}`;

/** How to repeat a past trip: a subset of its lines, into a new list or merged into an existing one. */
export interface RepeatReceiptOptions {
  /** Receipt line indexes to include. Omitted means every line. */
  lineIndexes?: readonly number[];
  /** Existing list to merge into. Omitted/null creates a new "Repeat of ..." list. */
  targetListId?: string | null;
}

/** A delete the user has asked for but not yet confirmed. */
export interface PendingDelete {
  ids: Set<string>;
  /** Text shown in the confirm dialog. */
  prompt: string;
  /** Text shown in the undo banner afterwards. */
  doneMessage: string;
}

function loadInitialState(storage: GroceryStorage): AppStateV2 {
  const state = storage.loadState();
  const legacyBudget = storage.loadDailyBudget();
  const legacyTarget = activeListOf(state);
  if (legacyBudget === null || !legacyTarget || legacyTarget.tripBudget !== undefined) return state;
  const migrated = {
    ...state,
    lists: state.lists.map((list) => list.id === legacyTarget.id ? { ...list, tripBudget: legacyBudget } : list),
  };
  storage.saveState(migrated);
  storage.saveDailyBudget(null);
  return migrated;
}

/**
 * All persisted app state plus the selected list's editing state. Components only render what this returns
 * and call what it exposes; nothing in here touches the DOM, so it can be tested without rendering the app.
 */
export function useGroceryList(storage: GroceryStorage, selectedListId: string | null = null) {
  const [state, setState] = useState<AppStateV2>(() => loadInitialState(storage));
  const [currency, setCurrency] = useState<CurrencyCode>(() => loadCurrency());
  const [activeTab, setActiveTab] = useState<Tab>("needed");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [undo, setUndo] = useState<UndoAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [storageIssue, setStorageIssue] = useState<string | null>(() => storage.getLoadNotice?.() ?? null);
  // Committing several changes in one event must build on the previous change, not the last render.
  const stateRef = useRef(state);
  stateRef.current = state;

  const activeList = findList(state.lists, selectedListId) ?? activeListOf(state);
  const items = activeList?.items ?? [];
  const tripBudget = activeList?.tripBudget ?? null;
  const receipts = state.receipts;

  useEffect(() => {
    if (!undo) return;
    const timeout = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timeout);
  }, [undo]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  // A different list is a different editing session: never keep a tab, selection or dialog from the old one.
  useEffect(() => {
    setActiveTab("needed");
    setSelectionMode(false);
    setSelectedIds(new Set());
    setPendingDelete(null);
  }, [activeList?.id]);

  function commitState(update: (current: AppStateV2) => AppStateV2): AppStateV2 {
    const nextState = update(stateRef.current);
    stateRef.current = nextState;
    setState(nextState);
    storage.saveState(nextState);
    return nextState;
  }

  /** The list being edited, resolved from a given state snapshot (never a render closure). */
  function activeListIn(current: AppStateV2): ShoppingList | null {
    return findList(current.lists, selectedListId) ?? activeListOf(current);
  }

  /**
   * Applies an item transform inside `commitState`, so several actions in one event
   * (before React re-renders) build on each other's results instead of the last render's items.
   */
  function commitItems(transform: (items: Item[]) => Item[]): void {
    commitState((current) => {
      const list = activeListIn(current);
      if (!list) return current;
      return updateListItems(current, list.id, transform(list.items));
    });
  }

  // ---- derived values ----
  const money = useMemo(() => makeMoney(currency), [currency]);
  const cartAmount = cartTotal(items, currency);
  const plannedAmount = plannedTotal(items, currency);
  const spent = spentToday(state, currency);
  const status = budgetStatus(cartAmount, tripBudget, currency);
  const plannedStatus = budgetStatus(plannedAmount, tripBudget, currency);
  const itemSuggestions = useMemo<ItemSuggestion[]>(
    // A generous limit: AddItemForm does its own query filtering/ranking over the full index.
    () => buildItemSuggestions(state, { currency, limit: 1000 }),
    [state, currency],
  );
  const monthlyBudgetTarget = state.monthlyBudgetTarget ?? null;
  const insights = useMemo(() => computeSpendingInsights(state.receipts, currency), [state.receipts, currency]);
  const priceChangeList = useMemo(() => computePriceChanges(state.receipts, currency), [state.receipts, currency]);
  const visibleItems = items.filter((item) => (activeTab === "needed" ? !item.checked : item.checked));
  const activeStoreName = storeName(state.stores, activeList?.storeId ?? null);

  function changeSelection(id: string, selected: boolean): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (selected) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function deleteWithUndo(ids: Set<string>, message: string): void {
    let undoAction: UndoAction | null = null;
    commitState((current) => {
      const list = activeListIn(current);
      if (!list) return current;
      undoAction = { listId: list.id, items: list.items.filter((item) => ids.has(item.id)), message };
      return updateListItems(current, list.id, removeItems(list.items, ids));
    });
    if (undoAction) setUndo(undoAction);
  }

  function createNewList(name: string, storeId: string | null = null): ShoppingList | null {
    if (!name.trim()) return null;
    const legacyBudget = activeListOf(stateRef.current) ? null : storage.loadDailyBudget();
    const list = createList(name, { storeId, tripBudget: legacyBudget });
    commitState((current) => addListToState(current, list));
    if (legacyBudget !== null) storage.saveDailyBudget(null);
    return list;
  }

  function duplicateList(listId: string): ShoppingList | null {
    // Computed inside commitState from the latest state, so an earlier action in the
    // same event is never overwritten by a state snapshot taken at render time.
    let copy: ShoppingList | null = null;
    commitState((current) => {
      const result = duplicateListInState(current, listId);
      if (!result) return current;
      copy = result.list;
      return result.state;
    });
    return copy;
  }

  function repeatReceipt(receiptId: string, options: RepeatReceiptOptions = {}): ShoppingList | null {
    let result: ShoppingList | null = null;
    commitState((current) => {
      const receipt = current.receipts.find((entry) => entry.id === receiptId);
      if (!receipt) return current;
      const repeatedItems = options.lineIndexes
        ? itemsFromReceiptLines(receipt, options.lineIndexes)
        : itemsFromReceipt(receipt);
      if (repeatedItems.length === 0) return current;
      if (options.targetListId) {
        const target = findList(current.lists, options.targetListId);
        if (!target) return current;
        result = { ...target, items: [...target.items, ...repeatedItems] };
        return updateListItems(current, target.id, result.items);
      }
      const matchedStore = receipt.storeName
        ? current.stores.find((store) => store.name.toLocaleLowerCase() === receipt.storeName?.toLocaleLowerCase())
        : undefined;
      result = createList(`Repeat of ${receipt.listName ?? receipt.storeName ?? "trip"}`, {
        storeId: matchedStore?.id ?? null,
        items: repeatedItems,
      });
      return addListToState(current, result);
    });
    return result;
  }

  return {
    // persisted data
    state,
    lists: state.lists,
    stores: state.stores,
    receipts,
    activeList,
    activeStoreName,

    // selected list data
    items,
    visibleItems,
    activeTab,
    doneCount: checkedCount(items),
    money,
    currency,
    currencyLabel: currency, // the plain code ("PHP"), used as the price placeholder and the budget field prefix
    tripBudget,
    budgetText: budgetMessage(status, money),
    budgetStatus: status,
    spentToday: spent,
    cartAmount,
    plannedAmount,
    plannedBudgetStatus: plannedStatus,
    itemSuggestions,
    monthlyBudgetTarget,
    spendingInsights: insights,
    priceChanges: priceChangeList,
    overBudget: status.state === "over",
    cartText: money.format(cartAmount),
    plannedText: money.format(plannedAmount),
    selectionMode,
    selectedIds,
    pendingDelete,
    undo,
    notice,
    storageIssue,

    // items — every transform runs inside commitState against the latest items,
    // so batched actions in one event cannot resurrect a stale snapshot.
    addItem: (name: string, options: Omit<CreateItemOptions, "checked"> = {}) =>
      commitItems((currentItems) => addItem(currentItems, name, options)),
    findItemByName: (name: string): Item | null => {
      const list = activeListIn(stateRef.current);
      return list ? findItemByName(list.items, name) : null;
    },
    moveItem: (id: string, delta: -1 | 1) => commitItems((currentItems) => moveItemInList(currentItems, id, delta)),
    setChecked(id: string, checked: boolean): void {
      commitItems((currentItems) => updateItem(currentItems, id, { checked }));
      changeSelection(id, false); // a checked item leaves this tab, so it must not stay selected
    },
    setQty: (id: string, qty: number) => commitItems((currentItems) => updateItem(currentItems, id, { qty })),
    setPrice: (id: string, price: number) => commitItems((currentItems) => updateItem(currentItems, id, { price })),
    editItem(id: string, changes: Pick<Item, "name" | "qty" | "price" | "unit" | "note" | "category">): void {
      const name = changes.name.trim();
      if (!name || !Number.isFinite(changes.qty) || changes.qty < 0 || !Number.isFinite(changes.price) || changes.price < 0) return;
      const unit = changes.unit?.trim() ? changes.unit.trim() : undefined;
      const note = changes.note?.trim() ? changes.note.trim() : undefined;
      const category = isItemCategory(changes.category) ? changes.category : undefined;
      commitItems((currentItems) => updateItem(currentItems, id, { name, qty: changes.qty, price: changes.price, unit, note, category }));
    },
    checkAll(checked: boolean, onlyIds?: string[]): void {
      if (!onlyIds) {
        commitItems((currentItems) => setAllChecked(currentItems, checked));
        return;
      }
      const ids = new Set(onlyIds);
      commitItems((currentItems) => currentItems.map((item) => (ids.has(item.id) ? { ...item, checked } : item)));
    },
    // Saves a receipt for everything in the cart, then resets the list for the next trip.
    // Does nothing when the cart is empty. The receipt is built inside commitState
    // from the latest list, so checking an item and finishing in the same event works.
    finishTrip(): void {
      let finished = false;
      const now = new Date();
      commitState((current) => {
        const list = activeListIn(current);
        if (!list) return current;
        const budget = list.tripBudget ?? null;
        const remainingBudgetAtTime = budget === null ? null : roundForCurrency(budget - cartTotal(list.items, currency), currency);
        const receipt = buildReceipt(list.items, {
          currency,
          budget,
          listId: list.id,
          listName: list.name,
          storeName: storeName(current.stores, list.storeId),
          remainingBudgetAtTime,
          now,
        });
        if (!receipt) return current;
        finished = true;
        const withReceipt = { ...current, receipts: addReceipt(current.receipts, receipt) };
        const reset = updateListItems(withReceipt, list.id, setAllChecked(list.items, false), now);
        return markListShopped(reset, list.id, now);
      });
      if (!finished) return;
      setActiveTab("needed");
      setSelectedIds(new Set());
      setSelectionMode(false);
      setNotice("Trip finished. Receipt saved in History.");
    },
    deleteReceipt(id: string): void {
      commitState((current) => ({ ...current, receipts: removeReceipt(current.receipts, id) }));
    },
    updateReceipt(id: string, changes: ReceiptMetadataChanges): void {
      commitState((current) => ({ ...current, receipts: updateReceiptInReceipts(current.receipts, id, changes) }));
    },
    addReceiptLine(id: string, line: ReceiptLineInput): void {
      commitState((current) => ({ ...current, receipts: addReceiptLineToReceipts(current.receipts, id, line) }));
    },
    dismissNotice: () => setNotice(null),
    dismissStorageIssue: () => setStorageIssue(null),
    showNotice: (message: string) => setNotice(message),

    // tabs + selection
    changeTab(tab: Tab): void {
      setActiveTab(tab);
      setSelectedIds(new Set());
    },
    toggleSelectionMode(): void {
      setSelectionMode((current) => !current);
      setSelectedIds(new Set());
    },
    changeSelection,
    selectAllVisible(selected: boolean, onlyIds?: string[]): void {
      const ids = onlyIds ?? visibleItems.map((item) => item.id);
      setSelectedIds((current) => {
        const next = new Set(current);
        for (const id of ids) {
          if (selected) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
    clearSelection: () => setSelectedIds(new Set()),

    // deleting items
    quickDelete: (id: string, name: string) => deleteWithUndo(new Set([id]), `${name} deleted.`),
    requestDeleteOne(id: string, name: string): void {
      setPendingDelete({ ids: new Set([id]), prompt: `This will permanently remove ${name} from your list.`, doneMessage: "Item deleted." });
    },
    requestDeleteSelected(): void {
      if (!selectedIds.size) return;
      const label = countLabel(selectedIds.size);
      setPendingDelete({ ids: new Set(selectedIds), prompt: `This will permanently remove ${label} from your list.`, doneMessage: `${label} deleted.` });
    },
    cancelDelete: () => setPendingDelete(null),
    confirmDelete(): void {
      if (!pendingDelete) return;
      setPendingDelete(null);
      setSelectedIds(new Set());
      setSelectionMode(false);
      deleteWithUndo(pendingDelete.ids, pendingDelete.doneMessage);
    },
    undoDelete(): void {
      if (!undo) return;
      const action = undo;
      let restored = false;
      commitState((current) => {
        const sourceList = findList(current.lists, action.listId);
        if (!sourceList) return current;
        restored = true;
        const existingIds = new Set(sourceList.items.map((item) => item.id));
        const restoredItems = [...sourceList.items, ...action.items.filter((item) => !existingIds.has(item.id))];
        return updateListItems(current, action.listId, restoredItems);
      });
      if (!restored) setNotice("The original list is no longer available.");
      setUndo(null);
    },

    // lists
    createList: createNewList,
    selectList: (listId: string | null) => commitState((current) => setActiveListInState(current, listId)),
    renameList: (listId: string, name: string) => commitState((current) => renameListInState(current, listId, name)),
    updateList: (listId: string, name: string, storeId: string | null) =>
      commitState((current) => updateListInState(current, listId, { name, storeId })),
    moveListToStore: (listId: string, storeId: string | null) =>
      commitState((current) => moveListToStoreInState(current, listId, storeId)),
    setListPinned: (listId: string, pinned: boolean) =>
      commitState((current) => setListPinnedInState(current, listId, pinned)),
    duplicateList,
    archiveList: (listId: string) => commitState((current) => archiveListInState(current, listId)),
    restoreList: (listId: string) => commitState((current) => restoreListInState(current, listId)),
    deleteList: (listId: string) => commitState((current) => deleteListInState(current, listId)),
    repeatReceipt,
    findList: (listId: string) => findList(stateRef.current.lists, listId),

    // stores
    createStore: (name: string, color?: string): Store | null => {
      if (!name.trim()) return null;
      let created: Store | null = null;
      commitState((current) => {
        if (current.stores.some((store) => store.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())) return current;
        created = createStore(name, { color });
        return addStoreToState(current, created);
      });
      return created;
    },
    renameStore: (storeId: string, name: string) => commitState((current) => renameStoreInState(current, storeId, name)),
    recolorStore: (storeId: string, color: string) => commitState((current) => recolorStoreInState(current, storeId, color)),
    deleteStore: (storeId: string) => commitState((current) => deleteStoreInState(current, storeId)),

    // budget + currency
    saveTripBudget(raw: string): void {
      const parsed = parseBudget(raw);
      if (!parsed.ok) return;
      const value = parsed.value === null ? null : roundForCurrency(parsed.value, currency);
      commitState((current) => {
        const list = activeListIn(current);
        if (!list) return current;
        return setListTripBudget(current, list.id, value);
      });
    },
    saveMonthlyBudgetTarget(raw: string): void {
      const parsed = parseBudget(raw);
      if (!parsed.ok) return;
      const value = parsed.value === null ? null : roundForCurrency(parsed.value, currency);
      commitState((current) => setMonthlyBudgetTargetInState(current, value));
    },
    replaceState(nextState: AppStateV2): void {
      commitState(() => nextState);
    },
    mergeImportedState(incoming: AppStateV2): void {
      commitState((current) => mergeStates(current, incoming));
    },
    changeCurrency(next: CurrencyCode): void {
      if (!isCurrency(next)) return;
      setCurrency(next);
      saveCurrency(next);
    },
  };
}

export type GroceryList = ReturnType<typeof useGroceryList>;
