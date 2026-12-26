import type { UndoAction } from "../types";

interface UndoBannerProps {
  undo: UndoAction | null;
  onUndo(): void;
}

export function UndoBanner({ undo, onUndo }: UndoBannerProps) {
  return (
    <div id="undo-banner" className="undo-banner fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] left-4 right-4 z-[25] mx-auto flex max-w-[584px] items-center justify-between rounded-full bg-[var(--color-toast)]/95 px-5 py-3 text-white shadow-[0_10px_28px_var(--color-black-20)] backdrop-blur-md" role="status" aria-live="polite" hidden={!undo}>
      <span id="undo-message">{undo?.message ?? "Item deleted."}</span>
      <button className="rounded-lg bg-transparent px-[10px] py-[6px] font-bold text-[var(--color-action-accent)]" id="undo-delete" type="button" onClick={onUndo}>Undo</button>
    </div>
  );
}
