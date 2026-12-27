import { useMemo, useState } from "react";
import { ChevronDown, ReceiptText } from "lucide-react";
import { localMonthKey } from "../../domain/dates";
import { filterReceipts, receiptsByStore, type ReceiptView } from "../../domain/search";
import { monthSpending, monthlySpendingSeries, receiptsByMonth, type MonthInsight } from "../../domain/selectors";
import type { Money } from "../format";
import type { GroceryList } from "../hooks/useGroceryList";
import { formatMonthLabel, formatShortDate, itemCountLabel, makeMoney, tripCountLabel } from "../format";
import { SearchFilters } from "./SearchFilters";

/** Column chart of the last six months: value labels only on the compared months (current + previous). */
function SpendingChart({ series, money }: { series: MonthInsight[]; money: Money }) {
  const maxTotal = Math.max(...series.map((entry) => entry.total), 1);
  return (
    <div role="img" aria-label="Spending by month for the last six months">
      <div className="spending-chart" aria-hidden="true">
        {series.map((entry, index) => {
          const isCurrent = index === series.length - 1;
          const isPrevious = index === series.length - 2;
          return (
            <div key={entry.month} className="chart-col">
              <span className={`chart-col-value num${isCurrent ? " chart-col-value-current" : ""}`}>
                {isCurrent || isPrevious ? money.format(entry.total) : "\u00a0"}
              </span>
              <div className="chart-col-bar-area">
                <div
                  className={`chart-col-bar${isCurrent ? " chart-col-current" : isPrevious ? " chart-col-previous" : ""}`}
                  style={{ height: `${Math.round((entry.total / maxTotal) * 100)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="chart-months" aria-hidden="true">
        {series.map((entry, index) => (
          <span key={entry.month} className={index === series.length - 1 ? "chart-month-current" : undefined}>
            {new Date(`${entry.month}-15T12:00:00`).toLocaleDateString(undefined, { month: "short" })}
          </span>
        ))}
      </div>
    </div>
  );
}


interface HistoryPageProps {
  app: GroceryList;
  onOpenReceipt(receiptId: string): void;
  onStartList(): void;
}

const COLLAPSE_MONTHS_THRESHOLD = 20;

export function HistoryPage({ app, onOpenReceipt, onStartList }: HistoryPageProps) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ReceiptView>("all");
  const [toggledMonths, setToggledMonths] = useState<Map<string, boolean>>(() => new Map());
  const filteredReceipts = useMemo(() => filterReceipts(app.receipts, query, view), [app.receipts, query, view]);
  const groups = useMemo(
    () =>
      view === "by-store"
        ? receiptsByStore(filteredReceipts).map((group) => ({ key: group.key, label: group.name, receipts: group.receipts }))
        : receiptsByMonth(filteredReceipts).map((month) => ({ key: month.key, label: formatMonthLabel(month.key), receipts: month.receipts })),
    [filteredReceipts, view],
  );
  const currentMonth = localMonthKey();
  const spending = useMemo(() => monthSpending(app.receipts, app.currency), [app.receipts, app.currency]);
  const series = useMemo(() => monthlySpendingSeries(app.receipts, app.currency), [app.receipts, app.currency]);
  const money = useMemo(() => makeMoney(app.currency), [app.currency]);
  const collapseOlderByDefault = view !== "by-store" && query.trim().length === 0 && filteredReceipts.length >= COLLAPSE_MONTHS_THRESHOLD;

  function isGroupExpanded(key: string, index: number): boolean {
    if (view === "by-store" || query.trim().length > 0) return true;
    const override = toggledMonths.get(key);
    if (override !== undefined) return override;
    return !collapseOlderByDefault || index === 0;
  }

  function toggleGroup(key: string, currentlyExpanded: boolean): void {
    setToggledMonths((current) => {
      const next = new Map(current);
      next.set(key, !currentlyExpanded);
      return next;
    });
  }

  return (
    <div id="history-page" className="page">
      <main id="screen-scroll" className="page-scroll">
        <h1 className="page-heading">History</h1>

        <SearchFilters
          id="history-search-controls"
          label="Search history"
          placeholder="Search receipts"
          filters={[{ value: "all", label: "All trips" }, { value: "this-month", label: "This month" }, { value: "by-store", label: "By store" }]}
          query={query}
          activeFilter={view}
          onQueryChange={setQuery}
          onFilterChange={(value) => setView(value as ReceiptView)}
        />

        {app.receipts.length === 0 ? (
          <section className="card empty-history mt-5" aria-label="No receipts">
            <p id="receipts-empty" className="m-0 text-[0.875rem] font-medium text-ink">No receipts yet.</p>
            <p className="mb-3 mt-1 text-[0.75rem] text-muted">Finish a trip and its receipt will appear here.</p>
            <button className="new-list" type="button" onClick={onStartList}>Go to your lists</button>
          </section>
        ) : (
          <>
            <section className="card history-summary" aria-label={`${formatMonthLabel(currentMonth)} spending`}>
              <div className="eyebrow">{formatMonthLabel(currentMonth)} spending</div>
              <div className="history-number num">{money.format(spending.total)}</div>
              <div className="history-foot">
                {tripCountLabel(spending.tripCount)}{spending.stores.length > 0 ? ` · ${spending.stores.slice(0, 2).join(", ")}` : ""}
                {spending.otherCurrencyReceipts > 0 ? ` · ${spending.otherCurrencyReceipts} in another currency not counted` : ""}
              </div>
            </section>

            <section id="spending-insights" className="card insights-card" aria-label="Spending insights">
              <div className="eyebrow">Spending trend</div>
              {app.spendingInsights.previous.total === 0 && app.spendingInsights.current.total === 0 ? (
                <p className="m-0 mt-1 text-body text-muted">No spending in the last two months yet.</p>
              ) : (
                <>
                  <SpendingChart series={series} money={money} />
                  <div className="insight-row">
                    <span>{app.spendingInsights.previous.total === 0 ? "No spending last month" : `vs. ${formatMonthLabel(app.spendingInsights.previous.month)}`}</span>
                    <span className="num font-medium text-ink">
                      {app.spendingInsights.changePercent !== null
                        ? `${app.spendingInsights.changeAmount >= 0 ? "+" : "−"}${Math.abs(app.spendingInsights.changePercent)}%`
                        : "—"}
                    </span>
                  </div>
                  <div className="insight-row">
                    <span>Average trip this month</span>
                    <span className="num font-medium text-ink">{app.spendingInsights.current.tripCount > 0 ? money.format(app.spendingInsights.current.averageTripCost) : "—"}</span>
                  </div>
                  {app.spendingInsights.byStore.length > 0 && (
                    <div id="spending-by-store" className="mt-3">
                      <p className="m-0 mb-1 text-label font-semibold text-muted">By store this month</p>
                      {app.spendingInsights.byStore.map((store) => (
                        <div key={store.name} className="insight-store">
                          <div className="insight-row">
                            <span className="min-w-0 truncate">{store.name} · {tripCountLabel(store.tripCount)}</span>
                            <span className="num font-medium text-ink">{money.format(store.total)}</span>
                          </div>
                          {app.spendingInsights.byStore.length > 1 && (
                            <div className="chart-track chart-track-store" aria-hidden="true">
                              <span className="chart-bar chart-bar-current" style={{ width: `${Math.round((store.total / Math.max(app.spendingInsights.byStore[0]?.total ?? 1, 1)) * 100)}%` }} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {app.priceChanges.length > 0 && (
                    <div id="price-changes" className="mt-3">
                      <p className="m-0 mb-1 text-label font-semibold text-muted">Price changes</p>
                      {app.priceChanges.slice(0, 5).map((change) => (
                        <div key={change.name} className="insight-row">
                          <span className="min-w-0 flex-1 truncate">
                            {change.name} <span className="text-label text-muted">· {formatShortDate(change.finishedAt)}</span>
                          </span>
                          <span className="num shrink-0 text-label text-muted">{money.format(change.previousPrice)} → {money.format(change.currentPrice)}</span>
                          <span className={`price-delta num ${change.changeAmount >= 0 ? "is-up" : "is-down"}`}>
                            {change.changeAmount >= 0 ? "▲" : "▼"} {change.changePercent !== null ? `${Math.abs(change.changePercent)}%` : money.format(Math.abs(change.changeAmount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {filteredReceipts.length === 0 ? (
              <section id="receipts-no-results" className="card empty-history mt-5" aria-label="No matching receipts">
                <p className="m-0 text-[0.875rem] font-medium text-ink">No receipts match your search and filters.</p>
                <button className="text-link mt-2" type="button" onClick={() => { setQuery(""); setView("all"); }}>Clear search and filters</button>
              </section>
            ) : (
              <div id="receipts-list">
                {groups.map((group, index) => {
                  const expanded = isGroupExpanded(group.key, index);
                  const collapsible = collapseOlderByDefault;
                  return (
                    <section key={group.key} className="history-month" aria-label={`${group.label} receipts`}>
                      {collapsible ? (
                        <button
                          type="button"
                          className="month-heading tap w-full border-0 bg-transparent text-left"
                          aria-expanded={expanded}
                          onClick={() => toggleGroup(group.key, expanded)}
                        >
                          <h2>{group.label}</h2>
                          <span className="flex items-center gap-1.5">
                            <span>{tripCountLabel(group.receipts.length)}</span>
                            <ChevronDown
                              className={`size-4 transition-transform ${expanded ? "" : "-rotate-90"}`}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                      ) : (
                        <div className="month-heading">
                          <h2>{group.label}</h2>
                          <span>{tripCountLabel(group.receipts.length)}</span>
                        </div>
                      )}
                      {expanded && (
                        <div className="card history-card">
                          {group.receipts.map((receipt) => (
                            <button key={receipt.id} className="history-entry tap" type="button" onClick={() => onOpenReceipt(receipt.id)}>
                              <span className="receipt-icon" aria-hidden="true">
                                <ReceiptText strokeWidth={1.8} aria-hidden="true" />
                              </span>
                              <span className="history-info">
                                <span className="history-store block truncate">{receipt.storeName ?? receipt.listName ?? "Shopping trip"}</span>
                                <span className="history-meta block">{formatShortDate(receipt.finishedAt)} · {itemCountLabel(receipt.lines.length)}</span>
                              </span>
                              <span className="history-amount num">{makeMoney(receipt.currency).format(receipt.total)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
