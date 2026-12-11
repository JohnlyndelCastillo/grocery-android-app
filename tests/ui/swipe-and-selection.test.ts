import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Item } from "../../src/domain/types";
import { makeItem, makeList, makeState, makeStorage } from "../helpers/appState";
import { mountApp } from "../helpers/mountApp";

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});

const rice: Item = makeItem({ id: "1", name: "Rice", qty: 2, price: 50, checked: false });
const eggs: Item = makeItem({ id: "2", name: "Eggs", qty: 1, price: 30, checked: false });

let unmount = () => {};
afterEach(() => {
  act(() => unmount());
  document.body.replaceChildren();
  window.location.hash = "";
});

function setup(items: Item[]) {
  const test = makeStorage(makeState({ lists: [makeList("My list", items)], activeListId: "list-1" }));
  window.location.hash = "#/lists/list-1";
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  act(() => { unmount = mountApp(root, test.storage); });
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const click = (sel: string) => act(() => q<HTMLElement>(sel).click());
  return { q, qa, click, storage: test.storage, saved: test.saved };
}

function touch(el: Element, type: "touchstart" | "touchmove" | "touchend", x: number, y = 0) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const point = { clientX: x, clientY: y };
  Object.assign(event, { touches: type === "touchend" ? [] : [point], changedTouches: [point] });
  act(() => { el.dispatchEvent(event); });
  return event;
}
const swipe = (el: Element, from: number, to: number) => {
  touch(el, "touchstart", from);
  touch(el, "touchmove", to);
  touch(el, "touchend", to);
};
const isSwiped = (li: Element) => li.getAttribute("data-swiped") === "true";

describe("swipe", () => {
  it("keeps the delete action hidden until a row is swiped open", () => {
    const { q } = setup([rice]);
    const li = q<HTMLLIElement>("#list li");
    const button = q<HTMLButtonElement>(".swipe-delete");

    expect(button.getAttribute("aria-hidden")).toBe("true");
    expect(button.tabIndex).toBe(-1);
    swipe(li, 200, 120);
    expect(button.getAttribute("aria-hidden")).toBe("false");
    expect(button.tabIndex).toBe(0);
    swipe(li, 120, 200);
    expect(button.getAttribute("aria-hidden")).toBe("true");
    expect(button.tabIndex).toBe(-1);
  });

  it("opens on a left swipe, closes on a right swipe or a tap on the row", () => {
    const { q } = setup([rice]);
    const li = q<HTMLLIElement>("#list li");
    swipe(li, 200, 120);
    expect(isSwiped(li)).toBe(true);
    swipe(li, 120, 200);
    expect(isSwiped(li)).toBe(false);
    swipe(li, 200, 120);
    act(() => li.querySelector<HTMLElement>(".name")!.click());
    expect(isSwiped(li)).toBe(false);
  });

  it("a right swipe closes an open delete action without checking the item", () => {
    const { q } = setup([rice]);
    const li = q<HTMLLIElement>("#list li");
    swipe(li, 220, 140);
    expect(isSwiped(li)).toBe(true);
    swipe(li, 140, 220);
    expect(isSwiped(li)).toBe(false);
    expect(q<HTMLInputElement>('.item-check[aria-label="Mark Rice as in cart"]').checked).toBe(false);
    expect(q("#cart-tab").getAttribute("aria-selected")).toBe("false");
  });

  it("a right swipe checks a row when no delete action is open", () => {
    const { q, saved } = setup([rice]);
    const li = q<HTMLLIElement>("#list li");
    swipe(li, 120, 200);

    expect(saved().lists[0].items).toEqual([
      expect.objectContaining({ id: "1", checked: true }),
    ]);
    expect(q("#cart-tab").getAttribute("aria-selected")).toBe("false");
    expect(q("#list").textContent).not.toContain("Rice");
  });

  it("only one row is open at a time", () => {
    const { qa } = setup([rice, eggs]);
    const [first, second] = qa<HTMLLIElement>("#list li");
    swipe(first, 200, 120);
    swipe(second, 200, 120);
    expect(isSwiped(first)).toBe(false);
    expect(isSwiped(second)).toBe(true);
  });

  it("stays open while the row re-renders from a quantity edit", () => {
    const { q } = setup([rice]);
    swipe(q("#list li"), 200, 120);
    act(() => {
      const qty = q<HTMLInputElement>(".qty");
      qty.value = "5";
      qty.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(isSwiped(q("#list li"))).toBe(true);
  });

  it("only cancels a touchmove while the browser still allows it", () => {
    const { q } = setup([rice]);
    const li = q<HTMLLIElement>("#list li");
    const move = (x: number, cancelable: boolean) => {
      const event = new Event("touchmove", { bubbles: true, cancelable });
      Object.assign(event, { touches: [{ clientX: x, clientY: 0 }], changedTouches: [{ clientX: x, clientY: 0 }] });
      const prevent = vi.spyOn(event, "preventDefault");
      act(() => { li.dispatchEvent(event); });
      return prevent;
    };
    touch(li, "touchstart", 200);
    expect(move(150, true)).toHaveBeenCalled();      // normal swipe: we take over the gesture
    expect(move(120, false)).not.toHaveBeenCalled(); // browser is already scrolling: leave it alone
  });

  it("ignores swipes in select mode", () => {
    const { q, click } = setup([rice]);
    click("#toggle-select");
    swipe(q("#list li"), 200, 100);
    expect(isSwiped(q("#list li"))).toBe(false);
  });

  it("takes its touch listeners off when the row goes away", () => {
    const { q, click } = setup([rice, eggs]);
    const li = q<HTMLLIElement>("#list li");
    const remove = vi.spyOn(li, "removeEventListener");
    click('.del[aria-label="Delete Rice"]');
    expect(remove.mock.calls.map(([type]) => type).sort()).toEqual(["touchend", "touchmove", "touchstart"]);
  });
});

describe("delete dialog + selection", () => {
  it("Esc on the dialog closes it and forgets the pending single delete", () => {
    const { q, click } = setup([rice, eggs]);
    act(() => q<HTMLButtonElement>('.swipe-delete[aria-label="Delete Rice"]').click());
    expect(q<HTMLDialogElement>("#confirm-delete-dialog").open).toBe(true);
    act(() => { q("#confirm-delete-dialog").dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(q<HTMLDialogElement>("#confirm-delete-dialog").open).toBe(false);

    click("#toggle-select");
    act(() => q<HTMLInputElement>('.select-item[aria-label="Select Eggs for deletion"]').click());
    click("#delete-selected");
    click("#confirm-delete");
    expect(q("#list").textContent).toContain("Rice");
    expect(q("#list").textContent).not.toContain("Eggs");
  });

  it("checking an item in select mode drops it from the selection", () => {
    const { q, click } = setup([rice, eggs]);
    click("#toggle-select");
    act(() => q<HTMLInputElement>('.select-item[aria-label="Select Rice for deletion"]').click());
    expect(q("#delete-selected").textContent).toContain("(1)");
    act(() => q<HTMLInputElement>('input[aria-label="Mark Rice as in cart"]').click());
    expect(q("#delete-selected").textContent).toBe("Delete selected");
    expect(q<HTMLButtonElement>("#delete-selected").disabled).toBe(true);
  });
});
