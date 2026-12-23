import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { localMonthKey } from "../../domain/dates";
import { filterReceipts, receiptsByStore, type ReceiptView } from "../../domain/search";
import { monthSpending, receiptsByMonth } from "../../domain/selectors";
import type { GroceryList } from "../hooks/useGroceryList";
import { formatMonthLabel, formatShortDate, itemCountLabel, makeMoney, tripCountLabel } from "../format";
import { SearchFilters } from "./SearchFilters";

interface HistoryPageProps {
  app: GroceryList;
  onOpenReceipt(receiptId: string): void;
  onStartList(): void;
}

export function HistoryPage({ app, onOpenReceipt, onStartList }: HistoryPageProps) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ReceiptView>("all");
  const filteredReceipts = filterReceipts(app.receipts, query, view);
  const groups = view === "by-store"
    ? receiptsByStore(filteredReceipts).map((group) => ({ key: group.key, label: group.name, receipts: group.receipts }))
    : receiptsByMonth(filteredReceipts).map((month) => ({ key: month.key, label: formatMonthLabel(month.key), receipts: month.receipts }));
  const currentMonth = localMonthKey();
  const spending = monthSpending(app.receipts, app.currency);
  const money = makeMoney(app.currency);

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

            {filteredReceipts.length === 0 ? (
              <section id="receipts-no-results" className="card empty-history mt-5" aria-label="No matching receipts">
                <p className="m-0 text-[0.875rem] font-medium text-ink">No receipts match your search and filters.</p>
                <button className="text-link mt-2" type="button" onClick={() => { setQuery(""); setView("all"); }}>Clear search and filters</button>
              </section>
            ) : (
              <div id="receipts-list">
                {groups.map((group) => (
                  <section key={group.key} className="history-month" aria-label={`${group.label} receipts`}>
                    <div className="month-heading">
                      <h2>{group.label}</h2>
                      <span>{tripCountLabel(group.receipts.length)}</span>
                    </div>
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
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
