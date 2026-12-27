import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { ReceiptMetadataChanges, ReceiptLineInput } from "../../domain/receipts";
import type { Receipt } from "../../domain/types";
import { makeMoney } from "../format";

interface ReceiptEditDialogProps {
  receipt: Receipt;
  onClose(): void;
  onSaveMetadata(changes: ReceiptMetadataChanges): void;
  onAddLine(line: ReceiptLineInput): void;
}

/** ISO timestamp -> value for <input type="datetime-local"> in local time. */
function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ReceiptEditDialog({ receipt, onClose, onSaveMetadata, onAddLine }: ReceiptEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const storeRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const [storeName, setStoreName] = useState(receipt.storeName ?? "");
  const [when, setWhen] = useState(() => toLocalDateTimeInput(receipt.finishedAt));
  const [note, setNote] = useState(receipt.note ?? "");
  const [dateError, setDateError] = useState(false);
  const [lineName, setLineName] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [lineError, setLineError] = useState<string | null>(null);
  const money = makeMoney(receipt.currency);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    storeRef.current?.focus();
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    };
  }, []);

  function handleSaveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const date = new Date(when);
    if (!when || Number.isNaN(date.getTime())) {
      setDateError(true);
      dateRef.current?.focus();
      return;
    }
    onSaveMetadata({ storeName: storeName.trim() || null, finishedAt: date.toISOString(), note: note.trim() });
  }

  function handleAddLine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const qty = Number(lineQty);
    const price = Number(linePrice);
    if (!lineName.trim()) return setLineError("Enter an item name.");
    if (!lineQty.trim() || !Number.isFinite(qty) || qty < 0) return setLineError("Enter a quantity of 0 or more.");
    if (!linePrice.trim() || !Number.isFinite(price) || price < 0) return setLineError("Enter a price of 0 or more.");
    setLineError(null);
    onAddLine({ name: lineName.trim(), qty, price });
    setLineName("");
    setLineQty("1");
    setLinePrice("");
  }

  return (
    <dialog
      ref={dialogRef}
      id="edit-receipt-dialog"
      className="sheet-dialog flex max-h-[90dvh] flex-col overflow-hidden"
      aria-labelledby="edit-receipt-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Fixed header: only the body below scrolls, so the title and close button stay put on long receipts. */}
      <div className="shrink-0 px-4 pt-2">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-sheet-handle)]" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="edit-receipt-title" className="m-0 text-sheet font-semibold">Edit receipt</h2>
          <button className="tap grid place-items-center rounded-xl bg-transparent text-ink" type="button" aria-label="Close edit receipt" onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom,0px))]">
        <form onSubmit={handleSaveMetadata}>
          <label className="mb-1.5 mt-3 block text-label font-medium text-muted" htmlFor="edit-receipt-store">Store name</label>
          <input
            id="edit-receipt-store"
            ref={storeRef}
            className="w-full"
            type="text"
            autoComplete="off"
            placeholder="Shopping trip"
            value={storeName}
            onChange={(event) => setStoreName(event.currentTarget.value)}
          />
          <label className="mb-1.5 mt-4 block text-label font-medium text-muted" htmlFor="edit-receipt-date">Date and time</label>
          <input
            id="edit-receipt-date"
            ref={dateRef}
            className="w-full"
            type="datetime-local"
            value={when}
            aria-invalid={dateError || undefined}
            aria-describedby={dateError ? "edit-receipt-date-error" : undefined}
            onChange={(event) => {
              setWhen(event.currentTarget.value);
              if (event.currentTarget.value) setDateError(false);
            }}
          />
          {dateError && (
            <p id="edit-receipt-date-error" className="mt-1 text-label text-[var(--color-danger)]" role="alert">
              Enter a valid date and time.
            </p>
          )}
          <label className="mb-1.5 mt-4 block text-label font-medium text-muted" htmlFor="edit-receipt-note">Note <span className="font-normal">(optional)</span></label>
          <input
            id="edit-receipt-note"
            className="w-full"
            type="text"
            autoComplete="off"
            placeholder="Optional note"
            value={note}
            onChange={(event) => setNote(event.currentTarget.value)}
          />
          <button id="edit-receipt-save" className="tap mt-5 block w-full rounded-xl bg-green-fill px-5 py-2 text-body font-semibold text-on-action" type="submit">
            Save changes
          </button>
        </form>

        <section aria-labelledby="receipt-edit-lines-title" className="mt-6">
          <h3 id="receipt-edit-lines-title" className="m-0 mb-2 text-label font-semibold text-muted">
            Items · <span id="receipt-edit-total" className="num">{money.format(receipt.total)}</span>
          </h3>
          <ul id="receipt-edit-lines" className="m-0 list-none rounded-2xl bg-[var(--color-track)] p-0">
            {receipt.lines.map((line, index) => (
              <li key={`${line.name}-${index}`} className="flex items-center justify-between gap-3 border-b border-[var(--color-line-soft)] px-4 py-2 text-body text-ink last:border-b-0">
                <span className="min-w-0 truncate">{line.name}{line.unit ? ` (${line.unit})` : ""}</span>
                <span className="num shrink-0 text-label text-muted">{line.qty} × {money.format(line.price)}</span>
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddLine} className="mt-4">
            <p className="m-0 mb-2 text-label font-semibold text-muted">Add a forgotten item</p>
            <label className="mb-1 block text-label font-medium text-muted" htmlFor="add-line-name">Item name</label>
            <input id="add-line-name" className="w-full" type="text" autoComplete="off" value={lineName} onChange={(event) => setLineName(event.currentTarget.value)} />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-label font-medium text-muted" htmlFor="add-line-qty">Quantity</label>
                <input id="add-line-qty" className="mt-1 block w-full" type="number" inputMode="decimal" min="0" step="any" value={lineQty} onChange={(event) => setLineQty(event.currentTarget.value)} />
              </div>
              <div className="min-w-0">
                <label className="block text-label font-medium text-muted" htmlFor="add-line-price">Price · {receipt.currency}</label>
                <input id="add-line-price" className="mt-1 block w-full" type="number" inputMode="decimal" min="0" step={money.fractionDigits === 0 ? "1" : "0.01"} value={linePrice} onChange={(event) => setLinePrice(event.currentTarget.value)} />
              </div>
            </div>
            {lineError && (
              <p id="add-line-error" className="mt-1 text-label text-[var(--color-danger)]" role="alert">
                {lineError}
              </p>
            )}
            <button id="add-receipt-line" className="tap mt-3 block w-full rounded-xl bg-[var(--color-dialog-button)] px-4 py-2 text-body font-semibold text-ink" type="submit">
              Add line
            </button>
          </form>
        </section>
      </div>
    </dialog>
  );
}
