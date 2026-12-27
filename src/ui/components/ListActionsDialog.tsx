import { useEffect, useRef } from "react";
import type { ShoppingList } from "../../domain/types";

interface ListActionsDialogProps {
  open: boolean;
  list: ShoppingList | null;
  onClose(): void;
  onEdit(): void;
  onTogglePin(): void;
  onDuplicate(): void;
  onArchive(): void;
  onRestore(): void;
  onDelete(): void;
}

export function ListActionsDialog({ open, list, onClose, onEdit, onTogglePin, onDuplicate, onArchive, onRestore, onDelete }: ListActionsDialogProps) {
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

  const archived = list?.archivedAt !== null && list?.archivedAt !== undefined;
  const row = "list-action-row tap";

  return (
    <dialog
      ref={dialogRef}
      id="list-actions-dialog"
      className="sheet-dialog"
      aria-labelledby="list-actions-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="list-actions-sheet">
        <div className="list-actions-card">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-sheet-handle)]" aria-hidden="true" />
          <h2 id="list-actions-title" className="m-0 px-1 pb-3 text-sheet font-semibold">{list?.name ?? "List options"}</h2>
          <div className="list-actions-group">
            <button id="list-action-edit" className={row} type="button" onClick={onEdit}>Edit list</button>
            <button id="list-action-pin" className={row} type="button" onClick={onTogglePin}>{list?.pinned ? "Unpin list" : "Pin list"}</button>
            <button id="list-action-duplicate" className={row} type="button" onClick={onDuplicate}>Duplicate list</button>
            {archived ? (
              <button id="list-action-restore" className={row} type="button" onClick={onRestore}>Restore list</button>
            ) : (
              <button id="list-action-archive" className={row} type="button" onClick={onArchive}>Archive list</button>
            )}
          </div>
          <button id="list-action-delete" className={`${row} list-action-delete`} type="button" onClick={onDelete}>Delete list</button>
        </div>
        <button id="list-actions-close" className="list-action-cancel tap" type="button" onClick={onClose}>Cancel</button>
      </div>
    </dialog>
  );
}
