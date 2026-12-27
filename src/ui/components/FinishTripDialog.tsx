import { useEffect, useRef } from "react";

interface FinishTripDialogProps {
  open: boolean;
  message: string;
  onCancel(): void;
  onConfirm(): void;
}

// Confirmation before a trip is finished and its cart reset, so an accidental tap
// can't save a premature receipt. Like DeleteDialog, Cancel comes first in the DOM
// and gets the initial focus; the confirm action is never focused for you.
export function FinishTripDialog({ open, message, onCancel, onConfirm }: FinishTripDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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
      id="finish-trip-dialog"
      className="m-auto w-[min(calc(100%-32px),340px)] overflow-hidden rounded-2xl border-0 bg-[var(--color-surface)] p-0 text-ink"
      aria-labelledby="finish-trip-dialog-title"
      aria-describedby="finish-trip-confirm-message"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="pt-6 text-center">
        <h2 id="finish-trip-dialog-title" className="m-0 px-5 text-sheet font-semibold tracking-[-0.01em]">Finish this trip?</h2>
        <p id="finish-trip-confirm-message" className="mb-5 mt-1.5 px-5 text-[0.875rem] leading-[1.35] text-muted">{message}</p>
        <div className="grid grid-cols-2 border-t border-[var(--color-line)]">
          <button id="finish-trip-cancel" className="tap rounded-none border-r border-[var(--color-line)] bg-transparent px-3 text-body font-medium text-green" type="button" onClick={onCancel}>Cancel</button>
          <button id="finish-trip-confirm" className="tap rounded-none bg-transparent px-3 text-body font-semibold text-green" type="button" onClick={onConfirm}>Finish trip</button>
        </div>
      </div>
    </dialog>
  );
}
