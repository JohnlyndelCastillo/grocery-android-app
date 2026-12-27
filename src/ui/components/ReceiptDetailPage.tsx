import { ChevronLeft } from "lucide-react";
import type { Receipt } from "../../domain/types";
import { ReceiptDetail } from "./ReceiptDetail";

interface ReceiptDetailPageProps {
  receipt: Receipt;
  receipts: Receipt[];
  onBack(): void;
  onDelete(): void;
  onRepeatTrip(): void;
  onEdit(): void;
  onShare(): void;
}

export function ReceiptDetailPage({ receipt, receipts, onBack, onDelete, onRepeatTrip, onEdit, onShare }: ReceiptDetailPageProps) {
  return (
    <div id="receipt-detail-page" className="page flex flex-col">
      <header className="list-header">
        <div className="flex min-w-0 items-center gap-2">
          <button id="back-to-history" className="icon-button" type="button" aria-label="Back to history" onClick={onBack}>
            <ChevronLeft className="size-[1.125rem]" strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 id="receipt-page-title" className="detail-title">Receipt</h1>
        </div>
      </header>
      <main id="screen-scroll" className="page-scroll min-h-0 flex-1">
        <ReceiptDetail receipt={receipt} receipts={receipts} onDelete={onDelete} onRepeat={onRepeatTrip} onEdit={onEdit} onShare={onShare} />
      </main>
    </div>
  );
}
