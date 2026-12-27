import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppStateV2, Item } from "../../src/domain/types";
import { version } from "../../package.json";
import { makeItem, makeList, makeReceipt, makeState, makeStorage, makeStore } from "../helpers/appState";
import { mountApp } from "../helpers/mountApp";

// jsdom has no <dialog>.showModal(), so give it a tiny stand-in.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

const rice: Item = makeItem({ id: "1", name: "Rice", qty: 2, price: 50, checked: false }); // 100 planned
const eggs: Item = makeItem({ id: "2", name: "Eggs", qty: 1, price: 30, checked: false }); // 30 planned
let unmount = () => {};

afterEach(() => {
  act(() => unmount());
  document.body.replaceChildren();
  window.location.hash = "";
});

beforeEach(() => localStorage.clear());

function setup({ state = makeState(), budget = null, hash = "#/" }: { state?: AppStateV2; budget?: number | null; hash?: string } = {}) {
  const test = makeStorage(state, budget);
  window.location.hash = hash;
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  act(() => { unmount = mountApp(root, test.storage); });
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const click = <T extends HTMLElement>(sel: string) => act(() => q<T>(sel).click());
  const submit = (sel: string) => act(() => q(sel).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const type = (sel: string, value: string) => act(() => {
    const input = q<HTMLInputElement>(sel);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return { root, q, qa, click, submit, type, ...test };
}

const stateWith = (items: Item[] = [rice, eggs], overrides: Partial<AppStateV2> = {}) =>
  makeState({ lists: [makeList("My list", items)], activeListId: "list-1", ...overrides });

describe("Home", () => {
  it("offers a clear first step when there are no lists", () => {
    const { q, click } = setup();
    expect(q("#home-page")).not.toBeNull();
    expect(q("#home-month-spending").textContent).toBe("PHP\u00a00");
    expect(q("#home-monthly-summary").textContent).toContain("No completed trips this month yet.");
    expect(q("#home-page").textContent).toContain("No lists yet");
    click("#home-create-first-list");
    expect(q<HTMLDialogElement>("#list-dialog").open).toBe(true);
  });

  it("creates the first list from the dialog and opens it", () => {
    const { q, click, type, submit, saved } = setup();
    click("#home-create-first-list");
    type("#list-name", "Weekly shop");
    submit("#list-dialog form");

    expect(q("#list-detail-page")).not.toBeNull();
    expect(q("#list-detail-title").textContent).toBe("Weekly shop");
    expect(q("#list-detail-store").textContent).toBe("No store");
    expect(saved().lists.map((list) => list.name)).toEqual(["Weekly shop"]);
    expect(window.location.hash).toContain("#/lists/");
  });

  it("summarizes this month's completed trips without including the active cart", () => {
    const today = new Date().toISOString();
    const state = stateWith([{ ...rice, checked: true }, eggs], {
      receipts: [
        makeReceipt({ id: "r1", finishedAt: today, total: 50 }),
        makeReceipt({ id: "usd", finishedAt: today, total: 5, currency: "USD" }),
      ],
    });
    const { q } = setup({ state });
    expect(q("#home-month-spending").textContent).toBe("PHP\u00a050");
    expect(q("#home-monthly-summary").textContent).toContain("1 trip completed");
    expect(q("#home-page").textContent).toContain("1 receipt is in another currency and not counted");
    expect(q("#home-page").textContent).not.toContain("Today’s budget");
  });

  it("offers the list with work in progress, and opens it", () => {
    const { q, click } = setup({ state: stateWith([{ ...rice, checked: true }, eggs]) });
    const card = q("section[aria-label='Current shopping list']");
    expect(card.textContent).toContain("My list");
    expect(card.textContent).toContain("1 of 2 in cart");
    expect(card.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("50");
    click(".active-list button");
    expect(q("#list-detail-page")).not.toBeNull();
  });

  it("shows recent receipts and opens one", () => {
    const receipt = makeReceipt({ id: "r1", storeName: "Market", finishedAt: "2026-11-20T10:00:00.000Z" });
    const { q, click } = setup({ state: makeState({ receipts: [receipt] }) });
    expect(q("#home-recent-receipts").textContent).toContain("Market");
    expect(q("#home-recent-receipts").textContent).toContain("PHP\u00a0100");
    click("#home-recent-receipts button");
    expect(q("#receipt-detail-page")).not.toBeNull();
    expect(q("#receipt-total").textContent).toBe("PHP\u00a0100");
  });

  it("goes to History from See all", () => {
    const { q, click } = setup({ state: makeState({ receipts: [makeReceipt()] }) });
    click("#home-see-all-receipts");
    expect(q("#history-page")).not.toBeNull();
  });

  it("offers the pinned list on Home regardless of recency", () => {
    const pinned = makeList("Pinned weekly", [], { id: "pinned", pinned: true, updatedAt: "2026-11-01T00:00:00.000Z" });
    const newer = makeList("Newer", [eggs], { id: "newer", updatedAt: "2026-11-22T00:00:00.000Z" });
    const { q } = setup({ state: makeState({ lists: [newer, pinned], activeListId: "newer" }) });
    expect(q(".active-list-title").textContent).toBe("Pinned weekly");
    expect(q(".active-list-label").textContent).toContain("Pinned");
  });

  it("repeats a trip from a receipt", () => {
    const { q, click, saved } = setup({ state: makeState({ receipts: [makeReceipt({ id: "r1", listName: "Weekly" })] }) });
    click("#home-repeat-trip");
    expect(q<HTMLDialogElement>("#repeat-trip-dialog").open).toBe(true);
    click("#repeat-receipt-r1");
    expect(q("#repeat-trip-select")).not.toBeNull();
    expect(q("#repeat-trip-selected-count").textContent).toContain("1 of 1 selected");
    click("#repeat-trip-confirm");
    expect(q("#list-detail-title").textContent).toBe("Repeat of Weekly");
    expect(saved().lists[0].items[0]).toMatchObject({ name: "Rice", checked: false });
  });
  it("repeats only the selected lines of a trip", () => {
    const { q, click, saved } = setup({
      state: makeState({
        receipts: [makeReceipt({
          id: "r1", listName: "Weekly",
          lines: [{ name: "Rice", qty: 2, price: 50 }, { name: "Milk", qty: 1, price: 120 }],
        })],
      }),
    });
    click("#home-repeat-trip");
    click("#repeat-receipt-r1");
    expect(q("#repeat-trip-selected-count").textContent).toContain("2 of 2 selected");
    click<HTMLInputElement>("#repeat-line-r1-1");
    expect(q("#repeat-trip-selected-count").textContent).toContain("1 of 2 selected");
    click("#repeat-trip-confirm");
    expect(q("#list-detail-title").textContent).toBe("Repeat of Weekly");
    expect(saved().lists[saved().lists.length - 1].items.map((item) => item.name)).toEqual(["Rice"]);
  });

  it("merges selected receipt lines into an existing list", () => {
    const { q, click, saved } = setup({
      state: makeState({
        lists: [makeList("Pantry", [eggs])],
        activeListId: "list-1",
        receipts: [makeReceipt({
          id: "r1", listName: "Weekly",
          lines: [{ name: "Rice", qty: 2, price: 50 }, { name: "Milk", qty: 1, price: 120 }],
        })],
      }),
    });
    click("#home-repeat-trip");
    click("#repeat-receipt-r1");
    click<HTMLInputElement>("#repeat-line-r1-1");
    click("#repeat-mode-merge");
    expect(q<HTMLSelectElement>("#repeat-target-list").value).toBe("list-1");
    click("#repeat-trip-confirm");
    expect(q("#list-detail-title").textContent).toBe("Pantry");
    expect(saved().lists).toHaveLength(1);
    expect(saved().lists[0].items.map((item) => item.name)).toEqual(["Eggs", "Rice"]);
    expect(q("#notice-message").textContent).toContain("merged into");
  });

  it("searches receipts in the repeat dialog and closes on a backdrop tap", () => {
    const { q, click, type } = setup({
      state: makeState({
        receipts: [
          makeReceipt({ id: "r1", storeName: "Market", lines: [{ name: "Rice", qty: 2, price: 50 }] }),
          makeReceipt({ id: "r2", storeName: "Bakery", lines: [{ name: "Bread", qty: 1, price: 100 }] }),
        ],
      }),
    });
    click("#home-repeat-trip");
    const dialog = q<HTMLDialogElement>("#repeat-trip-dialog");
    expect(dialog.open).toBe(true);
    expect(q("#repeat-receipt-r1")).not.toBeNull();
    expect(q("#repeat-receipt-r2")).not.toBeNull();

    type("#repeat-trip-search", "bread");
    expect(q("#repeat-receipt-r1")).toBeNull();
    expect(q("#repeat-receipt-r2")).not.toBeNull();

    type("#repeat-trip-search", "no such receipt");
    expect(q("#repeat-trip-dialog").textContent).toContain("No receipts match your search.");
    click("#repeat-trip-clear-search");
    expect(q("#repeat-receipt-r1")).not.toBeNull();

    // A tap on the dialog backdrop (the <dialog> itself) closes it, like other sheets.
    act(() => { dialog.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(dialog.open).toBe(false);
  });
});

describe("Lists", () => {
  const state = () => makeState({
    lists: [
      makeList("Market run", [rice], { id: "market-list", storeId: "market" }),
      makeList("Bakery run", [], { id: "bakery-list", storeId: "bakery" }),
      makeList("Loose list", [eggs], { id: "loose" }),
    ],
    stores: [makeStore({ id: "market", name: "Market" }), makeStore({ id: "bakery", name: "Bakery", color: "#c08819" })],
    activeListId: "market-list",
  });

  it("groups lists by store and shows their totals and progress", () => {
    const { q, qa } = setup({ state: state(), hash: "#/lists" });
    expect(q("#lists-page")).not.toBeNull();
    const groups = qa(".store-group");
    expect(groups[0].textContent).toContain("Market");
    expect(groups[0].textContent).toContain("Market run");
    expect(groups[0].textContent).toContain("PHP\u00a0100");
    expect(groups[1].textContent).toContain("Bakery run");
    expect(groups[2].textContent).toContain("No store");
    expect(groups[2].textContent).toContain("Loose list");
  });

  it("searches lists, filters archived lists and can hide the filter chips", () => {
    const next = state();
    next.lists.push(makeList("Archived shop", [], { id: "archived-list", archivedAt: "2026-11-10T00:00:00.000Z" }));
    const { q, click, type } = setup({ state: next, hash: "#/lists" });

    type("#lists-search-controls-input", "market");
    expect(q(".store-group").textContent).toContain("Market run");
    expect(q("#lists-page").textContent).not.toContain("Bakery run");
    expect(q("#lists-page").textContent).not.toContain("Archived shop");

    type("#lists-search-controls-input", "");
    click('[data-filter="archived"]');
    expect(q("#lists-page").textContent).toContain("Archived shop");
    expect(q("#lists-page").textContent).not.toContain("Market run");

    click(".search-filter-button");
    expect(q<HTMLElement>("#lists-search-controls-filter-options").hidden).toBe(true);
  });

  it("shows a clear action when no lists match", () => {
    const { q, click, type } = setup({ state: state(), hash: "#/lists" });
    type("#lists-search-controls-input", "does not exist");
    expect(q("#lists-no-results").textContent).toContain("No lists match");
    click("#lists-no-results button");
    expect(q("#lists-page").textContent).toContain("Market run");
  });

  it("opens a list card", () => {
    const { q, click } = setup({ state: state(), hash: "#/lists" });
    click(".list-open");
    expect(q("#list-detail-title").textContent).toBe("Market run");
  });

  it("creates a list from the Lists page", () => {
    const { q, click, type, submit } = setup({ hash: "#/lists" });
    click("#new-list");
    type("#list-name", "Monthly shop");
    submit("#list-dialog form");
    expect(q("#list-detail-title").textContent).toBe("Monthly shop");
  });

  it("renames, duplicates, archives, restores and deletes a list from its options", () => {
    const { q, qa, click, type, submit, saved } = setup({ state: state(), hash: "#/lists" });

    click(".list-options");
    expect(q<HTMLDialogElement>("#list-actions-dialog").open).toBe(true);
    click("#list-action-edit");
    type("#list-name", "Renamed");
    submit("#list-dialog form");
    expect(q("#lists-page").textContent).toContain("Renamed");

    click(".list-options");
    click("#list-action-duplicate");
    expect(q("#list-detail-title").textContent).toBe("Renamed copy");
    expect(saved().lists).toHaveLength(4);

    window.location.hash = "#/lists";
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    const archivedName = q(".list-name").textContent;
    click(".list-options");
    click("#list-action-archive");
    expect(q("#lists-page").textContent).toContain("Archived");
    expect(q("#lists-page").textContent).toContain(archivedName);

    const archivedCard = qa(".list-card.archived")[0];
    act(() => archivedCard.querySelector<HTMLButtonElement>(".list-open")!.click());
    expect(q<HTMLDialogElement>("#list-actions-dialog").open).toBe(true);
    click("#list-action-restore");
    expect(qa(".list-card.archived")).toHaveLength(0);

    click(".list-options");
    click("#list-action-delete");
    expect(q<HTMLDialogElement>("#list-confirm-delete-dialog").open).toBe(true);
    click("#list-confirm-delete");
    expect(q("#lists-page")).not.toBeNull();
  });

  it("edits a list's name and store after creation", () => {
    const { q, click, type, submit, saved } = setup({ state: state(), hash: "#/lists" });
    click(".list-options"); // Market run (store: Market)
    click("#list-action-edit");
    expect(q("#list-dialog-title").textContent).toBe("Edit list");
    const select = q<HTMLSelectElement>("#list-store");
    expect(select).not.toBeNull();
    expect(select.value).toBe("market");

    type("#list-name", "Market run renamed");
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!;
      setter.call(select, "bakery");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      // React listens for input/change onward from the root; also fire input for jsdom.
      select.dispatchEvent(new Event("input", { bubbles: true }));
    });
    submit("#list-dialog form");

    const edited = saved().lists.find((list) => list.id === "market-list")!;
    expect(edited.name).toBe("Market run renamed");
    expect(edited.storeId).toBe("bakery");
  });

  it("pins a list to the top of Lists and can unpin it again", () => {
    const { q, qa, click, saved } = setup({ state: state(), hash: "#/lists" });
    act(() => { qa<HTMLButtonElement>(".list-options")[2].click(); }); // Loose list
    expect(q("#list-action-pin").textContent).toBe("Pin list");
    click("#list-action-pin");
    expect(saved().lists.find((list) => list.id === "loose")?.pinned).toBe(true);
    expect(qa(".store-group")[0].getAttribute("aria-label")).toBe("Pinned lists");
    expect(qa(".pinned-group .list-name")[0].textContent).toBe("Loose list");

    act(() => { qa<HTMLButtonElement>(".list-options")[0].click(); }); // the pinned card is first now
    expect(q("#list-action-pin").textContent).toBe("Unpin list");
    click("#list-action-pin");
    expect(saved().lists.find((list) => list.id === "loose")?.pinned).toBe(false);
    expect(qa(".pinned-group")).toHaveLength(0);
  });

  it("manages stores: add, recolor, rename and delete", () => {
    const { q, click, type, submit, saved } = setup({ state: state(), hash: "#/lists" });
    click("#open-store-manager");
    expect(q<HTMLDialogElement>("#store-manager").open).toBe(true);

    type("#new-store-name", "Corner shop");
    submit(".add-store-row");
    expect(saved().stores.map((store) => store.name)).toContain("Corner shop");

    const store = saved().stores.find((entry) => entry.name === "Corner shop")!;
    click(`#store-color-${store.id}-c08819`);
    expect(saved().stores.find((entry) => entry.id === store.id)?.color).toBe("#c08819");

    act(() => {
      const input = q<HTMLInputElement>(`#store-name-${store.id}`);
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Corner store");
      input.focus();
      input.blur();
    });
    expect(saved().stores.find((entry) => entry.id === store.id)?.name).toBe("Corner store");

    click(`#store-delete-${store.id}`);
    expect(q<HTMLDialogElement>("#store-confirm-delete-dialog").open).toBe(true);
    click("#store-confirm-delete");
    expect(saved().stores.map((entry) => entry.id)).not.toContain(store.id);
  });
});

describe("List detail", () => {
  const detail = (items: Item[] = [rice, eggs], overrides: Partial<AppStateV2> = {}) =>
    setup({ state: stateWith(items, overrides), hash: "#/lists/list-1" });

  it("shows the list name, store, totals and progress", () => {
    const { q } = setup({
      state: makeState({ lists: [makeList("Weekly", [rice, eggs], { storeId: "s1" })], stores: [makeStore({ id: "s1", name: "Market" })], activeListId: "list-1" }),
      hash: "#/lists/list-1",
    });
    expect(q("#list-detail-title").textContent).toBe("Weekly");
    expect(q("#list-detail-store").textContent).toBe("Market");
    expect(q("#cart-card strong").textContent).toBe("PHP\u00a00");
    expect(q(".totals .total-card:nth-child(2) strong").textContent).toBe("PHP\u00a0130");
    expect(q("#item-count").textContent).toBe("0 / 2");
    expect(q("#item-count").getAttribute("aria-label")).toBe("0 of 2 items in cart");
  });

  it("adds an item and saves it", () => {
    const { q, submit, saved } = detail([]);
    expect(q<HTMLElement>("#empty-state")!.hidden).toBe(false);
    expect(q<HTMLUListElement>("#list").hidden).toBe(true);
    expect(q("#empty-state").classList.contains("list-empty-state")).toBe(true);
    q<HTMLInputElement>("#new-name").value = "Soap";
    submit("#add-form");
    expect(q<HTMLUListElement>("#list").hidden).toBe(false);
    expect(q("#list").textContent).toContain("Soap");
    expect(saved().lists[0].items.map((item) => item.name)).toEqual(["Soap"]);
  });

  it("moves the cart total when an item is checked and updates the tabs", () => {
    const { q, click } = detail();
    click<HTMLInputElement>("li input[type=checkbox]:not(.select-item)");
    expect(q("#cart-card strong").textContent).toBe("PHP\u00a0100");
    expect(q("#cart-tab").textContent).toContain("In cart 1");
    expect(q("#needed-tab").textContent).toContain("Still needed 1");
    expect(q("#item-count").textContent).toBe("1 / 2");
    expect(q("[role=progressbar]").getAttribute("aria-valuenow")).toBe("1");
    expect(q("#list").textContent).not.toContain("Rice");
  });

  it("filters the tabs and shows a tab-specific empty state", () => {
    const { q, click } = detail();
    click("#check-all");
    expect(q("#needed-tab").textContent).toContain("Still needed 0");
    expect(q("#empty-state").textContent).toBe("Everything is in your cart.");
    click("#cart-tab");
    expect(q("#list").textContent).toContain("Rice");
    expect(q("#list").textContent).toContain("Eggs");
    expect(q("#finish-trip")).not.toBeNull();
  });

  it("searches item names within the selected tab and updates matching counts", () => {
    const { q, click, type } = detail([rice, eggs, makeItem({ id: "3", name: "Ripe mango", checked: true })]);
    type("#search-list-items", "rice");
    expect(q("#list").textContent).toContain("Rice");
    expect(q("#list").textContent).not.toContain("Eggs");
    expect(q("#needed-tab").textContent).toContain("Still needed 1");
    expect(q("#cart-tab").textContent).toContain("In cart 0");

    click("#cart-tab");
    expect(q("#empty-state").textContent).toContain("No matching items in this tab.");
    click("#empty-state button");
    expect(q("#list").textContent).toContain("Ripe mango");
  });

  it("limits mark-all and bulk delete to the current search results", () => {
    const { q, click, type, saved } = detail([rice, eggs]);
    type("#search-list-items", "rice");
    click("#check-all");
    expect(saved().lists[0].items.map((item) => [item.name, item.checked])).toEqual([["Rice", true], ["Eggs", false]]);

    type("#search-list-items", "");
    type("#search-list-items", "egg");
    click("#toggle-select");
    click("#select-all");
    expect(q("#delete-selected").textContent).toBe("Delete selected (1)");
    click("#delete-selected");
    click("#confirm-delete");
    expect(saved().lists[0].items.map((item) => item.name)).toEqual(["Rice"]);
  });

  it("says why the list is empty on both tabs", () => {
    const none = detail([]);
    expect(none.q("#empty-state").textContent).toBe("Your list is empty.");
    none.click("#cart-tab");
    expect(none.q("#empty-state").textContent).toBe("Your list is empty.");

    const some = detail([rice]);
    some.click("#cart-tab");
    expect(some.q("#empty-state").textContent).toBe("No items in your cart yet.");
  });

  it("edits quantity and price without leaving the row", () => {
    const { q, click, type } = detail([eggs]);
    click('[aria-label="Increase quantity of Eggs"]');
    expect(q<HTMLInputElement>(".qty").value).toBe("2");
    expect(q(".item-subtotal").textContent).toContain("PHP\u00a060");

    click('[aria-label="Decrease quantity of Eggs"]');
    click('[aria-label="Decrease quantity of Eggs"]');
    expect(q<HTMLInputElement>(".qty").value).toBe("0");
    expect(q(".item-subtotal").textContent).toContain("PHP\u00a00");

    type(".price", "12.5");
    expect(q(".item-subtotal").textContent).toContain("PHP\u00a00"); // qty is still 0
  });

  it("keeps typed quantity edits and uses a decimal keypad", () => {
    const { q, type } = detail([eggs]);
    type(".qty", "3");
    expect(q<HTMLInputElement>(".qty").value).toBe("3");
    expect(q(".item-subtotal").textContent).toContain("PHP\u00a090");
    // Quantity rules match ItemEditDialog: fractional quantities are allowed.
    expect(q<HTMLInputElement>(".qty").inputMode).toBe("decimal");
    expect(q<HTMLInputElement>(".qty").step).toBe("any");
    expect(q<HTMLInputElement>(".price").inputMode).toBe("decimal");
    expect(q(".price").className).toContain("text-right");

    type(".qty", "0.5");
    expect(q<HTMLInputElement>(".qty").value).toBe("0.5");
    expect(q(".item-subtotal").textContent).toContain("PHP\u00a015");
  });

  it("deletes immediately with the x button and offers Undo", () => {
    const { q, click } = detail();
    click('.del[aria-label="Delete Rice"]');
    expect(q("#list").textContent).not.toContain("Rice");
    expect(q<HTMLElement>("#undo-banner")!.hidden).toBe(false);
    expect(q("#undo-message").textContent).toBe("Rice deleted.");
    click("#undo-delete");
    expect(q("#list").textContent).toContain("Rice");
    expect(q<HTMLElement>("#undo-banner")!.hidden).toBe(true);
  });

  it("asks before deleting from the swipe action", () => {
    const { q, click } = detail();
    act(() => q<HTMLButtonElement>('.swipe-delete[aria-label="Delete Rice"]').click());
    expect(q<HTMLDialogElement>("#confirm-delete-dialog").open).toBe(true);
    expect(q("#delete-confirm-message").textContent).toContain("Rice");
    click("#confirm-delete");
    expect(q("#list").textContent).not.toContain("Rice");
  });

  it("selects all visible items for bulk deletion", () => {
    const { q, click } = detail();
    click("#toggle-select");
    click("#select-all");
    click("#delete-selected");
    expect(q<HTMLDialogElement>("#confirm-delete-dialog").open).toBe(true);
    click("#confirm-delete");
    expect(q("#list").textContent).not.toContain("Rice");
    expect(q<HTMLElement>("#bulk-actions")!.hidden).toBe(true);
    expect(q("#toggle-select").textContent).toBe("Select");
  });

  it("finishes a trip, resets the list, and shows the receipt in History", () => {
    const { q, click, saved } = detail([{ ...rice, checked: true }, eggs], {});
    expect(document.querySelector("#finish-trip")).toBeNull(); // only on the In cart tab
    click("#cart-tab");
    expect(q("#finish-trip").textContent).toContain("PHP\u00a0100");
    click("#finish-trip");
    expect(q<HTMLDialogElement>("#finish-trip-dialog").open).toBe(true);
    expect(q("#finish-trip-confirm-message").textContent).toContain("Finish trip with 1 of 2 items in cart?");
    expect(saved().receipts).toHaveLength(0); // nothing is saved until confirmed
    click("#finish-trip-confirm");

    expect(saved().receipts).toHaveLength(1);
    expect(saved().receipts[0]).toMatchObject({ total: 100, listName: "My list", lines: [{ name: "Rice", qty: 2, price: 50 }] });
    expect(q("#cart-card strong").textContent).toBe("PHP\u00a00");
    expect(q<HTMLElement>("#notice-banner")!.hidden).toBe(false);
    expect(q("#notice-message").textContent).toContain("Receipt saved");
    expect(q("#needed-tab").getAttribute("aria-selected")).toBe("true");

    click("#nav-history");
    expect(q("#history-page")).not.toBeNull();
    expect(q("#receipts-list").textContent).toContain("My list");
    click("#receipts-list button");
    expect(q("#receipt-detail").textContent).toContain("Rice");
    expect(q("#receipt-detail").textContent).not.toContain("Eggs");
    expect(q("#receipt-total").textContent).toContain("PHP\u00a0100");
  });

  it("cancelling the finish-trip confirmation keeps the cart intact", () => {
    const { q, click, saved } = detail([{ ...rice, checked: true }, eggs]);
    click("#cart-tab");
    click("#finish-trip");
    expect(q<HTMLDialogElement>("#finish-trip-dialog").open).toBe(true);
    click("#finish-trip-cancel");
    expect(q<HTMLDialogElement>("#finish-trip-dialog").open).toBe(false);
    expect(saved().receipts).toHaveLength(0);
    expect(q("#cart-tab").textContent).toContain("In cart 1");
    expect(q("#list").textContent).toContain("Rice");
  });

  it("shows inline validation in the item editor instead of silently rejecting", () => {
    const { q, click, type, saved } = detail([rice]);
    click('[aria-label="Edit Rice"]');
    const form = q("#edit-item-qty").closest("form")!;
    const submitForm = () => act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });

    type("#edit-item-qty", "");
    submitForm();
    expect(q("#edit-item-qty-error").textContent).toBe("Enter a quantity.");
    expect(q<HTMLInputElement>("#edit-item-qty").getAttribute("aria-invalid")).toBe("true");
    expect(saved().lists[0].items[0]).toMatchObject({ qty: 2, price: 50 });

    type("#edit-item-qty", "-1");
    submitForm();
    expect(q("#edit-item-qty-error").textContent).toBe("Enter a quantity of 0 or more.");

    type("#edit-item-qty", "2");
    type("#edit-item-price", "");
    submitForm();
    expect(q("#edit-item-price-error").textContent).toBe("Enter a price.");
    expect(saved().lists[0].items[0]).toMatchObject({ qty: 2, price: 50 });

    type("#edit-item-price", "12.5");
    submitForm();
    expect(saved().lists[0].items[0]).toMatchObject({ name: "Rice", qty: 2, price: 12.5 });
  });

  it("disables Finish trip while the cart is empty", () => {
    const { q, click } = detail([rice]);
    click("#cart-tab");
    expect(q<HTMLButtonElement>("#finish-trip").disabled).toBe(true);
    expect(q("#finish-trip").textContent).toBe("Finish trip");
  });

  it("keeps Finish trip and the add bar outside the scrolling list", () => {
    const { q, click } = detail([{ ...rice, checked: true }, eggs]);
    click("#cart-tab");
    expect(q("#list-detail-page main").contains(q("#finish-trip"))).toBe(false);
    expect(q("#list-detail-page main").contains(q("#add-form"))).toBe(false);
    expect(q(".detail-bottom").contains(q("#finish-trip"))).toBe(true);
    expect(q(".detail-bottom").contains(q("#add-form"))).toBe(true);
  });

  it("lays out each row as checkbox, name and line total, labeled editors, then remove", () => {
    const { q } = detail([rice]);
    const li = q("#list li");
    expect(li.querySelector(".item-title-row .name")!.textContent).toBe("Rice");
    expect(li.querySelector(".item-title-row .item-subtotal")!.textContent).toBe("Line totalPHP\u00a0100");
    const editors = li.querySelector(".item-details-row")!;
    expect(editors.textContent).toContain("Quantity");
    expect(editors.textContent).toContain("Price · PHP");
    expect(editors.querySelector(".price")?.getAttribute("aria-label")).toBe("Price per unit for Rice in PHP");
    expect(editors.querySelector(".quantity-control .qty")).not.toBeNull();
    expect(editors.querySelector(".price")).not.toBeNull();
    expect(editors.lastElementChild).toBe(editors.querySelector(".del"));
  });

  it("gives every row control a 48dp target", () => {
    const { q, qa } = detail([rice]);
    expect(q(".item-check").closest("label")!.className).toMatch(/(^|\s)tap(\s|$)/);
    expect(q(".quantity-control").className).toContain("w-[144px]");
    expect(q(".quantity-control").className).toContain("h-[48px]");
    for (const step of qa(".qty-step")) expect(step.className).toContain("h-[48px] w-[48px]");
    expect(q(".qty").className).toMatch(/(^|\s)tap(\s|$)/);
    expect(q(".del").className).toMatch(/(^|\s)tap(\s|$)/);
    expect(q("#check-all").closest("label")!.className).toMatch(/(^|\s)tap(\s|$)/);
    expect(q("#toggle-select").className).toMatch(/(^|\s)tap(\s|$)/);
  });

  it("puts the rows in one card with dividers and strikes through checked names only", () => {
    const { q, click } = detail([{ ...rice, checked: true }]);
    expect(q("#list").className).toContain("item-list");
    click("#cart-tab");
    expect(q("#list li").className).toContain("done");
    expect(q(".name").className).toContain("line-through");
    expect(q(".item-details-row").outerHTML).not.toMatch(/line-through|opacity/);
  });

  it("adds an item from the 2 kg Chicken shorthand", () => {
    const { q, type, submit, saved } = detail([]);
    type("#new-name", "2 kg Chicken");
    submit("#add-form");
    expect(saved().lists[0].items[0]).toMatchObject({ name: "Chicken", qty: 2, unit: "kg", checked: false });
    expect(q(".item-meta").textContent).toContain("kg");
  });

  it("offers one-tap suggestion chips with the last paid price and unit", () => {
    const receipt = makeReceipt({ id: "r1", storeName: "Market", lines: [{ name: "Rice", qty: 2, price: 55, unit: "kg", category: "Pantry" }] });
    const { q, click, type, saved } = detail([], { receipts: [receipt] });
    type("#new-name", "ric");
    const chip = q("#suggestion-rice");
    expect(chip.textContent).toContain("Rice");
    expect(chip.textContent).toContain("kg");
    expect(chip.textContent).toContain("55");
    click("#suggestion-rice");
    expect(saved().lists[0].items).toEqual([expect.objectContaining({ name: "Rice", qty: 1, price: 55, unit: "kg", category: "Pantry" })]);
  });

  it("prompts to increase quantity instead of silently duplicating an item", () => {
    const { q, click, type, submit, saved } = detail([rice]);
    type("#new-name", "rice");
    submit("#add-form");
    expect(q("#duplicate-prompt").textContent).toContain("already on your list");
    expect(saved().lists[0].items).toHaveLength(1);
    click("#increase-duplicate");
    expect(saved().lists[0].items).toHaveLength(1);
    expect(saved().lists[0].items[0].qty).toBe(3);

    type("#new-name", "Rice");
    submit("#add-form");
    click("#add-duplicate-anyway");
    expect(saved().lists[0].items).toHaveLength(2);
  });

  it("edits unit, note and category in the item editor and moves the item", () => {
    const { q, click, type, saved } = detail([rice, eggs]);
    click('[aria-label="Edit Rice"]');
    type("#edit-item-unit", "kg");
    type("#edit-item-note", "ripe");
    act(() => {
      const select = q<HTMLSelectElement>("#edit-item-category");
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!;
      setter.call(select, "Produce");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      select.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const form = q("#edit-item-qty").closest("form")!;
    click("#edit-item-move-down");
    expect(saved().lists[0].items.map((item) => item.name)).toEqual(["Eggs", "Rice"]);
    act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(saved().lists[0].items[1]).toMatchObject({ name: "Rice", qty: 2, price: 50, unit: "kg", note: "ripe", category: "Produce" });
  });

  it("groups items by aisle and sorts them", () => {
    const banana = makeItem({ id: "3", name: "Banana", price: 10, category: "Produce" });
    const apple = makeItem({ id: "4", name: "Apple", price: 30, category: "Produce" });
    const milk = makeItem({ id: "5", name: "Milk", price: 120, category: "Dairy" });
    const { q, qa, click } = detail([banana, apple, milk, rice]);
    click("#group-by-aisle");
    expect(qa(".item-group-heading").map((heading) => heading.textContent)).toEqual(["Produce", "Dairy", "Other"]);
    const produceNames = () => [...qa(".item-group")[0].querySelectorAll(".name")].map((el) => el.textContent);
    expect(produceNames()).toEqual(["Banana", "Apple"]); // manual order within the aisle

    act(() => {
      const select = q<HTMLSelectElement>("#item-sort");
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!;
      setter.call(select, "name");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      select.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(produceNames()).toEqual(["Apple", "Banana"]);
  });

  it("shows planned-vs-budget alongside cart-vs-budget", () => {
    const { q } = setup({ state: stateWith([{ ...rice, checked: true }, eggs]), budget: 100, hash: "#/lists/list-1" });
    // Cart is exactly at budget (100), but the planned total (130) is already over.
    expect(q("#planned-budget-status").textContent).toContain("30");
    expect(q("#planned-budget-status").textContent).toContain("over (planned)");
  });

  it("shares the list as plain text", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const originalNavigator = window.navigator;
    Object.defineProperty(window, "navigator", { value: { share }, configurable: true });
    try {
      const { q } = detail([rice, eggs]);
      await act(async () => { q<HTMLButtonElement>("#share-list").click(); });
      expect(share).toHaveBeenCalledTimes(1);
      const shared = share.mock.calls[0][0] as { title?: string; text: string };
      expect(shared.title).toBe("My list");
      expect(shared.text).toContain("My list");
      expect(shared.text).toContain("Rice");
      expect(shared.text).toContain("Planned total");
    } finally {
      Object.defineProperty(window, "navigator", { value: originalNavigator, configurable: true });
    }
  });

  it("shows the budget row and opens the sheet from it", () => {
    const { q, click } = setup({ state: stateWith([{ ...rice, checked: true }]), budget: 500, hash: "#/lists/list-1" });
    expect(q("#budget-row").textContent).toContain("Trip budget · PHP\u00a0500");
    expect(q("#budget-status").textContent).toBe("PHP\u00a0400 left");
    click("#budget-row");
    expect(q<HTMLDialogElement>("#budget-sheet").open).toBe(true);
  });
});

describe("Settings and routing", () => {
  it("navigates with the bottom bar and marks the current tab", () => {
    const { q, click } = setup();
    expect(q("#nav-home").getAttribute("aria-current")).toBe("page");
    click("#nav-lists");
    expect(q("#lists-page")).not.toBeNull();
    expect(q("#nav-lists").getAttribute("aria-current")).toBe("page");
    click("#nav-history");
    expect(q("#history-page")).not.toBeNull();
    click("#nav-settings");
    expect(q("#settings-page")).not.toBeNull();
    expect(q("#nav-settings").getAttribute("aria-current")).toBe("page");
  });

  it("shows only Currency and About in Settings", () => {
    const { q, click } = setup();
    click("#nav-settings");
    expect(q("#settings-home").textContent).toContain("Currency");
    expect(q("#settings-home").textContent).toContain("About");
    expect(q("#open-receipts")).toBeNull();
    expect(q("#currency-value").textContent).toBe("PHP");
  });

  it("sets a monthly target and shows progress toward it on Home", () => {
    const receipt = makeReceipt({ id: "today", finishedAt: new Date().toISOString(), total: 250 });
    const { q, click, type, submit, saved } = setup({ state: makeState({ receipts: [receipt] }) });
    click("#nav-settings");
    click("#open-monthly-target");
    expect(q("#settings-title").textContent).toBe("Monthly target");

    type("#monthly-target-input", "-5");
    submit("#monthly-target-form");
    expect(q("#monthly-target-error").textContent).toContain("valid amount");
    expect(saved().monthlyBudgetTarget).toBeUndefined();

    type("#monthly-target-input", "1000");
    submit("#monthly-target-form");
    expect(saved().monthlyBudgetTarget).toBe(1000);
    expect(q("#monthly-target-value").textContent).toContain("1,000");

    click("#nav-home");
    expect(q('[aria-label="Progress toward monthly spending target"]').getAttribute("aria-valuenow")).toBe("25");
    expect(q("#monthly-target-text").textContent).toContain("250");
    expect(q("#monthly-target-text").textContent).toContain("1,000");
    expect(q("#monthly-target-text").textContent).toContain("750 left");

    click("#nav-settings");
    click("#open-monthly-target");
    click("#clear-monthly-target");
    expect(saved().monthlyBudgetTarget).toBeNull();
    click("#nav-home");
    expect(document.querySelector("#monthly-target-text")).toBeNull();
  });

  it("opens About, shows the version and links to the release", () => {
    const { q, click } = setup();
    click("#nav-settings");
    click("#open-about");
    expect(q("#settings-title").textContent).toBe("About");
    expect(q("#about-page").textContent).toContain(`v${version}`);
    expect(q<HTMLAnchorElement>("#about-page a").href).toBe(`https://github.com/JohnlyndelCastillo/grocery-android-app/releases#release-v${version}`);
    click("#close-settings");
    expect(q("#settings-title").textContent).toBe("Settings");
    click("#nav-home");
    expect(q("#home-page")).not.toBeNull();
  });

  it("returns to Home from Settings with the Home tab", () => {
    const { q, click } = setup({ hash: "#/settings" });
    click("#nav-home");
    expect(q("#home-page")).not.toBeNull();
  });

  it("redirects an unknown list to Lists with a notice", () => {
    const { q } = setup({ hash: "#/lists/missing" });
    expect(q("#lists-page")).not.toBeNull();
    expect(q<HTMLElement>("#notice-banner")!.hidden).toBe(false);
    expect(q("#notice-message").textContent).toContain("couldn’t be found");
  });

  it("redirects an unknown receipt to History with a notice", () => {
    const { q } = setup({ hash: "#/history/missing" });
    expect(q("#history-page")).not.toBeNull();
    expect(q("#notice-message").textContent).toContain("couldn’t be found");
  });

  it("supports a deep link straight to a list", () => {
    const { q } = setup({ state: stateWith(), hash: "#/lists/list-1" });
    expect(q("#list-detail-page")).not.toBeNull();
    expect(q("#list-detail-title").textContent).toBe("My list");
  });

  it("keeps the add form and tabs accessible at the designed sizes", () => {
    const { q } = setup({ state: stateWith(), hash: "#/lists/list-1" });
    expect(q<HTMLInputElement>("#new-name").placeholder).toBe("Add an item");
    expect(q("#add-form button").textContent?.trim()).toBe("Add");
    expect(q("#add-form button svg")).not.toBeNull();
    expect(q("#needed-tab").textContent).toBe("Still needed 2");
    expect(q("#cart-tab").textContent).toBe("In cart 0");
    expect(q("#needed-tab span.rounded-full")).toBeNull();
  });
});

describe("History", () => {
  const receipts = [
    makeReceipt({ id: "r1", storeName: "Market", finishedAt: "2026-11-20T10:00:00.000Z", total: 250, budget: 500, lines: [{ name: "Rice", qty: 2, price: 50 }, { name: "Milk", qty: 1, price: 150 }] }),
    makeReceipt({ id: "r2", listName: "Bakery run", finishedAt: "2026-11-02T10:00:00.000Z", total: 100, lines: [{ name: "Bread", qty: 1, price: 100 }] }),
    makeReceipt({ id: "r3", finishedAt: "2026-10-15T10:00:00.000Z", total: 75, lines: [] }),
  ];

  it("groups receipts by month with a monthly summary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 22, 12, 0, 0));
    try {
      const { q } = setup({ state: makeState({ receipts }), hash: "#/history" });
      expect(q("#history-page").textContent).toContain("History");
      expect(q("#receipts-list").textContent).toContain("Market");
      expect(q("#receipts-list").textContent).toContain("Bakery run");
      expect(q("#history-page").textContent).toContain("2 trips");
      expect(q("#history-page").textContent).toContain("PHP\u00a0350");
    } finally {
      vi.useRealTimers();
    }
  });

  it("searches receipts and switches between month and store views", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 22, 12, 0, 0));
    try {
      const { q, click, type } = setup({ state: makeState({ receipts }), hash: "#/history" });
      type("#history-search-controls-input", "bread");
      expect(q("#receipts-list").textContent).toContain("Bakery run");
      expect(q("#receipts-list").textContent).not.toContain("Market");

      type("#history-search-controls-input", "");
      click('[data-filter="this-month"]');
      expect(q("#receipts-list").textContent).toContain("Market");
      expect(q("#receipts-list").textContent).toContain("Bakery run");
      expect(q("#receipts-list").textContent).not.toContain("Shopping trip");

      click('[data-filter="by-store"]');
      expect(q('[aria-label="Market receipts"]')).not.toBeNull();
      expect(q('[aria-label="No store receipts"]')).not.toBeNull();
      expect(q("#history-page").textContent).toContain("2 trips");
      expect(q("#history-page").textContent).toContain("PHP\u00a0350");

      type("#history-search-controls-input", "no such receipt");
      expect(q("#receipts-no-results").textContent).toContain("No receipts match");
      expect(q(".history-summary").textContent).toContain("PHP\u00a0350");
      click("#receipts-no-results button");
      expect(q("#receipts-list").textContent).toContain("Market");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows an empty state with a way to start", () => {
    const { q, click } = setup({ hash: "#/history" });
    expect(q("#receipts-empty").textContent).toBe("No receipts yet.");
    click("#history-page .new-list");
    expect(q("#lists-page")).not.toBeNull();
  });

  it("opens a receipt and shows its lines and budget comparison", () => {
    const { q, click } = setup({ state: makeState({ receipts }), hash: "#/history" });
    click("#receipts-list button");
    expect(q("#receipt-detail-page")).not.toBeNull();
    expect(q("#receipt-total").textContent).toBe("PHP\u00a0250");
    expect(q("#receipt-detail").textContent).toContain("2 × PHP\u00a050");
    expect(q("#receipt-budget").textContent).toContain("PHP\u00a0500");
    expect(q("#receipt-budget").textContent).toContain("PHP\u00a0250");
  });

  it("shows unit, category and note on receipt lines", () => {
    const detailed = makeState({
      receipts: [makeReceipt({
        id: "r9", storeName: "Market",
        lines: [{ name: "Milk", qty: 1, price: 120, unit: "L", category: "Dairy", note: "low fat" }],
      })],
    });
    const { q, click } = setup({ state: detailed, hash: "#/history" });
    click("#receipts-list button");
    expect(q("#receipt-detail").textContent).toContain("L");
    expect(q("#receipt-detail").textContent).toContain("Dairy");
    expect(q("#receipt-detail").textContent).toContain("low fat");
  });

  it("repeats a trip directly from its receipt", () => {
    const { q, click, saved } = setup({ state: makeState({ receipts }), hash: "#/history" });
    click("#receipts-list button");
    expect(q("#receipt-detail-page")).not.toBeNull();
    click("#repeat-trip");
    expect(q<HTMLDialogElement>("#repeat-trip-dialog").open).toBe(true);
    expect(q("#repeat-trip-select")).not.toBeNull(); // opens preselected on this receipt
    click("#repeat-trip-confirm");
    expect(q("#list-detail-title").textContent).toBe("Repeat of Market");
    const repeated = saved().lists[saved().lists.length - 1];
    expect(repeated.items.map((item) => item.name)).toEqual(["Rice", "Milk"]);
    expect(repeated.items.every((item) => !item.checked)).toBe(true);
    expect(saved().receipts).toHaveLength(3); // the receipt itself is untouched
  });

  it("shows month-over-month insights, average trip, by-store breakdown and price changes", () => {
    const nowDate = new Date();
    const prevMonth = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 15, 12).toISOString();
    const insightReceipts = [
      makeReceipt({ id: "cur1", finishedAt: nowDate.toISOString(), total: 600, storeName: "Market", lines: [{ name: "Rice", qty: 1, price: 55 }] }),
      makeReceipt({ id: "cur2", finishedAt: nowDate.toISOString(), total: 200, storeName: "Bakery", lines: [{ name: "Bread", qty: 1, price: 200 }] }),
      makeReceipt({ id: "prev", finishedAt: prevMonth, total: 500, storeName: "Market", lines: [{ name: "Rice", qty: 1, price: 50 }] }),
    ];
    const { q, qa, click } = setup({ state: makeState({ receipts: insightReceipts }), hash: "#/history" });
    // Compact chart & delta stay visible while secondary details start collapsed.
    expect(q("#spending-insights").textContent).toContain("+60%");
    expect(q("#spending-insights").textContent).toContain("800"); // this month: 600 + 200
    expect(qa(".spending-chart .chart-col")).toHaveLength(6);
    expect(qa(".spending-chart .chart-col-current")[0].getAttribute("style")).toContain("height: 100%");
    expect(q("#insights-details")).toBeNull();

    // Tapping a previous month bar updates the readout.
    click(".spending-chart .chart-col:nth-child(5)");
    expect(q("#chart-selected-readout").textContent).toContain("500");

    // Expanding details reveals average trip, by-store breakdown, and price changes.
    click("#toggle-insights-details");
    const insights = q("#spending-insights").textContent ?? "";
    expect(insights).toContain("Average trip");
    expect(insights).toContain("400");
    const byStore = q("#spending-by-store").textContent ?? "";
    expect(byStore).toContain("Market");
    expect(byStore).toContain("600");
    expect(byStore).toContain("Bakery");
    const changes = q("#price-changes").textContent ?? "";
    expect(changes).toContain("Rice");
    expect(changes).toContain("10%");
    expect(qa("#spending-by-store .chart-bar")).not.toHaveLength(0);
    expect(q("#price-changes .price-delta").textContent).toContain("10%");
  });

  it("shows the last paid price on receipt lines", () => {
    const lastPaidReceipts = [
      makeReceipt({ id: "new", finishedAt: "2026-11-20T10:00:00.000Z", storeName: "Market", total: 55, lines: [{ name: "Rice", qty: 1, price: 55 }] }),
      makeReceipt({ id: "old", finishedAt: "2026-10-05T10:00:00.000Z", storeName: "Bakery", total: 50, lines: [{ name: "Rice", qty: 1, price: 50 }] }),
    ];
    const { q, click } = setup({ state: makeState({ receipts: lastPaidReceipts }), hash: "#/history" });
    click("#receipts-list button");
    expect(q("#receipt-detail").textContent).toContain("Last paid");
    expect(q("#receipt-detail").textContent).toContain("price up");
  });

  it("edits receipt metadata and adds a forgotten line", () => {
    const { q, click, type, saved } = setup({ state: makeState({ receipts }), hash: "#/history" });
    click("#receipts-list button"); // r1: Market, Rice+Milk, total 250
    click("#edit-receipt");
    expect(q<HTMLDialogElement>("#edit-receipt-dialog").open).toBe(true);
    type("#edit-receipt-store", "Corner shop");
    type("#edit-receipt-note", "weekly note");
    const metadataForm = q("#edit-receipt-store").closest("form")!;
    act(() => { metadataForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(saved().receipts[0].storeName).toBe("Corner shop");
    expect(saved().receipts[0].note).toBe("weekly note");
    expect(q("#receipt-context").textContent).toBe("Corner shop");
    expect(q("#receipt-note").textContent).toContain("weekly note");

    click("#edit-receipt");
    type("#add-line-name", "Eggs");
    type("#add-line-qty", "2");
    type("#add-line-price", "15");
    const lineForm = q("#add-line-name").closest("form")!;
    act(() => { lineForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(q("#receipt-edit-lines").textContent).toContain("Eggs");
    expect(q("#receipt-edit-total").textContent).toContain("280");
    act(() => { q<HTMLButtonElement>('[aria-label="Close edit receipt"]').click(); });
    expect(q("#receipt-detail").textContent).toContain("Eggs");
    expect(saved().receipts[0].lines).toHaveLength(3);
    expect(saved().receipts[0].total).toBe(280);
  });

  it("shares a receipt as plain text via the Web Share API", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const originalNavigator = window.navigator;
    Object.defineProperty(window, "navigator", { value: { share }, configurable: true });
    try {
      const { q, click } = setup({ state: makeState({ receipts }), hash: "#/history" });
      click("#receipts-list button");
      await act(async () => { q<HTMLButtonElement>("#share-receipt").click(); });
      expect(share).toHaveBeenCalledTimes(1);
      const shared = share.mock.calls[0][0] as { title?: string; text: string };
      expect(shared.text).toContain("Market");
      expect(shared.text).toContain("Rice");
      expect(shared.text).toContain("250");
    } finally {
      Object.defineProperty(window, "navigator", { value: originalNavigator, configurable: true });
    }
  });

  it("deletes a receipt only after confirming", () => {
    const { q, click, saved } = setup({ state: makeState({ receipts }), hash: "#/history" });
    click("#receipts-list button");
    click("#delete-receipt");
    expect(q<HTMLDialogElement>("#receipt-confirm-delete-dialog").open).toBe(true);
    click("#receipt-cancel-delete");
    expect(q("#receipt-detail")).not.toBeNull();
    expect(saved().receipts).toHaveLength(3);

    click("#delete-receipt");
    click("#receipt-confirm-delete");
    expect(saved().receipts.map((receipt) => receipt.id)).not.toContain("r1");
    expect(q("#history-page")).not.toBeNull();
  });
});
