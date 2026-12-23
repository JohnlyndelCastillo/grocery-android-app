import { useState } from "react";
import { ListFilter, Search } from "lucide-react";

interface SearchFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange(value: string): void;
}

export function SearchField({ id, label, placeholder, value, onChange }: SearchFieldProps) {
  return (
    <label className="search-field">
      <Search strokeWidth={1.8} aria-hidden="true" />
      <input id={id} type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
    </label>
  );
}

export interface SearchFilterOption {
  value: string;
  label: string;
}

interface SearchFiltersProps {
  id: string;
  label: string;
  placeholder: string;
  filters: SearchFilterOption[];
  query: string;
  activeFilter: string;
  onQueryChange(query: string): void;
  onFilterChange(filter: string): void;
}

export function SearchFilters({ id, label, placeholder, filters, query, activeFilter, onQueryChange, onFilterChange }: SearchFiltersProps) {
  const [filtersVisible, setFiltersVisible] = useState(true);

  return (
    <div id={id} className="search-controls">
      <div className="search-row">
        <SearchField id={`${id}-input`} label={label} placeholder={placeholder} value={query} onChange={onQueryChange} />
        <button
          className="search-filter-button"
          type="button"
          aria-label={`${filtersVisible ? "Hide" : "Show"} ${label.toLowerCase()} filters`}
          aria-expanded={filtersVisible}
          aria-controls={`${id}-filter-options`}
          onClick={() => setFiltersVisible((visible) => !visible)}
        >
          <ListFilter strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div id={`${id}-filter-options`} className="filter-chips" role="group" aria-label={`${label} filters`} hidden={!filtersVisible}>
        {filters.map((filter) => (
          <button key={filter.value} className={`filter-chip${filter.value === activeFilter ? " active" : ""}`} type="button" data-filter={filter.value} aria-pressed={filter.value === activeFilter} onClick={() => onFilterChange(filter.value)}>
            {filter.label}
          </button>
        ))}
      </div>
    </div>
  );
}
