export type ThemeId = "forest" | "ocean" | "berry" | "graphite";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: "forest", label: "Forest", swatch: "#1b382b" },
  { id: "ocean", label: "Ocean", swatch: "#1e4b6e" },
  { id: "berry", label: "Berry", swatch: "#6e2c4f" },
  { id: "graphite", label: "Graphite", swatch: "#2c2e33" },
];

const THEME_KEY = "grocery-theme-v1";

export const isTheme = (value: unknown): value is ThemeId =>
  value === "forest" || value === "ocean" || value === "berry" || value === "graphite";

export function loadTheme(store: Pick<Storage, "getItem"> = localStorage): ThemeId {
  try {
    const raw = store.getItem(THEME_KEY);
    return isTheme(raw) ? raw : "forest";
  } catch {
    return "forest";
  }
}

export function saveTheme(theme: ThemeId, store: Pick<Storage, "setItem"> = localStorage): void {
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
    // Blocked storage: the theme still applies for this session.
  }
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document === "undefined") return;
  if (theme === "forest") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
