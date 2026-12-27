import { useMemo, useState } from "react";
import { ChevronLeft, Ellipsis, Share2 } from "lucide-react";
import { groupItemsByCategory, sortItems, type ItemSort } from "../../domain/items";
import type { ShoppingList as ShoppingListRecord } from "../../domain/types";
import { filterItems } from "../../domain/search";
import { loadCompactView, loadGroupByAisle, loadItemSort, saveCompactView, saveGroupByAisle, saveItemSort } from "../../storage/viewPreference";
import type { GroceryList } from "../hooks/useGroceryList";
import { lightTap } from "../haptics";
import { formatListAsText, shareOrCopyText } from "../share";
import { AddItemForm } from "./AddItemForm";
import { ShoppingList } from "./ShoppingList";
import { SummaryCard } from "./SummaryCard";
import { SearchField } from "./SearchFilters";

interface ListDetailPageProps {
  app: GroceryList;
  list: ShoppingListRecord;
  storeName: string | null;
  onBack(): void;
  onOpenBudget(): void;
  onOpenListActions(): void;
  onEditItem(id: string): void;
  /** Opens the finish-trip confirmation instead of finishing immediately. */
  onRequestFinishTrip(): void;
}

const SORT_LABELS: Record<ItemSort, string> = {
  manual: "Manual",
  name: "A–Z",
  recent: "Recently added",
  price: "Price",
};

export function ListDetailPage({ app, list, storeName, onBack, onOpenBudget, onOpenListActions, onEditItem, onRequestFinishTrip }: ListDetailPageProps) {
  const [itemQuery, setItemQuery] = useState("");
  const [compact, setCompact] = useState(loadCompactView);
  const [sort, setSort] = useState<ItemSort>(loadItemSort);
  const [groupByAisle, setGroupByAisle] = useState(loadGroupByAisle);
  const neededCount = list.items.filter((item) => !item.checked).length;
  const doneCount = list.items.length - neededCount;
  const progress = list.items.length === 0 ? 0 : doneCount / list.items.length;
  const matchingItems = useMemo(() => filterItems(list.items, itemQuery), [list.items, itemQuery]);
  const neededMatches = useMemo(() => matchingItems.filter((item) => !item.checked).length, [matchingItems]);
  const cartMatches = matchingItems.length - neededMatches;
  const visibleItems = useMemo(() => {
    const tabItems = matchingItems.filter((item) => app.activeTab === "needed" ? !item.checked : item.checked);
    return sortItems(tabItems, sort);
  }, [matchingItems, app.activeTab, sort]);
  const groups = useMemo(() => groupByAisle ? groupItemsByCategory(visibleItems) : undefined, [groupByAisle, visibleItems]);
  const searchActive = itemQuery.trim().length > 0;
  const emptyMessage = searchActive && list.items.length > 0
    ? "No matching items in this tab."
    : list.items.length === 0
      ? "Your list is empty."
      : app.activeTab === "needed"
        ? "Everything is in your cart."
        : "No items in your cart yet.";

  function changeItemQuery(query: string): void {
    setItemQuery(query);
    app.clearSelection();
  }

  return (
    <div id="list-detail-page" className="page flex flex-col">
      <header className="list-header">
        <div className="flex min-w-0 items-center gap-2">
          <button id="back-to-lists" className="icon-button" type="button" aria-label="Back to lists" onClick={onBack}>
            <ChevronLeft className="size-[1.125rem]" strokeWidth={2} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 id="list-detail-title" className="detail-title">{list.name}</h1>
            <p id="list-detail-store" className="detail-store">{storeName ?? "No store"}{list.pinned ? " · Pinned" : ""}{list.archivedAt ? " · Archived" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            id="share-list"
            className="icon-button"
            type="button"
            aria-label="Share list"
            onClick={() => {
              void (async () => {
                const outcome = await shareOrCopyText(formatListAsText(list, storeName, app.money), list.name);
                if (outcome === "copied") app.showNotice("List copied to clipboard.");
                else if (outcome === "failed") app.showNotice("Could not share or copy this list.");
              })();
            }}
          >
            <Share2 className="size-[1.125rem]" strokeWidth={2} aria-hidden="true" />
          </button>
          <button id="open-list-actions" className="icon-button" type="button" aria-label="List options" onClick={onOpenListActions}>
            <Ellipsis className="size-[1.125rem]" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main id="screen-scroll" className="detail-page-scroll page-scroll min-h-0 flex-1">
        <SummaryCard
          cartTotal={app.cartText}
          plannedTotal={app.plannedText}
          tripBudget={app.tripBudget}
          status={app.budgetStatus}
          plannedStatus={app.plannedBudgetStatus}
          money={app.money}
          onOpenBudget={onOpenBudget}
        />

        <div className="list-progress">
          <div className="flex items-center justify-between gap-3">
            <span>Shopping progress</span>
            <span id="item-count" className="num font-medium text-ink" aria-label={`${doneCount} of ${list.items.length} items in cart`}>{doneCount} / {list.items.length}</span>
          </div>
          <span className="progress block" role="progressbar" aria-labelledby="progress-label" aria-valuemin={0} aria-valuemax={list.items.length} aria-valuenow={doneCount}>
            <span id="progress-label" className="sr-only">Shopping progress</span>
            <i className="block" style={{ width: `${progress * 100}%` }} />
          </span>
        </div>

        <div className="item-search-row">
          <SearchField id="search-list-items" label="Search items" placeholder="Search items" value={itemQuery} onChange={changeItemQuery} />
          <div className="list-view-controls">
            <label className="sort-field" htmlFor="item-sort">
              <span className="sr-only">Sort</span>
              <select
                id="item-sort"
                className="select-field sort-select"
                value={sort}
                aria-label="Sort items"
                onChange={(event) => {
                  const next = event.currentTarget.value as ItemSort;
                  setSort(next);
                  saveItemSort(next);
                }}
              >
                {(Object.keys(SORT_LABELS) as ItemSort[]).map((key) => (
                  <option key={key} value={key}>{SORT_LABELS[key]}</option>
                ))}
              </select>
            </label>
            <button
              id="group-by-aisle"
              className="list-view-toggle tap"
              type="button"
              aria-pressed={groupByAisle}
              onClick={() => {
                const next = !groupByAisle;
                setGroupByAisle(next);
                saveGroupByAisle(next);
              }}
            >
              Group by aisle
            </button>
          </div>
        </div>

        <div className="segments" data-active={app.activeTab} role="tablist" aria-label="Items by shopping status">
          <span className="segment-thumb" aria-hidden="true" />
          <button id="needed-tab" className="segment" type="button" role="tab" aria-controls="list" aria-selected={app.activeTab === "needed"} tabIndex={app.activeTab === "needed" ? 0 : -1} onClick={() => app.changeTab("needed")}>
            Still needed <span className="num">{searchActive ? neededMatches : neededCount}</span>
          </button>
          <button id="cart-tab" className="segment" type="button" role="tab" aria-controls="list" aria-selected={app.activeTab === "cart"} tabIndex={app.activeTab === "cart" ? 0 : -1} onClick={() => app.changeTab("cart")}>
            In cart <span className="num">{searchActive ? cartMatches : doneCount}</span>
          </button>
        </div>

        <ShoppingList
          allItems={app.items}
          visibleItems={visibleItems}
          groups={groups}
          checkAllItems={searchActive ? visibleItems : app.items}
          emptyMessage={emptyMessage}
          searchActive={searchActive && list.items.length > 0}
          onClearSearch={() => changeItemQuery("")}
          activeTab={app.activeTab}
          selectedIds={app.selectedIds}
          selectionMode={app.selectionMode}
          compact={compact}
          money={app.money}
          pricePlaceholder={app.currencyLabel}
          onCheckAll={(checked) => app.checkAll(checked, searchActive ? visibleItems.map((item) => item.id) : undefined)}
          onSelectAll={(selected) => app.selectAllVisible(selected, searchActive ? visibleItems.map((item) => item.id) : undefined)}
          onToggleSelection={app.toggleSelectionMode}
          onToggleCompact={() => {
            const next = !compact;
            setCompact(next);
            saveCompactView(next);
          }}
          onDeleteSelected={app.requestDeleteSelected}
          onChecked={(id, checked) => {
            app.setChecked(id, checked);
            if (checked) void lightTap();
          }}
          onSelected={app.changeSelection}
          onQty={app.setQty}
          onPrice={app.setPrice}
          onEdit={onEditItem}
          onQuickDelete={app.quickDelete}
          onSwipeDelete={app.requestDeleteOne}
        />
      </main>

      <div className="detail-bottom">
        {app.activeTab === "cart" && (
          <button
            id="finish-trip"
            className="tap finish-trip"
            type="button"
            disabled={app.doneCount === 0}
            onClick={onRequestFinishTrip}
          >
            Finish trip{app.doneCount > 0 ? ` · ${app.cartText}` : ""}
          </button>
        )}
        <AddItemForm
          onAdd={app.addItem}
          suggestions={app.itemSuggestions}
          money={app.money}
          onFindDuplicate={app.findItemByName}
          onIncreaseQuantity={(id, qty) => app.setQty(id, qty)}
        />
      </div>
    </div>
  );
}
