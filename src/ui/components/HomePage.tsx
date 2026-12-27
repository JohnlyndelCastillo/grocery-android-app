import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { continueList, listSummary, monthSpending, recentReceipts } from "../../domain/selectors";
import { localMonthKey } from "../../domain/dates";
import type { GroceryList } from "../hooks/useGroceryList";
import { formatMonthLabel, formatShortDate, formatToday, itemCountLabel, makeMoney, tripCountLabel } from "../format";

function getGreeting(hour = new Date().getHours()): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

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
  const summary = list ? listSummary(list, app.currency) : null;
  const monthlyTarget = app.monthlyBudgetTarget;
  const monthlyPercent = monthlyTarget !== null && monthlyTarget > 0 ? Math.min(100, Math.round((spending.total / monthlyTarget) * 100)) : null;
  const monthlyRemaining = monthlyTarget !== null ? monthlyTarget - spending.total : null;
  const recent = recentReceipts(app.state, 3);
  const hasLists = app.lists.length > 0;
  const activeLists = app.lists.filter((entry) => entry.archivedAt === null);
  const neededTotal = activeLists.reduce(
    (sum, entry) => sum + entry.items.filter((item) => !item.checked).length,
    0,
  );
  const welcomeSubtitle = activeLists.length > 0
    ? `${activeLists.length} active ${activeLists.length === 1 ? "list" : "lists"} · ${neededTotal} ${neededTotal === 1 ? "item" : "items"} left`
    : "Ready for your next trip";

  return (
    <div id="home-page" className="page home-page">
      <main id="screen-scroll" className="page-scroll">
        <p className="eyebrow">{formatToday()}</p>
        <h1 className="page-heading home-greeting">{getGreeting()}</h1>
        <p className="home-greeting-sub">{welcomeSubtitle}</p>

        <button
          id="home-monthly-summary"
          className="home-spending-card mt-4"
          type="button"
          aria-label={`${monthLabel} spending summary${monthlyTarget !== null ? `. ${app.money.format(spending.total)} of ${app.money.format(monthlyTarget)} monthly target` : ""}. Open history`}
          onClick={onOpenHistory}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="eyebrow budget-eyebrow">Spent this month</span>
            <span className="budget-edit inline-flex items-center gap-0.5">
              {monthLabel}
              <ChevronRight className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
            </span>
          </span>
          <span id="home-month-spending" className="budget-amount num block">{app.money.format(spending.total)}</span>
          <span className="monthly-spend-caption block">{spending.tripCount > 0 ? `${tripCountLabel(spending.tripCount)} completed` : "No completed trips this month yet."}</span>
          {monthlyTarget !== null && monthlyPercent !== null && monthlyRemaining !== null && (
            <>
              <span className="progress monthly-target-progress block" role="progressbar" aria-label="Progress toward monthly spending target" aria-valuenow={monthlyPercent} aria-valuemin={0} aria-valuemax={100}>
                <i className="block" style={{ width: `${monthlyPercent}%` }} />
              </span>
              <span id="monthly-target-text" className="monthly-spend-caption num block">
                {app.money.format(spending.total)} of {app.money.format(monthlyTarget)} monthly target ·{" "}
                {monthlyRemaining >= 0 ? `${app.money.format(monthlyRemaining)} left` : `${app.money.format(-monthlyRemaining)} over`}
              </span>
            </>
          )}
        </button>
        {spending.otherCurrencyReceipts > 0 && (
          <p className="mt-2 px-1 text-label text-muted" role="note">
            {spending.otherCurrencyReceipts} {spending.otherCurrencyReceipts === 1 ? "receipt is" : "receipts are"} in another currency and not counted.
          </p>
        )}

        {!hasLists ? (
          <section className="card empty-home mt-4" aria-label="Get started">
            <p className="m-0 text-[0.875rem] font-medium text-ink">No lists yet</p>
            <p className="mb-3 mt-1 text-[0.75rem] text-muted">Create a list to start planning your next trip.</p>
            <button id="home-create-first-list" className="new-list" type="button" onClick={onNewList}>
              <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
              Create your first list
            </button>
          </section>
        ) : list && summary ? (
          <section className="card active-list mt-4" aria-label="Current shopping list">
            <p className="eyebrow active-list-label">{list.pinned ? "Pinned list" : summary.doneCount > 0 ? "Shopping in progress" : "Shopping list"}</p>
            <h2 className="active-list-title">{list.name}</h2>
            <p className="active-list-meta">
              {app.stores.find((store) => store.id === list.storeId)?.name ?? "No store"} · {summary.doneCount} of {summary.itemCount} in cart{list.pinned ? " · Pinned" : ""}
            </p>
            <span className="progress mt-3 block" role="progressbar" aria-label="Current list progress" aria-valuenow={Math.round(summary.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <i className="block" style={{ width: `${summary.progress * 100}%` }} />
            </span>
            <button className="continue-shopping" type="button" onClick={() => onOpenList(list.id)}>
              {summary.doneCount > 0 ? "Continue shopping" : summary.itemCount > 0 ? "Start shopping" : "Open list"}
              <ArrowRight className="size-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </section>
        ) : (
          <section className="card empty-home mt-4" aria-label="Current shopping list">
            <p className="m-0 text-body font-medium text-ink">No active lists</p>
            <p className="mb-0 mt-1 text-label text-muted">Create a list or restore an archived one from Lists.</p>
          </section>
        )}

        {(hasLists || recent.length > 0) && (
          <div className={`quick-actions ${hasLists ? "" : "mt-3"}`}>
            {hasLists && (
              <button id="home-new-list" className="quick-action primary" type="button" onClick={onNewList}>
                <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
                New list
              </button>
            )}
            {recent.length > 0 && <button id="home-repeat-trip" className="quick-action" type="button" onClick={onRepeatTrip}>Repeat a trip</button>}
          </div>
        )}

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
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="receipt-price num">{makeMoney(receipt.currency).format(receipt.total)}</span>
                    <ChevronRight className="size-4 text-muted" strokeWidth={2} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
