import { afterEach, describe, expect, it, vi } from "vitest";
import { makeMoney } from "../../src/ui/format";
import { formatListAsText, formatReceiptAsText, shareOrCopyText } from "../../src/ui/share";
import { makeItem, makeList, makeReceipt } from "../helpers/appState";

const originalNavigator = globalThis.navigator;

function stubNavigator(value: unknown) {
  Object.defineProperty(globalThis, "navigator", { value, configurable: true });
}

afterEach(() => {
  stubNavigator(originalNavigator);
  vi.restoreAllMocks();
});

describe("share text formatting", () => {
  it("formats a list as clean plain text with totals", () => {
    const list = makeList("Weekly", [
      makeItem({ id: "1", name: "Rice", qty: 2, price: 50, unit: "kg", category: "Pantry" }),
      makeItem({ id: "2", name: "Eggs", qty: 1, price: 30, checked: true }),
    ]);
    const text = formatListAsText(list, "Market", makeMoney("PHP"));
    expect(text).toContain("Weekly (Market)");
    expect(text).toContain("- Rice x2 (kg, Pantry): PHP\u00a0100");
    expect(text).toContain("- Eggs x1: PHP\u00a030");
    expect(text).toContain("Planned total: PHP\u00a0130");
    expect(text).toContain("In cart: PHP\u00a030");
  });

  it("formats a receipt with its budget outcome and note", () => {
    const receipt = makeReceipt({
      id: "r1",
      storeName: "Market",
      note: "weekly",
      total: 120,
      budget: 100,
      lines: [{ name: "Rice", qty: 2, price: 60, unit: "kg" }],
    });
    const text = formatReceiptAsText(receipt);
    expect(text).toContain("Receipt - Market");
    expect(text).toContain("Note: weekly");
    expect(text).toContain("- Rice x2 (kg): PHP\u00a0120");
    expect(text).toContain("Total: PHP\u00a0120");
    expect(text).toContain("Trip budget: PHP\u00a0100");
    expect(text).toContain("Over by: PHP\u00a020");
  });
});

describe("shareOrCopyText", () => {
  it("uses the Web Share API when available", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share });
    await expect(shareOrCopyText("hello", "Title")).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Title", text: "hello" });
  });

  it("reports dismissed when the share sheet is cancelled", async () => {
    const abort = new Error("cancelled");
    abort.name = "AbortError";
    stubNavigator({ share: vi.fn().mockRejectedValue(abort) });
    await expect(shareOrCopyText("hello")).resolves.toBe("dismissed");
  });

  it("falls back to the clipboard when sharing fails or is unavailable", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share: vi.fn().mockRejectedValue(new Error("nope")), clipboard: { writeText } });
    await expect(shareOrCopyText("hello")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("hello");

    stubNavigator({ clipboard: { writeText } });
    await expect(shareOrCopyText("again")).resolves.toBe("copied");
  });

  it("fails when neither sharing nor clipboard is available", async () => {
    stubNavigator({});
    await expect(shareOrCopyText("hello")).resolves.toBe("failed");
    stubNavigator({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    await expect(shareOrCopyText("hello")).resolves.toBe("failed");
  });
});
