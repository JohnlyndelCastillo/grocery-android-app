import { useState } from "react";
import { Ellipsis, Pin, Plus, Store } from "lucide-react";
import { groupListsByStore } from "../../domain/lists";
import { filterLists, type ListFilter } from "../../domain/search";
import { listSummary } from "../../domain/selectors";
import type { ShoppingList } from "../../domain/types";
import type { GroceryList } from "../hooks/useGroceryList";
import { itemCountLabel, lastShoppedLabel } from "../format";
import { SearchFilters } from "./SearchFilters";

interface ListsPageProps {
  app: GroceryList;
  onOpenList(listId: string): void;
  onNewList(): void;
  onManageStores(): void;
  onOpenListActions(list: ShoppingList): void;
}

export function ListsPage({ app, onOpenList, onNewList, onManageStores, onOpenListActions }: ListsPageProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ListFilter>("all");
  const filteredLists = filterLists(app.lists, query, filter);
  const live = filteredLists.filter((list) => list.archivedAt === null);
  const pinnedLists = live.filter((list) => list.pinned);
  const groups = groupListsByStore(live.filter((list) => !list.pinned), app.stores);
  const archived = filteredLists.filter((list) => list.archivedAt !== null);
  const noMatches = app.lists.length > 0 && filteredLists.length === 0;

  function renderLiveCard(list: ShoppingList) {
    const summary = listSummary(list, app.currency);
    return (
      <article key={list.id} className="card list-card">
        <button className="list-open" type="button" onClick={() => onOpenList(list.id)}>
          <span className="list-card-top">
            <span className="list-name truncate">{list.name}</span>
            <span className="list-total num">{app.money.format(summary.planned)}</span>
          </span>
          <span className="list-meta block">{itemCountLabel(summary.itemCount)} · {lastShoppedLabel(list.lastShoppedAt)}</span>
          <span className="progress block" role="progressbar" aria-label={`${list.name} progress`} aria-valuenow={Math.round(summary.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <i className="block" style={{ width: `${summary.progress * 100}%` }} />
          </span>
        </button>
        <button className="list-options" type="button" aria-label={`Options for ${list.name}`} onClick={() => onOpenListActions(list)}>
          <Ellipsis className="size-4" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </article>
    );
  }

  return (
    <div id="lists-page" className="page lists-page">
      <main id="screen-scroll" className="page-scroll flex flex-col">
        <div className="lists-heading-row flex items-center justify-between gap-3">
          <h1 className="page-heading">Lists</h1>
          <button id="open-store-manager" className="icon-button store-manager-button" type="button" aria-label="Manage stores" onClick={onManageStores}>
            <Store className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <SearchFilters
          id="lists-search-controls"
          label="Search lists"
          placeholder="Search lists"
          filters={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "archived", label: "Archived" }]}
          query={query}
          activeFilter={filter}
          onQueryChange={setQuery}
          onFilterChange={(value) => setFilter(value as ListFilter)}
        />

        {app.lists.length === 0 ? (
          <p id="lists-empty" className="empty-state">No lists yet. Create one to start planning.</p>
        ) : noMatches ? (
          <section id="lists-no-results" className="empty-state">
            <p className="m-0">No lists match your search and filters.</p>
            <button className="text-link mt-2" type="button" onClick={() => { setQuery(""); setFilter("all"); }}>Clear search and filters</button>
          </section>
        ) : (
          <>
            {pinnedLists.length > 0 && (
              <section className="store-group pinned-group" aria-label="Pinned lists">
                <div className="store-label">
                  <Pin className="size-3.5 text-green" strokeWidth={2.2} aria-hidden="true" />
                  Pinned
                </div>
                {pinnedLists.map(renderLiveCard)}
              </section>
            )}
            {groups.map((group) => (
              <section key={group.key} className="store-group" aria-label={`${group.name} lists`}>
                <div className="store-label">
                  <span className={`store-dot${group.color ? "" : " gray"}`} style={group.color ? { backgroundColor: group.color } : undefined} aria-hidden="true" />
                  {group.name}
                </div>
                {group.lists.map(renderLiveCard)}
              </section>
            ))}

            {archived.length > 0 && (
              <section className="store-group" aria-label="Archived lists">
                <div className="store-label"><span className="store-dot gray" aria-hidden="true" />Archived</div>
                {archived.map((list) => (
                  <article key={list.id} className="card list-card archived">
                    <button className="list-open" type="button" onClick={() => onOpenListActions(list)}>
                      <span className="list-card-top">
                        <span className="list-name truncate">{list.name}</span>
                        <span className="list-total num">{app.money.format(listSummary(list, app.currency).planned)}</span>
                      </span>
                      <span className="list-meta block">{itemCountLabel(list.items.length)} · Archived</span>
                    </button>
                  </article>
                ))}
              </section>
            )}
          </>
        )}

        <button id="new-list" className="new-list mt-auto" type="button" onClick={onNewList}>
          <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
          New list
        </button>
      </main>
    </div>
  );
}
