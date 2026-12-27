import { useCallback, useEffect, useRef, useState } from "react";
import { Rows3 } from "lucide-react";
import type { ItemCategoryGroup } from "../../domain/items";
import type { Item } from "../../domain/types";
import type { Tab } from "../types";
import { GroceryRow } from "./GroceryRow";
import type { Money } from "../format";

interface ShoppingListProps {
  allItems: Item[];
  visibleItems: Item[];
  /** When set (Group by aisle), rows render under category headings instead of one flat list. */
  groups?: ItemCategoryGroup[];
  checkAllItems?: Item[];
  emptyMessage?: string;
  searchActive?: boolean;
  onClearSearch?(): void;
  activeTab: Tab;
  selectedIds: Set<string>;
  selectionMode: boolean;
  compact: boolean;
  money: Money;
  pricePlaceholder: string;
  onCheckAll(checked: boolean): void;
  onSelectAll(checked: boolean): void;
  onToggleSelection(): void;
  onToggleCompact(): void;
  onDeleteSelected(): void;
  onChecked(id: string, checked: boolean): void;
  onSelected(id: string, selected: boolean): void;
  onQty(id: string, qty: number): void;
  onPrice(id: string, price: number): void;
  onEdit(id: string): void;
  onQuickDelete(id: string, name: string): void;
  onSwipeDelete(id: string, name: string): void;
}

export function ShoppingList({ allItems, visibleItems, groups, checkAllItems = allItems, emptyMessage, searchActive = false, onClearSearch, activeTab, selectedIds, selectionMode, compact, money, pricePlaceholder, onCheckAll, onSelectAll, onToggleSelection, onToggleCompact, onDeleteSelected, onChecked, onSelected, onQty, onPrice, onEdit, onQuickDelete, onSwipeDelete }: ShoppingListProps) {
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const checkAllRef = useRef<HTMLInputElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const selectedVisibleCount = visibleItems.filter((item) => selectedIds.has(item.id)).length;
  const checkedForAll = checkAllItems.filter((item) => item.checked).length;

  useEffect(() => {
    if (checkAllRef.current) checkAllRef.current.indeterminate = checkedForAll > 0 && checkedForAll < checkAllItems.length;
    if (selectAllRef.current) selectAllRef.current.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleItems.length;
  }, [checkAllItems.length, checkedForAll, selectedVisibleCount, visibleItems.length]);

  const handleSwipe = useCallback((id: string, open: boolean) => {
    setSwipedId((current) => (open ? id : current === id ? null : current));
  }, []);

  const handleEdit = useCallback((id: string) => {
    setSwipedId(null);
    onEdit(id);
  }, [onEdit]);

  const renderRow = (item: Item) => (
    <GroceryRow
      key={item.id}
      item={item}
      money={money}
      pricePlaceholder={pricePlaceholder}
      selecting={selectionMode}
      selected={selectedIds.has(item.id)}
      swiped={swipedId === item.id}
      compact={compact}
      onSwipe={handleSwipe}
      onChecked={onChecked}
      onSelected={onSelected}
      onQty={onQty}
      onPrice={onPrice}
      onEdit={handleEdit}
      onQuickDelete={onQuickDelete}
      onSwipeDelete={onSwipeDelete}
    />
  );

  return (
    <section className="list-section" aria-label="Your list">
      <div className="list-toolbar">
        <label className="tap inline-flex items-center gap-2.5 pr-2 text-label font-medium text-muted">
          <input ref={checkAllRef} id="check-all" type="checkbox" checked={checkAllItems.length > 0 && checkedForAll === checkAllItems.length} onChange={(event) => onCheckAll(event.currentTarget.checked)} />
          Mark all in cart
        </label>
        <div className="flex shrink-0 items-center gap-1">
          <button
            className="compact-toggle tap inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-label font-medium"
            type="button"
            aria-label="Compact view"
            aria-pressed={compact}
            onClick={onToggleCompact}
          >
            <Rows3 className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            <span className="compact-toggle-label">Compact</span>
          </button>
          <button id="toggle-select" className="tap rounded-xl bg-transparent px-3 text-label font-medium text-ink" type="button" onClick={onToggleSelection}>
            {selectionMode ? "Cancel" : "Select"}
          </button>
        </div>
      </div>

      <div id="bulk-actions" className="bulk-actions" hidden={!selectionMode}>
        <label className="tap inline-flex items-center gap-2.5 text-label font-medium text-ink">
          <input ref={selectAllRef} id="select-all" type="checkbox" checked={visibleItems.length > 0 && selectedVisibleCount === visibleItems.length} onChange={(event) => onSelectAll(event.currentTarget.checked)} />
          Select all to delete
        </label>
        <button id="delete-selected" className="tap rounded-xl bg-[var(--color-danger-fill)] px-4 text-label font-medium text-on-danger disabled:cursor-default disabled:opacity-45" type="button" disabled={selectedIds.size === 0} onClick={onDeleteSelected}>
          {selectedIds.size ? `Delete selected (${selectedIds.size})` : "Delete selected"}
        </button>
      </div>

      {groups ? (
        groups.map((group, groupIndex) => (
          <div key={group.category} className="item-group" data-category={group.category} hidden={visibleItems.length === 0}>
            <h3 className="item-group-heading">{group.category}</h3>
            <ul id={groupIndex === 0 ? "list" : undefined} className="item-list" aria-label={`${group.category} items`}>
              {group.items.map(renderRow)}
            </ul>
          </div>
        ))
      ) : (
        <ul id="list" className="item-list" hidden={visibleItems.length === 0}>
          {visibleItems.map(renderRow)}
        </ul>
      )}
      <p id="empty-state" className="empty-state list-empty-state" hidden={visibleItems.length > 0}>
        {emptyMessage ?? (allItems.length === 0 ? "Your list is empty." : activeTab === "needed" ? "Everything is in your cart." : "No items in your cart yet.")}
        {searchActive && onClearSearch && <button className="text-link mt-2 block w-full" type="button" onClick={onClearSearch}>Clear search</button>}
      </p>
    </section>
  );
}
