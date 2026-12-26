import { useEffect, useRef } from "react";

interface DeleteDialogProps {
  open: boolean;
  message: string;
  /** Defaults match the item-delete wording. */
  title?: string;
  confirmLabel?: string;
  /** Keeps element ids unique when a second dialog is on the page. */
  idPrefix?: string;
  onCancel(): void;
  onConfirm(): void;
}

// A flat confirmation: Surface card, no shadow or blur (the scrim is flat too). Cancel comes first in the
// DOM, so it gets the initial focus. The destructive action is never focused for you.
export function DeleteDialog({ open, message, title = "Delete selected items?", confirmLabel = "Delete items", idPrefix = "", onCancel, onConfirm }: DeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // `open` is the single source of truth; this keeps the native <dialog> in step with it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      id={`${idPrefix}confirm-delete-dialog`}
      className="m-auto w-[min(calc(100%-32px),340px)] overflow-hidden rounded-2xl border-0 bg-[var(--color-surface)] p-0 text-ink"
      aria-labelledby={`${idPrefix}delete-dialog-title`}
      aria-describedby={`${idPrefix}delete-confirm-message`}
      onCancel={(event) => {
        // Esc: let state close the dialog instead of the browser, so the two can't disagree.
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="pt-6 text-center">
        <h2 id={`${idPrefix}delete-dialog-title`} className="m-0 px-5 text-sheet font-semibold tracking-[-0.01em]">{title}</h2>
        <p id={`${idPrefix}delete-confirm-message`} className="mb-5 mt-1.5 px-5 text-[0.875rem] leading-[1.35] text-muted">{message}</p>
        <div className="grid grid-cols-2 border-t border-[var(--color-line)]">
          <button id={`${idPrefix}cancel-delete`} className="tap rounded-none border-r border-[var(--color-line)] bg-transparent px-3 text-body font-medium text-green" type="button" onClick={onCancel}>Cancel</button>
          <button id={`${idPrefix}confirm-delete`} className="tap rounded-none bg-transparent px-3 text-body font-semibold text-[var(--color-danger)]" type="button" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
