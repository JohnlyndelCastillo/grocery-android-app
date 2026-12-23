import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Item } from "../../domain/types";

interface ItemEditDialogProps {
  item: Item;
  currency: string;
  onClose(): void;
  onSave(changes: Pick<Item, "name" | "qty" | "price">): void;
  onDelete(): void;
}

export function ItemEditDialog({ item, currency, onClose, onSave, onDelete }: ItemEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.qty));
  const [price, setPrice] = useState(String(item.price));
  const [nameInvalid, setNameInvalid] = useState(false);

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
          const qty = Number(quantity);
          const unitPrice = Number(price);
          if (!quantity || !price || !Number.isFinite(qty) || qty < 0 || !Number.isFinite(unitPrice) || unitPrice < 0) return;
          onSave({ name: name.trim(), qty, price: unitPrice });
        }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-sheet-handle)]" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="edit-item-title" className="m-0 text-sheet font-medium">Edit item</h2>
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
          required
          aria-invalid={nameInvalid || undefined}
          onChange={(event) => {
            setName(event.currentTarget.value);
            if (event.currentTarget.value.trim()) setNameInvalid(false);
          }}
        />
        {nameInvalid && <p className="mt-1 text-label text-[var(--color-danger)]" role="alert">Enter an item name.</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="min-w-0 text-label font-medium text-muted">
            Quantity
            <input className="mt-1.5 block w-full" type="number" inputMode="decimal" min="0" step="any" required value={quantity} onChange={(event) => setQuantity(event.currentTarget.value)} />
          </label>
          <label className="min-w-0 text-label font-medium text-muted">
            Price · {currency}
            <input className="mt-1.5 block w-full" type="number" inputMode="decimal" min="0" step="0.01" required value={price} onChange={(event) => setPrice(event.currentTarget.value)} />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button className="tap rounded-xl bg-transparent px-3 text-label font-medium text-[var(--color-danger)]" type="button" onClick={onDelete}>Delete item</button>
          <button className="tap rounded-xl bg-green-fill px-5 text-label font-medium text-on-action" type="submit">Save changes</button>
        </div>
      </form>
    </dialog>
  );
}
