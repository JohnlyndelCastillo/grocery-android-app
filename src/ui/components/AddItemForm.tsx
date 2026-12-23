import { useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";

interface AddItemFormProps {
  onAdd(name: string): void;
}

// The inset add bar from the approved list-detail design.
export function AddItemForm({ onAdd }: AddItemFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = inputRef.current?.value ?? "";
    if (!name.trim()) {
      setInvalid(true);
      inputRef.current?.focus();
      return;
    }
    setInvalid(false);
    onAdd(name);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <form id="add-form" className="add-bar flex" noValidate onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="new-name">New grocery item</label>
      <input
        id="new-name"
        ref={inputRef}
        className={`add-input ${invalid ? "invalid" : ""}`}
        placeholder="Add an item"
        required
        autoComplete="off"
        aria-invalid={invalid ? "true" : undefined}
        onInput={(event) => {
          if (event.currentTarget.value.trim()) setInvalid(false);
        }}
      />
      <button className="add-button whitespace-nowrap" type="submit">
        <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
        Add
      </button>
    </form>
  );
}
