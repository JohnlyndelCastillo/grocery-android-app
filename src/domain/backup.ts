import { isAppStateV2 } from "../storage/storage";
import { isCurrency } from "../storage/currency";
import { isTheme, type ThemeId } from "../storage/theme";
import type { AppStateV2, CurrencyCode, Receipt } from "./types";

export interface BackupPreferences {
  currency?: CurrencyCode;
  theme?: ThemeId;
}

/**
 * Backup JSON extends `AppStateV2` directly so it passes `isAppStateV2` and can
 * also carry optional UI preferences (`currency`, `theme`).
 */
export interface BackupPayload extends AppStateV2 {
  exportedAt?: string;
  preferences?: BackupPreferences;
}

export type ParseBackupResult =
  | { ok: true; state: AppStateV2; preferences: BackupPreferences; exportedAt: string | null }
  | { ok: false; error: string };

export interface BackupSummary {
  lists: number;
  newLists: number;
  stores: number;
  newStores: number;
  receipts: number;
  newReceipts: number;
  hasPreferences: boolean;
}

function sanitizePreferences(raw: unknown): BackupPreferences {
  if (typeof raw !== "object" || raw === null) return {};
  const prefs = raw as Record<string, unknown>;
  const result: BackupPreferences = {};
  if (isCurrency(prefs.currency)) result.currency = prefs.currency;
  if (isTheme(prefs.theme)) result.theme = prefs.theme;
  return result;
}

export function buildBackupJson(state: AppStateV2, preferences: BackupPreferences = {}, now: Date = new Date()): string {
  const payload: BackupPayload = {
    schemaVersion: 2,
    lists: state.lists,
    stores: state.stores,
    receipts: state.receipts,
    activeListId: state.activeListId,
    ...(state.monthlyBudgetTarget !== undefined ? { monthlyBudgetTarget: state.monthlyBudgetTarget } : {}),
    exportedAt: now.toISOString(),
    preferences,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(raw: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }

  if (!isAppStateV2(parsed)) {
    return { ok: false, error: "This file does not match the Grocery List backup format." };
  }

  const record = parsed as BackupPayload;
  const state: AppStateV2 = {
    schemaVersion: 2,
    lists: record.lists,
    stores: record.stores,
    receipts: record.receipts,
    activeListId: record.activeListId,
    ...(record.monthlyBudgetTarget !== undefined ? { monthlyBudgetTarget: record.monthlyBudgetTarget } : {}),
  };

  return {
    ok: true,
    state,
    preferences: sanitizePreferences(record.preferences),
    exportedAt: typeof record.exportedAt === "string" ? record.exportedAt : null,
  };
}

/**
 * Merges an incoming backup into the current app state without overwriting
 * existing records that share the same id.
 */
export function mergeStates(current: AppStateV2, incoming: AppStateV2): AppStateV2 {
  const existingStoreIds = new Set(current.stores.map((store) => store.id));
  const mergedStores = [
    ...current.stores,
    ...incoming.stores.filter((store) => !existingStoreIds.has(store.id)),
  ];

  const existingListIds = new Set(current.lists.map((list) => list.id));
  const mergedLists = [
    ...current.lists,
    ...incoming.lists.filter((list) => !existingListIds.has(list.id)),
  ];

  const existingReceiptIds = new Set(current.receipts.map((receipt) => receipt.id));
  const mergedReceipts = [
    ...current.receipts,
    ...incoming.receipts.filter((receipt) => !existingReceiptIds.has(receipt.id)),
  ].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  const liveLists = mergedLists.filter((list) => list.archivedAt === null);
  const activeListId = liveLists.some((list) => list.id === current.activeListId)
    ? current.activeListId
    : liveLists.some((list) => list.id === incoming.activeListId)
      ? incoming.activeListId
      : [...liveLists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id ?? null;

  const monthlyBudgetTarget =
    current.monthlyBudgetTarget !== undefined && current.monthlyBudgetTarget !== null
      ? current.monthlyBudgetTarget
      : incoming.monthlyBudgetTarget;

  return {
    schemaVersion: 2,
    lists: mergedLists,
    stores: mergedStores,
    receipts: mergedReceipts,
    activeListId,
    ...(monthlyBudgetTarget !== undefined ? { monthlyBudgetTarget } : {}),
  };
}

export function summarizeBackup(
  current: AppStateV2,
  incoming: AppStateV2,
  preferences: BackupPreferences = {},
): BackupSummary {
  const existingListIds = new Set(current.lists.map((list) => list.id));
  const existingStoreIds = new Set(current.stores.map((store) => store.id));
  const existingReceiptIds = new Set(current.receipts.map((receipt) => receipt.id));

  return {
    lists: incoming.lists.length,
    newLists: incoming.lists.filter((list) => !existingListIds.has(list.id)).length,
    stores: incoming.stores.length,
    newStores: incoming.stores.filter((store) => !existingStoreIds.has(store.id)).length,
    receipts: incoming.receipts.length,
    newReceipts: incoming.receipts.filter((receipt) => !existingReceiptIds.has(receipt.id)).length,
    hasPreferences: preferences.currency !== undefined || preferences.theme !== undefined,
  };
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Exports receipts as RFC 4180 CSV suitable for Excel, Google Sheets, and LibreOffice.
 */
export function receiptsToCsv(receipts: Receipt[]): string {
  const header = ["Date", "Store", "List", "Currency", "Total", "Budget", "Remaining budget", "Item count", "Items", "Note"];
  const rows = [...receipts]
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .map((receipt) => {
      const itemsSummary = receipt.lines
        .map((line) => `${line.name} (${line.qty}${line.unit ? ` ${line.unit}` : ""} x ${line.price})`)
        .join("; ");
      return [
        receipt.finishedAt,
        receipt.storeName ?? "",
        receipt.listName ?? "",
        receipt.currency,
        receipt.total,
        receipt.budget ?? "",
        receipt.remainingBudgetAtTime ?? "",
        receipt.lines.length,
        itemsSummary,
        receipt.note ?? "",
      ].map(csvCell).join(",");
    });
  return [header.join(","), ...rows].join("\r\n");
}
