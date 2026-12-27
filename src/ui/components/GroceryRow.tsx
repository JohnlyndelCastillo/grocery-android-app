import { memo, useEffect, useRef } from "react";
import { Pencil, X } from "lucide-react";
import { lineTotal } from "../../domain/totals";
import type { Item } from "../../domain/types";
import { useSwipe } from "../hooks/useSwipe";
import type { Money } from "../format";

interface GroceryRowProps {
  item: Item;
  money: Money;
  pricePlaceholder: string;
  selecting: boolean;
  selected: boolean;
  swiped: boolean;
  compact: boolean;
  onSwipe(id: string, open: boolean): void;
  onChecked(id: string, checked: boolean): void;
  onSelected(id: string, selected: boolean): void;
  onQty(id: string, qty: number): void;
  onPrice(id: string, price: number): void;
  onEdit(id: string): void;
  onQuickDelete(id: string, name: string): void;
  onSwipeDelete(id: string, name: string): void;
}

const label = "mb-1 block text-label text-muted";
const step = "qty-step grid h-[48px] w-[48px] shrink-0 place-items-center rounded-none bg-transparent p-0 text-[1.375rem] font-medium text-ink touch-manipulation";

// Keep the item name and total together, then fit both editors and the 48dp remove target on one row.
// The editor row can still wrap at very narrow widths or increased browser zoom.
export const GroceryRow = memo(function GroceryRow({ item, money, pricePlaceholder, selecting, selected, swiped, compact, onSwipe, onChecked, onSelected, onQty, onPrice, onEdit, onQuickDelete, onSwipeDelete }: GroceryRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (quantityRef.current && document.activeElement !== quantityRef.current) {
      quantityRef.current.value = String(item.qty);
    }
  }, [item.qty, compact]);

  useEffect(() => {
    if (priceRef.current && document.activeElement !== priceRef.current) {
      priceRef.current.value = item.price ? String(item.price) : "";
    }
  }, [item.price, compact]);

  useSwipe(rowRef, {
    disabled: selecting,
    onSwipeLeft: () => onSwipe(item.id, true),
    onSwipeRight: () => {
      if (swiped) onSwipe(item.id, false);
      else if (!item.checked && !selecting) onChecked(item.id, true);
    },
  });

  function changeQuantity(delta: number) {
    const current = Number(quantityRef.current?.value ?? item.qty) || 0;
    const next = Math.max(0, current + delta);
    if (quantityRef.current) quantityRef.current.value = String(next);
    onQty(item.id, next);
  }

  const metaParts = [item.category, item.note].filter((part): part is string => Boolean(part));
  const qtyLabel = item.unit ? `${item.qty} ${item.unit}` : String(item.qty);

  return (
    <li
      ref={rowRef}
      data-swiped={swiped}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest("button, input")) onSwipe(item.id, false);
      }}
      className={`group swipe-row swipe-enter touch-pan-y relative overflow-visible border-b border-[var(--color-line)] last:border-b-0 ${compact ? "compact-row" : ""} ${item.checked ? "done" : ""}`}
    >
      <button
        className="swipe-delete absolute inset-y-0 right-0 w-[84px] rounded-none bg-[var(--color-surface)] text-label font-semibold text-transparent group-data-[swiped=true]:bg-[var(--color-danger-fill)] group-data-[swiped=true]:text-on-danger"
        type="button"
        aria-label={`Delete ${item.name}`}
        aria-hidden={!swiped}
        tabIndex={swiped ? 0 : -1}
        onClick={() => onSwipeDelete(item.id, item.name)}
      >Delete</button>
      <div className="swipe-content relative z-[1] bg-[var(--color-surface)] px-4 pb-4 pt-1 transition-transform duration-200 group-data-[swiped=true]:-translate-x-[76px]">
        <div className="item-title-row -ml-2 flex min-w-0 items-center">
          <label className="tap grid shrink-0 place-items-center" hidden={!selecting}>
            <input
              className="select-item"
              type="checkbox"
              checked={selected}
              aria-label={`Select ${item.name} for deletion`}
              onChange={(event) => onSelected(item.id, event.currentTarget.checked)}
            />
          </label>
          <label className="tap grid shrink-0 place-items-center">
            <input
              className="item-check"
              type="checkbox"
              checked={item.checked}
              aria-label={`Mark ${item.name} as ${item.checked ? "not in cart" : "in cart"}`}
              onChange={(event) => onChecked(item.id, event.currentTarget.checked)}
            />
          </label>
          {/* Checked items only strike the name through. Nothing else is faded. */}
          <div className="min-w-0 flex-1 py-2">
            <span className={`name block text-item font-medium ${item.checked ? "line-through" : ""}`}>{item.name}</span>
            {compact && (
              <span className="compact-meta num block text-label text-muted">
                {qtyLabel} × {money.format(item.price)}
                {metaParts.length > 0 ? ` · ${metaParts.join(" · ")}` : ""}
              </span>
            )}
            {!compact && (item.unit || metaParts.length > 0) && (
              <span className="item-meta block text-label text-muted">
                {[...(item.unit ? [item.unit] : []), ...metaParts].join(" · ")}
              </span>
            )}
          </div>
          <div className="item-subtotal shrink-0 pl-3 text-right">
            <span className="sr-only">Line total</span>
            <span className="num block text-body font-semibold text-green">{money.format(lineTotal(item, money.currency))}</span>
          </div>
          {!selecting && (
            <button
              className="item-edit tap -mr-2 grid shrink-0 place-items-center rounded-xl bg-transparent text-muted"
              type="button"
              aria-label={`Edit ${item.name}`}
              onClick={() => onEdit(item.id)}
            >
              <Pencil className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        
        {!compact && <div className="item-details-row mt-0.5 flex flex-wrap items-center gap-2">
          {/* Quantity */}
          <div className="min-w-0">
            <span className={`${label} sr-only`} aria-hidden="true">Quantity</span>

            <div className="quantity-control flex h-[48px] w-[144px] overflow-hidden rounded-xl bg-[var(--color-quantity-surface)]">
              <button
                className={step}
                type="button"
                aria-label={`Decrease quantity of ${item.name}`}
                onClick={() => changeQuantity(-1)}
              >−</button>

              <input
                ref={quantityRef}
                className="qty tap num w-[48px] shrink-0 text-center"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                defaultValue={item.qty}
                title="Quantity"
                aria-label={`Quantity of ${item.name}`}
                onInput={(event) =>
                  onQty(item.id, Number(event.currentTarget.value) || 0)
                }
              />

              <button
                className={step}
                type="button"
                aria-label={`Increase quantity of ${item.name}`}
                onClick={() => changeQuantity(1)}
              >+</button>
            </div>
          </div>

          {/* Unit price */}
          <div className="unit-price-control min-w-[92px] flex-1">
            <span className={`${label} sr-only`} aria-hidden="true">
              Price · {pricePlaceholder}
            </span>

            <input
              ref={priceRef}
              className="price num w-full text-right"
              type="number"
              inputMode="decimal"
              min="0"
              step={money.fractionDigits === 0 ? "1" : "0.01"}
              defaultValue={item.price || ""}
              placeholder={pricePlaceholder}
              title={`Price per unit in ${pricePlaceholder}`}
              aria-label={`Price per unit for ${item.name} in ${pricePlaceholder}`}
              onInput={(event) =>
                onPrice(item.id, Number(event.currentTarget.value) || 0)
              }
            />
          </div>

          {/* Delete */}
          <button
            className="del tap -mr-2 grid size-[48px] shrink-0 place-items-center rounded-xl bg-transparent p-0 text-muted"
            type="button"
            aria-label={`Delete ${item.name}`}
            onClick={() => onQuickDelete(item.id, item.name)}
          >
            <X className="size-5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>}
      </div>
    </li>
  );
});
