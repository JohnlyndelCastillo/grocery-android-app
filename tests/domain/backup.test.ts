import { describe, expect, it } from "vitest";
import { buildBackupJson, mergeStates, parseBackupJson, receiptsToCsv, summarizeBackup } from "../../src/domain/backup";
import type { AppStateV2, Receipt } from "../../src/domain/types";

const baseState = (): AppStateV2 => ({
  schemaVersion: 2,
  stores: [{ id: "s1", name: "Market", color: "#2d6a4f" }],
  lists: [
    {
      id: "l1",
      name: "Weekly",
      storeId: "s1",
      items: [{ id: "i1", name: "Milk", qty: 2, price: 90, checked: false, unit: "L" }],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-02T00:00:00.000Z",
      lastShoppedAt: null,
      archivedAt: null,
    },
  ],
  receipts: [
    {
      id: "r1",
      finishedAt: "2026-11-02T10:00:00.000Z",
      currency: "PHP",
      total: 180,
      budget: 500,
      remainingBudgetAtTime: 320,
      storeName: "Market",
      listName: "Weekly",
      lines: [{ name: "Milk", qty: 2, price: 90, unit: "L" }],
    },
  ],
  activeListId: "l1",
  monthlyBudgetTarget: 5000,
});

describe("backup", () => {
  it("round-trips full app state and preferences as JSON", () => {
    const state = baseState();
    const raw = buildBackupJson(state, { currency: "USD", theme: "ocean" }, new Date("2026-12-27T10:00:00.000Z"));
    const parsed = parseBackupJson(raw);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state).toEqual(state);
    expect(parsed.preferences).toEqual({ currency: "USD", theme: "ocean" });
    expect(parsed.exportedAt).toBe("2026-12-27T10:00:00.000Z");
  });

  it("accepts raw AppStateV2 JSON without preferences", () => {
    const state = baseState();
    const parsed = parseBackupJson(JSON.stringify(state));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.lists).toHaveLength(1);
    expect(parsed.preferences).toEqual({});
    expect(parsed.exportedAt).toBeNull();
  });

  it("rejects malformed JSON and invalid schemas", () => {
    expect(parseBackupJson("{not json").ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ schemaVersion: 1, lists: [] })).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ hello: "world" })).ok).toBe(false);
  });

  it("merges incoming state without overwriting existing records", () => {
    const current = baseState();
    const incoming: AppStateV2 = {
      schemaVersion: 2,
      stores: [
        { id: "s1", name: "Renamed Market", color: "#000000" },
        { id: "s2", name: "Bakery", color: "#b56576" },
      ],
      lists: [
        { ...current.lists[0]!, name: "Overwritten Weekly" },
        {
          id: "l2",
          name: "Bread run",
          storeId: "s2",
          items: [],
          createdAt: "2026-11-05T00:00:00.000Z",
          updatedAt: "2026-11-05T00:00:00.000Z",
          lastShoppedAt: null,
          archivedAt: null,
        },
      ],
      receipts: [
        { ...current.receipts[0]!, total: 999 },
        {
          id: "r2",
          finishedAt: "2026-11-06T12:00:00.000Z",
          currency: "PHP",
          total: 120,
          budget: null,
          storeName: "Bakery",
          lines: [{ name: "Baguette", qty: 1, price: 120 }],
        },
      ],
      activeListId: "l2",
      monthlyBudgetTarget: 8000,
    };

    const merged = mergeStates(current, incoming);
    expect(merged.stores.map((s) => s.name)).toEqual(["Market", "Bakery"]);
    expect(merged.lists.map((l) => l.name)).toEqual(["Weekly", "Bread run"]);
    expect(merged.receipts.map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(merged.receipts.find((r) => r.id === "r1")?.total).toBe(180);
    expect(merged.activeListId).toBe("l1");
    expect(merged.monthlyBudgetTarget).toBe(5000);
  });

  it("summarizes total and new entities for import preview", () => {
    const current = baseState();
    const incoming: AppStateV2 = {
      ...current,
      lists: [
        ...current.lists,
        {
          id: "l2",
          name: "New",
          storeId: null,
          items: [],
          createdAt: "2026-11-05T00:00:00.000Z",
          updatedAt: "2026-11-05T00:00:00.000Z",
          lastShoppedAt: null,
          archivedAt: null,
        },
      ],
    };

    expect(summarizeBackup(current, incoming, { currency: "PHP" })).toEqual({
      lists: 2,
      newLists: 1,
      stores: 1,
      newStores: 0,
      receipts: 1,
      newReceipts: 0,
      hasPreferences: true,
    });
  });

  it("exports receipts as RFC 4180 CSV with escaped cells", () => {
    const receipts: Receipt[] = [
      {
        id: "r1",
        finishedAt: "2026-11-02T10:00:00.000Z",
        currency: "PHP",
        total: 180,
        budget: 500,
        remainingBudgetAtTime: 320,
        storeName: 'Fresh, "Local" Market',
        listName: "Weekly",
        note: "Line 1\nLine 2",
        lines: [{ name: "Milk", qty: 2, price: 90, unit: "L" }],
      },
    ];

    const csv = receiptsToCsv(receipts);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Date,Store,List,Currency,Total,Budget,Remaining budget,Item count,Items,Note");
    expect(csv).toContain('"Fresh, ""Local"" Market"');
    expect(csv).toContain('"Line 1\nLine 2"');
    expect(csv).toContain("Milk (2 L x 90)");
  });
});
