import { useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { parseItemShorthand, type CreateItemOptions } from "../../domain/items";
import { normalizeSearchText } from "../../domain/search";
import type { ItemSuggestion } from "../../domain/suggestions";
import type { Item } from "../../domain/types";
import type { Money } from "../format";

interface AddItemFormProps {
  onAdd(name: string, options?: Omit<CreateItemOptions, "checked">): void;
  /** Full price-memory index; filtering/ranking to the typed text happens here. */
  suggestions?: ItemSuggestion[];
  money?: Money;
  /** Returns the on-list item with this name, if any, so duplicates can be offered a quantity increase. */
  onFindDuplicate?(name: string): Item | null;
  onIncreaseQuantity?(id: string, qty: number): void;
}

interface PendingDuplicate {
  existing: Item;
  parsedName: string;
  addQty: number;
  options: Omit<CreateItemOptions, "checked">;
}

const MAX_CHIPS = 5;

// The inset add bar from the approved list-detail design, with quick-add suggestions
// and a duplicate prompt layered on top without slowing down plain typing.
export function AddItemForm({ onAdd, suggestions = [], money, onFindDuplicate, onIncreaseQuantity }: AddItemFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [pendingDuplicate, setPendingDuplicate] = useState<PendingDuplicate | null>(null);

  const needle = normalizeSearchText(value);
  const chips: ItemSuggestion[] = needle
    ? rankSuggestions(suggestions, needle)
        .filter((suggestion) => !onFindDuplicate?.(suggestion.name))
        .slice(0, MAX_CHIPS)
    : [];

  function exactSuggestion(name: string): ItemSuggestion | undefined {
    const key = normalizeSearchText(name);
    return suggestions.find((suggestion) => normalizeSearchText(suggestion.name) === key);
  }

  function resolveOptions(parsedQty: number, parsedUnit: string | undefined, suggestion?: ItemSuggestion): Omit<CreateItemOptions, "checked"> {
    return {
      qty: parsedQty,
      ...(suggestion?.price !== undefined ? { price: suggestion.price } : {}),
      ...((parsedUnit ?? suggestion?.unit) ? { unit: parsedUnit ?? suggestion?.unit } : {}),
      ...(suggestion?.note ? { note: suggestion.note } : {}),
      ...(suggestion?.category ? { category: suggestion.category } : {}),
    };
  }

  function clearInput() {
    setValue("");
    setPendingDuplicate(null);
    inputRef.current?.focus();
  }

  function tryAdd(name: string, qty: number, unit: string | undefined, suggestion?: ItemSuggestion) {
    const options = resolveOptions(qty, unit, suggestion);
    const duplicate = onFindDuplicate?.(name) ?? null;
    if (duplicate) {
      setPendingDuplicate({ existing: duplicate, parsedName: name, addQty: qty, options });
      return;
    }
    onAdd(name, options);
    clearInput();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read the DOM value so a submit right after setting .value (as tests do) still works.
    const rawValue = inputRef.current?.value ?? value;
    if (!rawValue.trim()) {
      setInvalid(true);
      inputRef.current?.focus();
      return;
    }
    setInvalid(false);
    const parsed = parseItemShorthand(rawValue);
    tryAdd(parsed.name, parsed.qty, parsed.unit, exactSuggestion(parsed.name));
  }

  function handleChip(suggestion: ItemSuggestion) {
    const parsed = parseItemShorthand(value);
    tryAdd(suggestion.name, parsed.qty, parsed.unit, suggestion);
  }

  return (
    <>
      {chips.length > 0 && (
        <div id="suggestion-chips" className="suggestion-chips" role="group" aria-label="Suggested items">
          {chips.map((suggestion) => (
            <button
              key={normalizeSearchText(suggestion.name)}
              id={`suggestion-${normalizeSearchText(suggestion.name).replace(/\s+/g, "-")}`}
              className="suggestion-chip tap"
              type="button"
              title={suggestion.storeName ? `Last at ${suggestion.storeName}` : undefined}
              onClick={() => handleChip(suggestion)}
            >
              <span className="suggestion-name">{suggestion.name}</span>
              {suggestion.unit && <span className="suggestion-unit">{suggestion.unit}</span>}
              {suggestion.price !== undefined && money && <span className="num suggestion-price">{money.format(suggestion.price)}</span>}
            </button>
          ))}
        </div>
      )}
      <form id="add-form" className="add-bar flex" noValidate onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="new-name">New grocery item</label>
        <input
          id="new-name"
          ref={inputRef}
          className={`add-input ${invalid ? "invalid" : ""}`}
          placeholder="Add an item"
          value={value}
          required
          autoComplete="off"
          aria-invalid={invalid ? "true" : undefined}
          onInput={(event) => {
            setValue(event.currentTarget.value);
            if (event.currentTarget.value.trim()) setInvalid(false);
            setPendingDuplicate(null);
          }}
        />
        <button className="add-button whitespace-nowrap" type="submit">
          <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
          Add
        </button>
      </form>
      {pendingDuplicate && (
        <div id="duplicate-prompt" className="duplicate-prompt" role="alert">
          <p className="m-0">
            <strong>{pendingDuplicate.existing.name}</strong> is already on your list (quantity {pendingDuplicate.existing.qty}).
            Increase its quantity instead?
          </p>
          <div className="duplicate-actions">
            <button
              id="increase-duplicate"
              className="tap duplicate-primary"
              type="button"
              onClick={() => {
                onIncreaseQuantity?.(pendingDuplicate.existing.id, pendingDuplicate.existing.qty + pendingDuplicate.addQty);
                clearInput();
              }}
            >
              Increase quantity
            </button>
            <button
              id="add-duplicate-anyway"
              className="tap duplicate-secondary"
              type="button"
              onClick={() => {
                onAdd(pendingDuplicate.parsedName, pendingDuplicate.options);
                clearInput();
              }}
            >
              Add anyway
            </button>
            <button id="cancel-duplicate" className="tap duplicate-secondary" type="button" onClick={() => setPendingDuplicate(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function rankSuggestions(suggestions: ItemSuggestion[], needle: string): ItemSuggestion[] {
  const startsWith: ItemSuggestion[] = [];
  const contains: ItemSuggestion[] = [];
  for (const suggestion of suggestions) {
    const key = normalizeSearchText(suggestion.name);
    if (key.startsWith(needle)) startsWith.push(suggestion);
    else if (key.includes(needle)) contains.push(suggestion);
  }
  return [...startsWith, ...contains];
}
