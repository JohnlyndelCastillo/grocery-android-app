import { useEffect, useRef } from "react";
import type { BackupPreferences, BackupSummary } from "../../domain/backup";

interface ImportBackupDialogProps {
  open: boolean;
  summary: BackupSummary | null;
  preferences: BackupPreferences;
  exportedAt: string | null;
  onCancel(): void;
  onMerge(): void;
  onReplace(): void;
}

const plural = (count: number, noun: string) => `${count} ${count === 1 ? noun : `${noun}s`}`;

export function ImportBackupDialog({ open, summary, preferences, exportedAt, onCancel, onMerge, onReplace }: ImportBackupDialogProps) {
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

  const exportedLabel = exportedAt && !Number.isNaN(new Date(exportedAt).getTime())
    ? new Date(exportedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <dialog
      ref={dialogRef}
      id="import-backup-dialog"
      className="m-auto w-[min(calc(100%-32px),360px)] overflow-hidden rounded-2xl border-0 bg-[var(--color-surface)] p-0 text-ink"
      aria-labelledby="import-backup-title"
      aria-describedby="import-backup-summary"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onCancel();
      }}
    >
      <div className="px-5 pt-6">
        <h2 id="import-backup-title" className="m-0 text-center text-sheet font-semibold tracking-[-0.01em]">Import backup</h2>
        {summary && (
          <div id="import-backup-summary" className="mb-5 mt-3 space-y-1.5 text-body text-muted">
            {exportedLabel && <p className="m-0 text-center text-label">Exported {exportedLabel}</p>}
            <p className="m-0 flex justify-between">
              <span>Lists</span>
              <span className="num text-ink">{plural(summary.lists, "list")} ({summary.newLists} new)</span>
            </p>
            <p className="m-0 flex justify-between">
              <span>Stores</span>
              <span className="num text-ink">{plural(summary.stores, "store")} ({summary.newStores} new)</span>
            </p>
            <p className="m-0 flex justify-between">
              <span>Receipts</span>
              <span className="num text-ink">{plural(summary.receipts, "receipt")} ({summary.newReceipts} new)</span>
            </p>
            {summary.hasPreferences && (
              <p className="m-0 flex justify-between">
                <span>Preferences</span>
                <span className="text-ink">
                  {[preferences.currency, preferences.theme].filter(Boolean).join(" · ")}
                </span>
              </p>
            )}
            <p className="m-0 pt-2 text-label text-muted">
              Merge keeps existing items and adds new ones. Replace swaps all current data with this backup.
            </p>
          </div>
        )}
      </div>
      <div className="flex flex-col border-t border-[var(--color-line)]">
        <div className="grid grid-cols-2 border-b border-[var(--color-line)]">
          <button
            id="confirm-import-merge"
            className="tap rounded-none border-r border-[var(--color-line)] bg-transparent px-3 text-body font-semibold text-green"
            type="button"
            onClick={onMerge}
          >
            Merge
          </button>
          <button
            id="confirm-import-replace"
            className="tap rounded-none bg-transparent px-3 text-body font-semibold text-[var(--color-danger)]"
            type="button"
            onClick={onReplace}
          >
            Replace
          </button>
        </div>
        <button
          id="cancel-import-backup"
          className="tap rounded-none bg-transparent px-3 text-body font-medium text-muted"
          type="button"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}
