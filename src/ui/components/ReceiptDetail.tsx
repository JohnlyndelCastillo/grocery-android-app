import { budgetStatus } from "../../domain/budget";
import { previousPriceSighting } from "../../domain/selectors";
import { lineTotal, roundForCurrency } from "../../domain/totals";
import type { Receipt } from "../../domain/types";
import { formatReceiptDate, formatShortDate, makeMoney } from "../format";

interface ReceiptDetailProps {
  receipt: Receipt | null;
  /** All receipts, used to show the previous price paid for each line. */
  receipts?: Receipt[];
  onDelete(): void;
  onRepeat?(): void;
  onEdit?(): void;
  onShare?(): void;
}

// A saved trip, top to bottom: when, the total, each line, how it compared with its budget, and Delete.
// It is a snapshot, so it uses the currency the trip was made in, not the one selected now.
export function ReceiptDetail({ receipt, receipts = [], onDelete, onRepeat, onEdit, onShare }: ReceiptDetailProps) {
  if (!receipt) return null;
  const money = makeMoney(receipt.currency);
  const status = budgetStatus(receipt.total, receipt.budget, receipt.currency);
  const hasTripBudget = receipt.budgetScope === "trip";
  const over = status.state === "over";
  const savedRemaining = receipt.remainingBudgetAtTime;
  const hasSavedRemaining = typeof savedRemaining === "number";
  const remainingAmount = hasSavedRemaining ? Math.abs(roundForCurrency(savedRemaining, receipt.currency)) : status.state === "none" ? 0 : status.amount;
  const remainingOver = hasSavedRemaining ? savedRemaining < 0 : over;

  return (
    <div id="receipt-detail" className="pt-1">
      <p id="receipt-date" className="m-0 text-label text-muted">{formatReceiptDate(receipt.finishedAt)}</p>
      <p id="receipt-context" className="m-0 mt-0.5 text-[0.8125rem] font-medium text-ink">{receipt.storeName ?? receipt.listName ?? "Shopping trip"}</p>
      {receipt.note && <p id="receipt-note" className="m-0 mt-0.5 text-label text-muted">{receipt.note}</p>}

      <section className="receipt-total-card mt-4" aria-label="Receipt total">
        <span className="summary-label">Total</span>
        <strong id="receipt-total" className="num block text-total font-medium text-green">{money.format(receipt.total)}</strong>
      </section>

      <div className="mb-2 mt-6 flex items-baseline justify-between gap-3 px-1 text-label font-medium text-muted" aria-hidden="true">
        <span>Items</span>
        <span>Line total</span>
      </div>
      <ul className="receipt-lines" aria-label="Items">
        {receipt.lines.map((line, index) => {
          const previous = previousPriceSighting(receipts, receipt, line.name);
          return (
            <li key={index} className="receipt-line">
              <span className="min-w-0">
                <span className="block text-[0.9375rem] font-medium [overflow-wrap:anywhere]">{line.name}</span>
                <span className="num block text-label text-muted">
                  {line.qty}{line.unit ? ` ${line.unit}` : ""} × {money.format(line.price)}
                  {line.category ? ` · ${line.category}` : ""}
                  {line.note ? ` · ${line.note}` : ""}
                </span>
                {previous && (
                  <span className="num block text-label text-muted">
                    Last paid {money.format(previous.price)} · {formatShortDate(previous.finishedAt)}
                    {previous.price !== line.price ? ` · ${line.price > previous.price ? "price up" : "price down"}` : ""}
                  </span>
                )}
              </span>
              <span className="num shrink-0 whitespace-nowrap pt-0.5 text-body font-medium">{money.format(lineTotal({ ...line, id: "", checked: true }, receipt.currency))}</span>
            </li>
          );
        })}
      </ul>

      {receipt.budget !== null && (
        <section id="receipt-budget" className="receipt-budget" aria-label={hasTripBudget ? "Trip budget" : "Daily budget"}>
          <div className="flex items-baseline justify-between gap-3 py-1 text-body">
            <span>{hasTripBudget ? "Trip budget" : "Daily budget"}</span>
            <span className="num font-medium text-ink">{money.format(receipt.budget)}</span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-1 text-body">
            <span>{remainingOver ? "Over by" : hasTripBudget ? "Left after this trip" : "Left for that day"}</span>
            <span className={`num font-medium ${remainingOver ? "text-[var(--color-danger)]" : "text-green"}`}>{money.format(remainingAmount)}</span>
          </div>
        </section>
      )}

      {(onEdit || onShare) && (
        <div className="receipt-actions">
          {onEdit && (
            <button id="edit-receipt" className="receipt-secondary tap" type="button" onClick={onEdit}>Edit receipt</button>
          )}
          {onShare && (
            <button id="share-receipt" className="receipt-secondary tap" type="button" onClick={onShare}>Share receipt</button>
          )}
        </div>
      )}
      {onRepeat && (
        <button id="repeat-trip" className="repeat-trip tap" type="button" onClick={onRepeat}>Repeat trip</button>
      )}
      <button id="delete-receipt" className="delete-receipt tap" type="button" onClick={onDelete}>Delete receipt</button>
    </div>
  );
}
