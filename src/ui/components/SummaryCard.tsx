import type { BudgetStatus } from "../../domain/budget";
import type { Money } from "../format";

interface SummaryCardProps {
  cartTotal: string;
  plannedTotal: string;
  /** Budget for the current shopping trip, or null when none is set. */
  tripBudget: number | null;
  /** Cart-vs-budget status. */
  status: BudgetStatus;
  /** Planned-total-vs-budget status, so overspending is visible before anything reaches the cart. */
  plannedStatus: BudgetStatus;
  money: Money;
  onOpenBudget(): void;
}

// The list's outlined totals card, followed by quiet budget chips. The whole budget row opens the sheet.
export function SummaryCard({ cartTotal, plannedTotal, tripBudget, status, plannedStatus, money, onOpenBudget }: SummaryCardProps) {
  const over = status.state === "over";
  const remaining =
    tripBudget === null ? "Set budget" : over ? `${money.format(status.amount)} over` : `${money.format(status.amount)} left`;
  const plannedOver = plannedStatus.state === "over";
  const plannedText =
    tripBudget === null
      ? "Planned vs budget: no budget set"
      : plannedStatus.state === "exact"
        ? "Planned vs budget: right at budget"
        : `${money.format(plannedStatus.amount)} ${plannedOver ? "over" : "left"} (planned)`;

  return (
    <section id="list-summary" className="summary-card" aria-label="List totals">
      <div className="totals flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div id="cart-card" className="total-card min-w-0" aria-label={`In your cart ${cartTotal}${over ? ", over this trip's budget" : ""}`}>
          <span className="summary-label">In your cart</span>
          <strong className="num block text-total font-medium text-green">{cartTotal}</strong>
        </div>
        <div className="total-card ml-auto min-w-0 text-right">
          <span className="summary-label">Planned total</span>
          <strong className="num block text-[1.125rem]/[1.3] font-medium text-ink">{plannedTotal}</strong>
        </div>
      </div>

      <button
        id="budget-row"
        className="budget-inline flex flex-wrap"
        type="button"
        onClick={onOpenBudget}
        aria-label="Edit this trip's budget"
      >
        <span id="budget-chip" className="budget-chip">Trip budget · <strong className="num font-medium">{tripBudget === null ? "Not set" : money.format(tripBudget)}</strong></span>
        <span id="budget-status" className={`remaining-chip ml-auto ${tripBudget === null ? "is-quiet" : over ? "is-over" : ""}`}>{remaining}</span>
      </button>
      <p id="planned-budget-status" className={`planned-budget-row num ${plannedOver ? "is-over" : ""}`} aria-label={`Planned total against this trip's budget: ${plannedText}`}>
        {plannedText}
      </p>
    </section>
  );
}
