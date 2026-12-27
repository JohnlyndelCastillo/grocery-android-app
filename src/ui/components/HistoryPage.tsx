import { useMemo, useState } from "react";
import { ChevronDown, ReceiptText } from "lucide-react";
import { localMonthKey } from "../../domain/dates";
import { filterReceipts, receiptsByStore, type ReceiptView } from "../../domain/search";
import { monthSpending, monthlySpendingSeries, receiptsByMonth, type MonthInsight } from "../../domain/selectors";
import type { Money } from "../format";
import type { GroceryList } from "../hooks/useGroceryList";
import { formatMonthLabel, formatShortDate, itemCountLabel, makeMoney, tripCountLabel } from "../format";
import { SearchFilters } from "./SearchFilters";

function compactAmount(amount: number): string {
  if (amount === 0) return "";
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(amount));
}

function monthShortLabel(month: string): string {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: "short" });
}

interface SpendingChartProps {
  series: MonthInsight[];
  money: Money;
  selectedMonth: string;
  target: number | null;
  onSelectMonth(month: string): void;
}

/** Compact six-month column chart with tap-to-inspect bars and an optional monthly target line. */
function SpendingChart({ series, money, selectedMonth, target, onSelectMonth }: SpendingChartProps) {
  const maxData = Math.max(...series.map((entry) => entry.total), 0);
  const scaleMax = Math.max(maxData, target && target > 0 ? target : 0, 1);
  const targetPct = target && target > 0 ? Math.min(100, Math.round((target / scaleMax) * 100)) : null;

  return (
    <div className="spending-chart-wrap" role="group" aria-label="Spending by month for the last six months">
      <div className="spending-chart">
        {series.map((entry, index) => {
          const isCurrent = index === series.length - 1;
          const isSelected = entry.month === selectedMonth;
          const heightPct = entry.total > 0 ? Math.max(6, Math.round((entry.total / scaleMax) * 100)) : 0;
          const shortMonth = monthShortLabel(entry.month);
          return (
            <button
              key={entry.month}
              type="button"
              className={`chart-col${isSelected ? " is-selected" : ""}`}
              aria-pressed={isSelected}
              aria-label={`${shortMonth}: ${money.format(entry.total)}, ${tripCountLabel(entry.tripCount)}`}
              onClick={() => onSelectMonth(entry.month)}
            >
              <span className={`chart-col-value num${isSelected ? " chart-col-value-selected" : ""}`}>
                {entry.total > 0 ? compactAmount(entry.total) : "\u00a0"}
              </span>
              <span className="chart-col-bar-area">
                <span
                  className={`chart-col-bar${isCurrent ? " chart-col-current" : isSelected ? " chart-col-selected" : ""}${entry.total === 0 ? " is-empty" : ""}`}
                  style={{ height: `${heightPct}%` }}
                />
              </span>
            </button>
          );
        })}
        {targetPct !== null && (
          <div className="chart-target-layer" aria-hidden="true">
            <div
              className="chart-target-line"
              style={{ bottom: `${targetPct}%` }}
              title={`Target: ${money.format(target!)}`}
            />
          </div>
        )}
      </div>
      <div className="chart-months" aria-hidden="true">
        {series.map((entry, index) => {
          const isCurrent = index === series.length - 1;
          const isSelected = entry.month === selectedMonth;
          return (
            <span
              key={entry.month}
              className={isSelected ? "chart-month-selected" : isCurrent ? "chart-month-current" : undefined}
            >
              {monthShortLabel(entry.month)}
            </span>
          );
        })}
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
  const [selectedChartMonth, setSelectedChartMonth] = useState<string | null>(null);
  const [insightsExpanded, setInsightsExpanded] = useState(false);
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
  const activeChartMonth = selectedChartMonth && series.some((entry) => entry.month === selectedChartMonth)
    ? selectedChartMonth
    : series[series.length - 1]?.month ?? currentMonth;
  const activeChartEntry = series.find((entry) => entry.month === activeChartMonth) ?? series[series.length - 1];
  const hasMoreInsights = app.spendingInsights.current.tripCount > 0 || app.spendingInsights.byStore.length > 0 || app.priceChanges.length > 0;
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
              <div className="insights-header">
                <div className="min-w-0">
                  <div className="eyebrow">Spending trend</div>
                  {activeChartEntry && (app.spendingInsights.previous.total > 0 || app.spendingInsights.current.total > 0) && (
                    <div id="chart-selected-readout" className="insights-readout num">
                      {money.format(activeChartEntry.total)}
                      <span className="text-label font-normal text-muted">
                        {" "}· {formatMonthLabel(activeChartEntry.month)} · {tripCountLabel(activeChartEntry.tripCount)}
                      </span>
                    </div>
                  )}
                </div>
                {app.spendingInsights.changePercent !== null && (app.spendingInsights.previous.total > 0 || app.spendingInsights.current.total > 0) && (
                  <span className={`price-delta num ${app.spendingInsights.changeAmount >= 0 ? "is-up" : "is-down"}`}>
                    {app.spendingInsights.changeAmount >= 0 ? "+" : "−"}{Math.abs(app.spendingInsights.changePercent)}% vs. {monthShortLabel(app.spendingInsights.previous.month)}
                  </span>
                )}
              </div>
              {app.spendingInsights.previous.total === 0 && app.spendingInsights.current.total === 0 ? (
                <p className="m-0 mt-1 text-body text-muted">No spending in the last two months yet.</p>
              ) : (
                <>
                  <SpendingChart
                    series={series}
                    money={money}
                    selectedMonth={activeChartMonth}
                    target={app.monthlyBudgetTarget}
                    onSelectMonth={setSelectedChartMonth}
                  />
                  {hasMoreInsights && (
                    <>
                      <button
                        id="toggle-insights-details"
                        type="button"
                        className="insights-toggle tap"
                        aria-expanded={insightsExpanded}
                        aria-controls="insights-details"
                        onClick={() => setInsightsExpanded((current) => !current)}
                      >
                        <span>{insightsExpanded ? "Hide details" : "More details"}</span>
                        <ChevronDown
                          className={`size-4 transition-transform ${insightsExpanded ? "rotate-180" : ""}`}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </button>
                      {insightsExpanded && (
                        <div id="insights-details" className="insights-details">
                          <div className="insight-row">
                            <span>Average trip this month</span>
                            <span className="num font-medium text-ink">{app.spendingInsights.current.tripCount > 0 ? money.format(app.spendingInsights.current.averageTripCost) : "—"}</span>
                          </div>
                          {app.spendingInsights.byStore.length > 0 && (
                            <div id="spending-by-store" className="mt-2.5">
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
                            <div id="price-changes" className="mt-2.5">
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
                        </div>
                      )}
                    </>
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
