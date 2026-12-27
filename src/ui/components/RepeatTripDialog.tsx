import { useEffect, useRef, useState } from "react";
import { normalizeSearchText } from "../../domain/search";
import type { Receipt, ShoppingList } from "../../domain/types";
import { formatShortDate, itemCountLabel, makeMoney } from "../format";
import { SearchField } from "./SearchFilters";

export interface RepeatTripSelection {
  /** Receipt line indexes to include. */
  lineIndexes: number[];
  /** Existing list to merge into, or null for a new "Repeat of ..." list. */
  targetListId: string | null;
}

interface RepeatTripDialogProps {
  open: boolean;
  receipts: Receipt[];
  /** Live lists offered as merge targets. */
  lists: ShoppingList[];
  activeListId?: string | null;
  /** When set (Repeat trip on a receipt), the dialog opens on that receipt's line selection. */
  initialReceiptId?: string | null;
  onClose(): void;
  onPick(receiptId: string, selection: RepeatTripSelection): void;
}

export function RepeatTripDialog({ open, receipts, lists, activeListId = null, initialReceiptId = null, onClose, onPick }: RepeatTripDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([]);
  const [merge, setMerge] = useState(false);
  const [targetListId, setTargetListId] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery("");
      setMerge(false);
      setTargetListId(lists.some((list) => list.id === activeListId) ? (activeListId as string) : (lists[0]?.id ?? ""));
      const initial = initialReceiptId ? receipts.find((receipt) => receipt.id === initialReceiptId) : undefined;
      setSelectedReceiptId(initial?.id ?? null);
      setSelectedIndexes(initial ? initial.lines.map((_, index) => index) : []);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const needle = normalizeSearchText(query);
  const visibleReceipts = needle
    ? receipts.filter((receipt) =>
        [receipt.storeName ?? "", receipt.listName ?? "", ...receipt.lines.map((line) => line.name)]
          .some((value) => normalizeSearchText(value).includes(needle)),
      )
    : receipts;
  const selectedReceipt = selectedReceiptId ? receipts.find((receipt) => receipt.id === selectedReceiptId) ?? null : null;

  function chooseReceipt(receipt: Receipt) {
    setSelectedReceiptId(receipt.id);
    setSelectedIndexes(receipt.lines.map((_, index) => index));
  }

  function toggleLine(index: number, included: boolean) {
    setSelectedIndexes((current) =>
      included ? [...new Set([...current, index])].sort((a, b) => a - b) : current.filter((entry) => entry !== index),
    );
  }

  function confirm() {
    if (!selectedReceipt || selectedIndexes.length === 0) return;
    onPick(selectedReceipt.id, {
      lineIndexes: [...selectedIndexes].sort((a, b) => a - b),
      targetListId: merge ? targetListId || null : null,
    });
  }

  return (
    <dialog
      ref={dialogRef}
      id="repeat-trip-dialog"
      className="sheet-dialog max-h-[85dvh] overflow-y-auto"
      aria-labelledby="repeat-trip-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(); // tap on the dimmed backdrop
      }}
    >
      <div className="px-4 pb-[max(16px,env(safe-area-inset-bottom,0px))] pt-2">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-sheet-handle)]" aria-hidden="true" />
        <h2 id="repeat-trip-title" className="m-0 px-1 pb-1 text-sheet font-medium">Repeat a trip</h2>

        {selectedReceipt ? (
          <div id="repeat-trip-select">
            <p className="mb-1 mt-0 px-1 text-label text-muted">
              {selectedReceipt.storeName ?? selectedReceipt.listName ?? "Shopping trip"} · {formatShortDate(selectedReceipt.finishedAt)} ·{" "}
              <span id="repeat-trip-selected-count" className="num">{selectedIndexes.length} of {selectedReceipt.lines.length} selected</span>
            </p>
            <button id="repeat-trip-back" className="text-link tap mb-2 px-1" type="button" onClick={() => setSelectedReceiptId(null)}>
              ← All receipts
            </button>

            <ul id="repeat-trip-lines" className="m-0 mb-3 list-none overflow-hidden rounded-2xl bg-[var(--color-track)] p-0">
              {selectedReceipt.lines.map((line, index) => (
                <li key={`${line.name}-${index}`} className="border-b border-[var(--color-line-soft)] last:border-b-0">
                  <label className="tap flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-body text-ink">
                    <input
                      id={`repeat-line-${selectedReceipt.id}-${index}`}
                      className="repeat-line-checkbox"
                      type="checkbox"
                      checked={selectedIndexes.includes(index)}
                      aria-label={`Include ${line.name}`}
                      onChange={(event) => toggleLine(index, event.currentTarget.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{line.name}</span>
                      <span className="num block text-label text-muted">
                        {line.qty}{line.unit ? ` ${line.unit}` : ""} × {makeMoney(selectedReceipt.currency).format(line.price)}
                        {line.category ? ` · ${line.category}` : ""}
                        {line.note ? ` · ${line.note}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>

            <div className="mb-3 flex gap-2" role="group" aria-label="Where repeated items go">
              <button
                id="repeat-mode-new"
                className="tap flex-1 rounded-xl px-4 py-2 text-label font-medium"
                type="button"
                aria-pressed={!merge}
                style={{ background: merge ? "var(--color-dialog-button)" : "var(--color-green-fill)", color: merge ? "var(--color-ink)" : "var(--color-on-action)" }}
                onClick={() => setMerge(false)}
              >
                New list
              </button>
              <button
                id="repeat-mode-merge"
                className="tap flex-1 rounded-xl px-4 py-2 text-label font-medium disabled:opacity-45"
                type="button"
                aria-pressed={merge}
                disabled={lists.length === 0}
                style={{ background: merge ? "var(--color-green-fill)" : "var(--color-dialog-button)", color: merge ? "var(--color-on-action)" : "var(--color-ink)" }}
                onClick={() => setMerge(true)}
              >
                Merge into list
              </button>
            </div>

            {merge && (
              <>
                <label className="mb-1.5 block px-1 text-label font-medium text-muted" htmlFor="repeat-target-list">Merge into</label>
                <select
                  id="repeat-target-list"
                  className="select-field mb-3 w-full"
                  value={targetListId}
                  onChange={(event) => setTargetListId(event.currentTarget.value)}
                >
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>{list.name}</option>
                  ))}
                </select>
              </>
            )}

            <button
              id="repeat-trip-confirm"
              className="tap block w-full rounded-xl bg-green-fill px-4 py-2 text-body font-semibold text-on-action disabled:opacity-45"
              type="button"
              disabled={selectedIndexes.length === 0}
              onClick={confirm}
            >
              {merge ? "Merge trip" : "Repeat trip"}
            </button>
          </div>
        ) : (
          <>
            <p className="mb-3 mt-0 px-1 text-label text-muted">Pick a receipt, choose which items to include, then repeat them as a new list or merge them into an existing one.</p>
            {receipts.length === 0 ? (
              <p className="empty-state">No receipts yet.</p>
            ) : (
              <>
                <div className="mb-3 px-1">
                  <SearchField id="repeat-trip-search" label="Search receipts" placeholder="Search receipts" value={query} onChange={setQuery} />
                </div>
                {visibleReceipts.length === 0 ? (
                  <div className="empty-state">
                    <p className="m-0">No receipts match your search.</p>
                    <button id="repeat-trip-clear-search" className="text-link mt-2" type="button" onClick={() => setQuery("")}>Clear search</button>
                  </div>
                ) : (
                  <ul id="repeat-trip-list" className="m-0 list-none overflow-hidden rounded-2xl bg-[var(--color-track)] p-0">
                    {visibleReceipts.map((receipt) => (
                      <li key={receipt.id}>
                        <button id={`repeat-receipt-${receipt.id}`} className="settings-row tap flex w-full items-center justify-between gap-3 border-b border-[var(--color-line-soft)] bg-transparent px-4 py-3 text-left text-body text-ink last:border-b-0" type="button" onClick={() => chooseReceipt(receipt)}>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{receipt.storeName ?? receipt.listName ?? "Shopping trip"}</span>
                            <span className="block text-label text-muted">{formatShortDate(receipt.finishedAt)} · {itemCountLabel(receipt.lines.length)}</span>
                          </span>
                          <strong className="num shrink-0 text-label font-medium text-green">{makeMoney(receipt.currency).format(receipt.total)}</strong>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
        <button id="repeat-trip-close" className="tap mt-2 block w-full rounded-xl bg-transparent px-4 text-label font-medium text-muted" type="button" onClick={onClose}>Cancel</button>
      </div>
    </dialog>
  );
}
