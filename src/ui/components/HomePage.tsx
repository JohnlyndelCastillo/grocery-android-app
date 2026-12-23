import { continueList, listSummary, monthSpending, recentReceipts } from "../../domain/selectors";
import { localMonthKey } from "../../domain/dates";
import type { GroceryList } from "../hooks/useGroceryList";
import { formatMonthLabel, formatShortDate, formatToday, itemCountLabel, makeMoney, tripCountLabel } from "../format";

interface HomePageProps {
  app: GroceryList;
  onOpenList(listId: string): void;
  onOpenHistory(): void;
  onOpenReceipt(receiptId: string): void;
  onNewList(): void;
  onRepeatTrip(): void;
}

export function HomePage({ app, onOpenList, onOpenHistory, onOpenReceipt, onNewList, onRepeatTrip }: HomePageProps) {
  const currentMonth = localMonthKey();
  const spending = monthSpending(app.receipts, app.currency);
  const monthLabel = formatMonthLabel(currentMonth);
  const list = continueList(app.state);
  const summary = list ? listSummary(list) : null;
  const recent = recentReceipts(app.state, 3);
  const hasLists = app.lists.length > 0;

  return (
    <div id="home-page" className="page home-page">
      <main id="screen-scroll" className="page-scroll">
        <p className="eyebrow">{formatToday()}</p>
        <h1 className="page-heading">Overview</h1>

        <section id="home-monthly-summary" className="home-spending-card mt-4" aria-label={`${monthLabel} spending summary`}>
          <span className="flex items-center justify-between gap-3">
            <span className="eyebrow budget-eyebrow">Spent this month</span>
            <span className="budget-edit">{monthLabel}</span>
          </span>
          <span id="home-month-spending" className="budget-amount num block">{app.money.format(spending.total)}</span>
          <span className="monthly-spend-caption block">{spending.tripCount > 0 ? `${tripCountLabel(spending.tripCount)} completed` : "No completed trips this month yet."}</span>
        </section>
        {spending.otherCurrencyReceipts > 0 && (
          <p className="mt-2 px-1 text-[0.6875rem] text-muted" role="note">
            {spending.otherCurrencyReceipts} {spending.otherCurrencyReceipts === 1 ? "receipt is" : "receipts are"} in another currency and not counted.
          </p>
        )}

        {!hasLists ? (
          <section className="card empty-home mt-4" aria-label="Get started">
            <p className="m-0 text-[0.875rem] font-medium text-ink">No lists yet</p>
            <p className="mb-3 mt-1 text-[0.75rem] text-muted">Create a list to start planning your next trip.</p>
            <button id="home-create-first-list" className="new-list" type="button" onClick={onNewList}>+ Create your first list</button>
          </section>
        ) : list && summary ? (
          <section className="card active-list mt-4" aria-label="Current shopping list">
            <div className="flex items-center justify-between gap-3">
              <button className="min-w-0 flex-1 text-left" type="button" onClick={() => onOpenList(list.id)}>
                <span className="block truncate text-[0.875rem] font-medium text-ink">{list.name}</span>
                <span className="mt-0.5 block truncate text-[0.6875rem] text-muted">
                  {app.stores.find((store) => store.id === list.storeId)?.name ?? "No store"} · {summary.doneCount} of {summary.itemCount} in cart
                </span>
              </button>
              <button className="pill-action" type="button" onClick={() => onOpenList(list.id)}>{summary.doneCount > 0 ? "Continue" : "Open"}</button>
            </div>
            <span className="progress mt-3 block" role="progressbar" aria-label="Current list progress" aria-valuenow={Math.round(summary.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <i className="block" style={{ width: `${summary.progress * 100}%` }} />
            </span>
          </section>
        ) : null}

        <div className={`quick-actions ${hasLists ? "" : "mt-3"}`}>
          {hasLists && <button id="home-new-list" className="quick-action primary" type="button" onClick={onNewList}>+ New list</button>}
          {recent.length > 0 && <button id="home-repeat-trip" className="quick-action" type="button" onClick={onRepeatTrip}>Repeat a trip</button>}
        </div>

        {recent.length > 0 && (
          <>
            <div className="section-head">
              <h2>Recent receipts</h2>
              <button id="home-see-all-receipts" className="text-link" type="button" onClick={onOpenHistory}>See all</button>
            </div>
            <div id="home-recent-receipts" className="card receipt-list">
              {recent.map((receipt) => (
                <button key={receipt.id} className="receipt-row" type="button" onClick={() => onOpenReceipt(receipt.id)}>
                  <span className="min-w-0 text-left">
                    <span className="receipt-store block truncate">{receipt.storeName ?? receipt.listName ?? "Shopping trip"}</span>
                    <span className="receipt-date block">{formatShortDate(receipt.finishedAt)} · {itemCountLabel(receipt.lines.length)}</span>
                  </span>
                  <span className="receipt-price num">{makeMoney(receipt.currency).format(receipt.total)}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
