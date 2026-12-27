import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ITEM_CATEGORIES } from "../../domain/items";
import type { Item, ItemCategory } from "../../domain/types";

interface ItemEditDialogProps {
  item: Item;
  currency: string;
  onClose(): void;
  onSave(changes: Pick<Item, "name" | "qty" | "price" | "unit" | "note" | "category">): void;
  onDelete(): void;
  /** Manual-order controls; omit to hide them. */
  onMove?(delta: -1 | 1): void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

export function ItemEditDialog({ item, currency, onClose, onSave, onDelete, onMove, canMoveUp = false, canMoveDown = false }: ItemEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.qty));
  const [price, setPrice] = useState(String(item.price));
  const [unit, setUnit] = useState(item.unit ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const [category, setCategory] = useState(item.category ?? "");
  const [nameInvalid, setNameInvalid] = useState(false);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  // VND is a zero-decimal currency, so its price field steps by whole đồng.
  const priceStep = currency === "VND" ? "1" : "0.01";

  function quantityProblem(): string | null {
    if (!quantity.trim()) return "Enter a quantity.";
    const qty = Number(quantity);
    return Number.isFinite(qty) && qty >= 0 ? null : "Enter a quantity of 0 or more.";
  }

  function priceProblem(): string | null {
    if (!price.trim()) return "Enter a price.";
    const unitPrice = Number(price);
    return Number.isFinite(unitPrice) && unitPrice >= 0 ? null : "Enter a price of 0 or more.";
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    nameRef.current?.focus();
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog max-h-[90dvh] overflow-y-auto"
      aria-labelledby="edit-item-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="px-4 pb-[max(16px,env(safe-area-inset-bottom,0px))] pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) {
            setNameInvalid(true);
            nameRef.current?.focus();
            return;
          }
          const qtyProblem = quantityProblem();
          const unitPriceProblem = priceProblem();
          setQuantityError(qtyProblem);
          setPriceError(unitPriceProblem);
          if (qtyProblem) {
            quantityRef.current?.focus();
            return;
          }
          if (unitPriceProblem) {
            priceRef.current?.focus();
            return;
          }
          onSave({
            name: name.trim(),
            qty: Number(quantity),
            price: Number(price),
            unit: unit.trim() || undefined,
            note: note.trim() || undefined,
            category: (category || undefined) as ItemCategory | undefined,
          });
        }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-sheet-handle)]" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="edit-item-title" className="m-0 text-sheet font-semibold">Edit item</h2>
          <button className="tap grid place-items-center rounded-xl bg-transparent text-ink" type="button" aria-label="Close edit item" onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <label className="mb-1.5 mt-3 block text-label font-medium text-muted" htmlFor="edit-item-name">Item name</label>
        <input
          ref={nameRef}
          id="edit-item-name"
          className="w-full"
          value={name}
          aria-invalid={nameInvalid || undefined}
          onChange={(event) => {
            setName(event.currentTarget.value);
            if (event.currentTarget.value.trim()) setNameInvalid(false);
          }}
        />
        {nameInvalid && <p className="mt-1 text-label text-[var(--color-danger)]" role="alert">Enter an item name.</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-label font-medium text-muted" htmlFor="edit-item-qty">Quantity</label>
            <input
              id="edit-item-qty"
              ref={quantityRef}
              className="mt-1.5 block w-full"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={quantity}
              aria-invalid={quantityError !== null || undefined}
              aria-describedby={quantityError ? "edit-item-qty-error" : undefined}
              onChange={(event) => {
                setQuantity(event.currentTarget.value);
                if (quantityError && event.currentTarget.value.trim() && Number.isFinite(Number(event.currentTarget.value)) && Number(event.currentTarget.value) >= 0) {
                  setQuantityError(null);
                }
              }}
            />
            {quantityError && <p id="edit-item-qty-error" className="mt-1 text-label text-[var(--color-danger)]" role="alert">{quantityError}</p>}
          </div>
          <div className="min-w-0">
            <label className="block text-label font-medium text-muted" htmlFor="edit-item-price">Price · {currency}</label>
            <input
              id="edit-item-price"
              ref={priceRef}
              className="mt-1.5 block w-full"
              type="number"
              inputMode="decimal"
              min="0"
              step={priceStep}
              value={price}
              aria-invalid={priceError !== null || undefined}
              aria-describedby={priceError ? "edit-item-price-error" : undefined}
              onChange={(event) => {
                setPrice(event.currentTarget.value);
                if (priceError && event.currentTarget.value.trim() && Number.isFinite(Number(event.currentTarget.value)) && Number(event.currentTarget.value) >= 0) {
                  setPriceError(null);
                }
              }}
            />
            {priceError && <p id="edit-item-price-error" className="mt-1 text-label text-[var(--color-danger)]" role="alert">{priceError}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-label font-medium text-muted" htmlFor="edit-item-unit">Unit <span className="font-normal">(optional)</span></label>
            <input
              id="edit-item-unit"
              className="mt-1.5 block w-full"
              type="text"
              inputMode="text"
              autoComplete="off"
              placeholder="pcs, kg, L, pack…"
              value={unit}
              onChange={(event) => setUnit(event.currentTarget.value)}
            />
          </div>
          <div className="min-w-0">
            <label className="block text-label font-medium text-muted" htmlFor="edit-item-category">Category <span className="font-normal">(optional)</span></label>
            <select
              id="edit-item-category"
              className="select-field mt-1.5 w-full"
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
            >
              <option value="">No category</option>
              {ITEM_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>{entry}</option>
              ))}
            </select>
          </div>
        </div>
        <label className="mb-1.5 mt-4 block text-label font-medium text-muted" htmlFor="edit-item-note">Note <span className="font-normal">(optional)</span></label>
        <input
          id="edit-item-note"
          className="w-full"
          type="text"
          autoComplete="off"
          placeholder="e.g. low sodium, ripe"
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        {onMove && (
          <div className="mt-4 flex gap-2">
            <button id="edit-item-move-up" className="tap flex-1 rounded-xl bg-[var(--color-dialog-button)] px-4 text-label font-medium text-ink disabled:opacity-45" type="button" disabled={!canMoveUp} onClick={() => onMove(-1)}>
              Move up
            </button>
            <button id="edit-item-move-down" className="tap flex-1 rounded-xl bg-[var(--color-dialog-button)] px-4 text-label font-medium text-ink disabled:opacity-45" type="button" disabled={!canMoveDown} onClick={() => onMove(1)}>
              Move down
            </button>
          </div>
        )}
        <div className="mt-5">
          <button className="tap block w-full rounded-xl bg-green-fill px-5 text-body font-semibold text-on-action" type="submit">Save changes</button>
          <button className="tap mt-1 block w-full rounded-xl bg-transparent px-4 text-body font-semibold text-[var(--color-danger)]" type="button" onClick={onDelete}>Delete item</button>
        </div>
      </form>
    </dialog>
  );
}
