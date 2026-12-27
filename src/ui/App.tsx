import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { GroceryStorage } from "../storage/storage";
import { applyTheme, loadTheme, saveTheme, type ThemeId } from "../storage/theme";
import { buildBackupJson, parseBackupJson, receiptsToCsv, summarizeBackup, type BackupPreferences } from "../domain/backup";
import type { AppStateV2, ShoppingList, Store } from "../domain/types";
import { downloadTextFile } from "./download";
import { BudgetSheet } from "./components/BudgetSheet";
import { BottomNav } from "./components/BottomNav";
import { DeleteDialog } from "./components/DeleteDialog";
import { FinishTripDialog } from "./components/FinishTripDialog";
import { HistoryPage } from "./components/HistoryPage";
import { HomePage } from "./components/HomePage";
import { ImportBackupDialog } from "./components/ImportBackupDialog";
import { ItemEditDialog } from "./components/ItemEditDialog";
import { ListActionsDialog } from "./components/ListActionsDialog";
import { ListDetailPage } from "./components/ListDetailPage";
import { ListDialog } from "./components/ListDialog";
import { ListsPage } from "./components/ListsPage";
import { NoticeBanner } from "./components/NoticeBanner";
import { ReceiptDetailPage } from "./components/ReceiptDetailPage";
import { ReceiptEditDialog } from "./components/ReceiptEditDialog";
import { RepeatTripDialog, type RepeatTripSelection } from "./components/RepeatTripDialog";
import { SettingsPage, type SettingsPageView } from "./components/SettingsPage";
import { StoreManagerDialog } from "./components/StoreManagerDialog";
import { UndoBanner } from "./components/UndoBanner";
import { successTap } from "./haptics";
import { useBackButton } from "./hooks/useBackButton";
import { useGroceryList } from "./hooks/useGroceryList";
import { formatReceiptAsText, shareOrCopyText } from "./share";
import { useHashRoute } from "./hooks/useHashRoute";
import { parentRoute, routeHref, tabForRoute, type AppTab, type Route } from "./routes";

interface AppProps {
  storage: GroceryStorage;
}

type ListDialogState = { mode: "create" } | { mode: "edit"; list: ShoppingList } | null;

export function App({ storage }: AppProps) {
  const { route, navigate } = useHashRoute();
  const routeListId = route.name === "list" ? route.listId : null;
  const app = useGroceryList(storage, routeListId);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [listDialog, setListDialog] = useState<ListDialogState>(null);
  const [actionsList, setActionsList] = useState<ShoppingList | null>(null);
  const [storesOpen, setStoresOpen] = useState(false);
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [repeatPreselectId, setRepeatPreselectId] = useState<string | null>(null);
  const [deleteList, setDeleteList] = useState<ShoppingList | null>(null);
  const [deleteReceiptId, setDeleteReceiptId] = useState<string | null>(null);
  const [finishTripOpen, setFinishTripOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<SettingsPageView>("settings");
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme());
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingReceiptId, setEditingReceiptId] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<{ state: AppStateV2; preferences: BackupPreferences; exportedAt: string | null } | null>(null);

  function changeTheme(next: ThemeId) {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  }

  const selectedList = routeListId ? app.findList(routeListId) : null;
  const editingItem = selectedList?.items.find((item) => item.id === editingItemId);
  const editingItemIndex = editingItem && selectedList ? selectedList.items.findIndex((item) => item.id === editingItem.id) : -1;
  const selectedReceipt = route.name === "receipt" ? app.receipts.find((receipt) => receipt.id === route.receiptId) ?? null : null;
  const routeKey = routeHref(route);
  const scrollPositions = useRef(new Map<string, number>());

  // Invalid deep links return to their parent tab with a short notice.
  useEffect(() => {
    if (route.name === "list" && !app.findList(route.listId)) {
      app.showNotice("That list couldn’t be found.");
      navigate({ name: "lists" }, { replace: true });
    } else if (route.name === "receipt" && !app.receipts.some((receipt) => receipt.id === route.receiptId)) {
      app.showNotice("That receipt couldn’t be found.");
      navigate({ name: "history" }, { replace: true });
    }
  }, [route, app.lists, app.receipts]);

  // Opening a list makes it the most recently used one.
  useEffect(() => {
    if (routeListId && app.findList(routeListId) && app.state.activeListId !== routeListId) app.selectList(routeListId);
  }, [routeListId, app.state.activeListId]);

  useEffect(() => {
    setEditingItemId(null);
  }, [routeListId]);

  useEffect(() => {
    if (route.name !== "receipt") setEditingReceiptId(null);
  }, [route.name]);

  // Handle Android static app shortcuts dispatched by MainActivity.
  useEffect(() => {
    function handleShortcut(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === "new-list") {
        navigate({ name: "lists" });
        setListDialog({ mode: "create" });
      } else if (detail === "resume-shopping") {
        const active = app.activeList;
        if (active) navigate({ name: "list", listId: active.id });
        else navigate({ name: "lists" });
      }
    }
    window.addEventListener("app-shortcut", handleShortcut);
    return () => window.removeEventListener("app-shortcut", handleShortcut);
  }, [app.activeList, navigate]);

  // Remember where each tab or detail was scrolled.
  useLayoutEffect(() => {
    const scroller = document.getElementById("screen-scroll");
    if (scroller) scroller.scrollTop = scrollPositions.current.get(routeKey) ?? 0;
    return () => {
      if (scroller) scrollPositions.current.set(routeKey, scroller.scrollTop);
    };
  }, [routeKey]);

  // Android Back: sheets and dialogs first, then selection, then a detail's parent, then Home.
  useBackButton(() => {
    if (editingItemId) { setEditingItemId(null); return true; }
    if (editingReceiptId) { setEditingReceiptId(null); return true; }
    if (importPreview) { setImportPreview(null); return true; }
    if (finishTripOpen) { setFinishTripOpen(false); return true; }
    if (budgetOpen) { setBudgetOpen(false); return true; }
    if (listDialog) { setListDialog(null); return true; }
    if (actionsList) { setActionsList(null); return true; }
    if (storeToDelete) { setStoreToDelete(null); setStoresOpen(true); return true; }
    if (storesOpen) { setStoresOpen(false); return true; }
    if (repeatOpen) { setRepeatOpen(false); return true; }
    if (deleteList) { setDeleteList(null); return true; }
    if (deleteReceiptId) { setDeleteReceiptId(null); return true; }
    if (app.pendingDelete) { app.cancelDelete(); return true; }
    if (app.selectionMode && route.name === "list") { app.toggleSelectionMode(); return true; }
    if (route.name === "settings" && settingsView !== "settings") { setSettingsView("settings"); return true; }
    const parent = parentRoute(route);
    if (parent) { navigate(parent); return true; }
    if (route.name !== "home") { navigate({ name: "home" }); return true; }
    return false;
  });

  function openList(listId: string) {
    navigate({ name: "list", listId });
  }

  function openTab(tab: AppTab) {
    if (tab === "settings") setSettingsView("settings");
    const target: Route =
      tab === "home" ? { name: "home" } :
      tab === "lists" ? { name: "lists" } :
      tab === "history" ? { name: "history" } :
      { name: "settings" };
    navigate(target);
  }

  function requestStoreDelete(storeId: string) {
    const store = app.stores.find((entry) => entry.id === storeId);
    if (!store) return;
    setStoresOpen(false);
    setStoreToDelete(store);
  }

  function cancelStoreDelete() {
    setStoreToDelete(null);
    setStoresOpen(true);
  }

  function confirmStoreDelete() {
    if (!storeToDelete) return;
    app.deleteStore(storeToDelete.id);
    setStoreToDelete(null);
    setStoresOpen(true);
    app.showNotice("Store removed. Its lists and receipts are kept.");
  }

  function submitListDialog(name: string, storeId: string | null) {
    if (!listDialog) return;
    if (listDialog.mode === "create") {
      const created = app.createList(name, storeId);
      if (created) {
        setListDialog(null);
        navigate({ name: "list", listId: created.id });
      }
      return;
    }
    app.updateList(listDialog.list.id, name, storeId);
    setListDialog(null);
  }

  function togglePin(list: ShoppingList) {
    const pinned = !list.pinned;
    app.setListPinned(list.id, pinned);
    setActionsList(null);
    app.showNotice(pinned ? "List pinned." : "List unpinned.");
  }

  async function shareReceipt() {
    if (!selectedReceipt) return;
    const outcome = await shareOrCopyText(formatReceiptAsText(selectedReceipt), "Receipt");
    if (outcome === "copied") app.showNotice("Receipt copied to clipboard.");
    else if (outcome === "failed") app.showNotice("Could not share or copy this receipt.");
  }

  function exportBackup() {
    const json = buildBackupJson(app.state, { currency: app.currency, theme });
    const stamp = new Date().toISOString().slice(0, 10);
    const ok = downloadTextFile(`grocery-backup-${stamp}.json`, json, "application/json");
    app.showNotice(ok ? "Backup exported." : "Could not export backup on this device.");
  }

  function importBackupFile(rawJson: string) {
    const parsed = parseBackupJson(rawJson);
    if (!parsed.ok) {
      app.showNotice(parsed.error);
      return;
    }
    setImportPreview({ state: parsed.state, preferences: parsed.preferences, exportedAt: parsed.exportedAt });
  }

  function confirmImport(mode: "merge" | "replace") {
    if (!importPreview) return;
    if (mode === "merge") app.mergeImportedState(importPreview.state);
    else app.replaceState(importPreview.state);
    if (importPreview.preferences.currency && mode === "replace") app.changeCurrency(importPreview.preferences.currency);
    if (importPreview.preferences.theme && mode === "replace") changeTheme(importPreview.preferences.theme);
    setImportPreview(null);
    app.showNotice(mode === "merge" ? "Backup merged." : "Backup restored.");
  }

  function exportReceiptsCsv() {
    if (app.receipts.length === 0) {
      app.showNotice("No receipts to export yet.");
      return;
    }
    const csv = receiptsToCsv(app.receipts);
    const stamp = new Date().toISOString().slice(0, 10);
    const ok = downloadTextFile(`grocery-receipts-${stamp}.csv`, csv, "text/csv;charset=utf-8");
    app.showNotice(ok ? "Receipts exported as CSV." : "Could not export receipts on this device.");
  }

  function duplicate(list: ShoppingList) {
    const copy = app.duplicateList(list.id);
    setActionsList(null);
    if (copy) {
      app.showNotice("List duplicated.");
      navigate({ name: "list", listId: copy.id });
    }
  }

  function archive(list: ShoppingList) {
    app.archiveList(list.id);
    setActionsList(null);
    if (route.name === "list" && route.listId === list.id) navigate({ name: "lists" });
    app.showNotice("List archived.");
  }

  function restore(list: ShoppingList) {
    app.restoreList(list.id);
    setActionsList(null);
    app.showNotice("List restored.");
  }

  function confirmDeleteList() {
    if (!deleteList) return;
    const wasOpen = route.name === "list" && route.listId === deleteList.id;
    app.deleteList(deleteList.id);
    setDeleteList(null);
    if (wasOpen) navigate({ name: "lists" });
    app.showNotice("List deleted. Its receipts are unchanged.");
  }

  function pickRepeatReceipt(receiptId: string, selection: RepeatTripSelection) {
    const list = app.repeatReceipt(receiptId, selection);
    setRepeatOpen(false);
    setRepeatPreselectId(null);
    if (list) {
      app.showNotice(selection.targetListId ? `Items merged into “${list.name}”.` : "Trip repeated as a new list.");
      navigate({ name: "list", listId: list.id });
    }
  }

  function openRepeatDialog(preselectReceiptId: string | null = null) {
    setRepeatPreselectId(preselectReceiptId);
    setRepeatOpen(true);
  }

  const screen =
    route.name === "home" ? (
      <HomePage
        app={app}
        onOpenList={openList}
        onOpenHistory={() => navigate({ name: "history" })}
        onOpenReceipt={(receiptId) => navigate({ name: "receipt", receiptId })}
        onNewList={() => setListDialog({ mode: "create" })}
        onRepeatTrip={() => openRepeatDialog()}
      />
    ) : route.name === "lists" ? (
      <ListsPage
        app={app}
        onOpenList={openList}
        onNewList={() => setListDialog({ mode: "create" })}
        onManageStores={() => setStoresOpen(true)}
        onOpenListActions={setActionsList}
      />
    ) : route.name === "list" ? (
      selectedList ? (
        <ListDetailPage
          app={app}
          list={selectedList}
          storeName={app.stores.find((store) => store.id === selectedList.storeId)?.name ?? null}
          onBack={() => navigate({ name: "lists" })}
          onOpenBudget={() => setBudgetOpen(true)}
          onOpenListActions={() => setActionsList(selectedList)}
          onEditItem={setEditingItemId}
          onRequestFinishTrip={() => setFinishTripOpen(true)}
        />
      ) : null
    ) : route.name === "history" ? (
      <HistoryPage app={app} onOpenReceipt={(receiptId) => navigate({ name: "receipt", receiptId })} onStartList={() => navigate({ name: "lists" })} />
    ) : route.name === "receipt" ? (
      selectedReceipt ? (
        <ReceiptDetailPage
          receipt={selectedReceipt}
          receipts={app.receipts}
          onBack={() => navigate({ name: "history" })}
          onDelete={() => setDeleteReceiptId(selectedReceipt.id)}
          onRepeatTrip={() => openRepeatDialog(selectedReceipt.id)}
          onEdit={() => setEditingReceiptId(selectedReceipt.id)}
          onShare={() => void shareReceipt()}
        />
      ) : null
    ) : (
      <SettingsPage
        currency={app.currency}
        theme={theme}
        view={settingsView}
        monthlyBudgetTarget={app.monthlyBudgetTarget}
        receiptCount={app.receipts.length}
        onCurrencyChange={app.changeCurrency}
        onThemeChange={changeTheme}
        onMonthlyTargetChange={app.saveMonthlyBudgetTarget}
        onExportBackup={exportBackup}
        onImportBackupFile={importBackupFile}
        onExportReceiptsCsv={exportReceiptsCsv}
        onViewChange={setSettingsView}
      />
    );

  return (
    <>
      <div className="app-shell">
        <div key={routeKey} className="screen-transition min-h-0 flex-1">{screen}</div>
        <BottomNav active={tabForRoute(route)} onNavigate={openTab} />
      </div>

      {editingItem && (
        <ItemEditDialog
          key={editingItem.id}
          item={editingItem}
          currency={app.currencyLabel}
          canMoveUp={editingItemIndex > 0}
          canMoveDown={selectedList !== null && editingItemIndex >= 0 && editingItemIndex < selectedList.items.length - 1}
          onMove={(delta) => app.moveItem(editingItem.id, delta)}
          onClose={() => setEditingItemId(null)}
          onSave={(changes) => {
            app.editItem(editingItem.id, changes);
            setEditingItemId(null);
          }}
          onDelete={() => {
            app.quickDelete(editingItem.id, editingItem.name);
            setEditingItemId(null);
          }}
        />
      )}

      <BudgetSheet
        open={budgetOpen}
        budget={app.tripBudget}
        symbol={app.currencyLabel}
        money={app.money}
        cartAmount={app.cartAmount}
        onSave={app.saveTripBudget}
        onClose={() => setBudgetOpen(false)}
      />

      <ListDialog
        open={listDialog !== null}
        title={listDialog?.mode === "edit" ? "Edit list" : "New list"}
        initialName={listDialog?.mode === "edit" ? listDialog.list.name : ""}
        stores={app.stores}
        initialStoreId={listDialog?.mode === "edit" ? listDialog.list.storeId : null}
        submitLabel={listDialog?.mode === "edit" ? "Save" : "Create list"}
        onCancel={() => setListDialog(null)}
        onSubmit={submitListDialog}
      />

      <FinishTripDialog
        open={finishTripOpen}
        message={(() => {
          const done = selectedList?.items.filter((item) => item.checked).length ?? 0;
          const total = selectedList?.items.length ?? 0;
          const noun = total === 1 ? "item" : "items";
          const remaining = total - done;
          return `Finish trip with ${done} of ${total} ${noun} in cart? A receipt for ${app.cartText} will be saved in History.${
            remaining > 0 ? " Items not in your cart stay on the list." : " Your cart will be reset for the next trip."
          }`;
        })()}
        onCancel={() => setFinishTripOpen(false)}
        onConfirm={() => {
          setFinishTripOpen(false);
          app.finishTrip();
          void successTap();
        }}
      />

      {selectedReceipt && editingReceiptId === selectedReceipt.id && (
        <ReceiptEditDialog
          key={selectedReceipt.id}
          receipt={selectedReceipt}
          onClose={() => setEditingReceiptId(null)}
          onSaveMetadata={(changes) => {
            app.updateReceipt(selectedReceipt.id, changes);
            setEditingReceiptId(null);
            app.showNotice("Receipt updated.");
          }}
          onAddLine={(line) => {
            app.addReceiptLine(selectedReceipt.id, line);
            app.showNotice("Line added to receipt.");
          }}
        />
      )}

      <ListActionsDialog
        open={actionsList !== null}
        list={actionsList}
        onClose={() => setActionsList(null)}
        onTogglePin={() => { if (actionsList) togglePin(actionsList); }}
        onEdit={() => {
          if (!actionsList) return;
          setListDialog({ mode: "edit", list: actionsList });
          setActionsList(null);
        }}
        onDuplicate={() => { if (actionsList) duplicate(actionsList); }}
        onArchive={() => { if (actionsList) archive(actionsList); }}
        onRestore={() => { if (actionsList) restore(actionsList); }}
        onDelete={() => {
          if (!actionsList) return;
          setDeleteList(actionsList);
          setActionsList(null);
        }}
      />

      <StoreManagerDialog
        open={storesOpen}
        stores={app.stores}
        onClose={() => setStoresOpen(false)}
        onAdd={(name, color) => {
          if (!app.createStore(name, color)) app.showNotice("That store name is already used.");
        }}
        onRename={app.renameStore}
        onRecolor={app.recolorStore}
        onDelete={requestStoreDelete}
      />

      <RepeatTripDialog
        open={repeatOpen}
        receipts={app.receipts}
        lists={app.lists.filter((list) => list.archivedAt === null)}
        activeListId={app.state.activeListId}
        initialReceiptId={repeatPreselectId}
        onClose={() => {
          setRepeatOpen(false);
          setRepeatPreselectId(null);
        }}
        onPick={pickRepeatReceipt}
      />

      <DeleteDialog
        open={app.pendingDelete !== null}
        message={app.pendingDelete?.prompt ?? ""}
        onCancel={app.cancelDelete}
        onConfirm={app.confirmDelete}
      />
      <DeleteDialog
        open={deleteReceiptId !== null}
        idPrefix="receipt-"
        title="Delete this receipt?"
        confirmLabel="Delete receipt"
        message="This receipt will be permanently removed. Your grocery list won’t change."
        onCancel={() => setDeleteReceiptId(null)}
        onConfirm={() => {
          if (deleteReceiptId) app.deleteReceipt(deleteReceiptId);
          setDeleteReceiptId(null);
          navigate({ name: "history" });
        }}
      />
      <DeleteDialog
        open={deleteList !== null}
        idPrefix="list-"
        title="Delete this list?"
        confirmLabel="Delete list"
        message={deleteList ? `This will permanently remove “${deleteList.name}” and its ${deleteList.items.length} ${deleteList.items.length === 1 ? "item" : "items"}. Its receipts stay in History.` : ""}
        onCancel={() => setDeleteList(null)}
        onConfirm={confirmDeleteList}
      />
      <DeleteDialog
        open={storeToDelete !== null}
        idPrefix="store-"
        title="Delete this store?"
        confirmLabel="Delete store"
        message={storeToDelete ? (() => {
          const affected = app.lists.filter((list) => list.storeId === storeToDelete.id).length;
          return affected === 0
            ? `“${storeToDelete.name}” isn’t assigned to any lists. Receipts will be kept.`
            : `${affected} ${affected === 1 ? "list will" : "lists will"} move to No store. Receipts will be kept.`;
        })() : ""}
        onCancel={cancelStoreDelete}
        onConfirm={confirmStoreDelete}
      />

      <ImportBackupDialog
        open={importPreview !== null}
        summary={importPreview ? summarizeBackup(app.state, importPreview.state, importPreview.preferences) : null}
        preferences={importPreview?.preferences ?? {}}
        exportedAt={importPreview?.exportedAt ?? null}
        onCancel={() => setImportPreview(null)}
        onMerge={() => confirmImport("merge")}
        onReplace={() => confirmImport("replace")}
      />

      <NoticeBanner
        message={app.storageIssue ?? app.notice}
        onDismiss={app.storageIssue ? app.dismissStorageIssue : app.dismissNotice}
      />
      <UndoBanner undo={app.undo} onUndo={app.undoDelete} />
    </>
  );
}
