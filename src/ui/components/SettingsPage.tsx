import { Check, ChevronLeft, ExternalLink } from "lucide-react";
import { version } from "../../../package.json";
import type { CurrencyCode } from "../../domain/types";
import { THEME_OPTIONS, type ThemeId } from "../../storage/theme";
import { ChevronIcon, SettingsGroup, SettingsRow } from "./SettingsGroup";

export type SettingsPageView = "settings" | "currency" | "theme" | "about";

interface SettingsPageProps {
  currency: CurrencyCode;
  theme: ThemeId;
  view: SettingsPageView;
  onCurrencyChange(currency: CurrencyCode): void;
  onThemeChange(theme: ThemeId): void;
  onViewChange(view: SettingsPageView): void;
}

const releaseUrl = `https://github.com/JohnlyndelCastillo/grocery-android-app/releases#release-v${version}`;
const titles: Record<SettingsPageView, string> = { settings: "Settings", currency: "Currency", theme: "Theme", about: "About" };
const currencyOptions: { code: CurrencyCode; label: string }[] = [
  { code: "PHP", label: "Philippine peso (PHP)" },
  { code: "VND", label: "Vietnamese đồng (VND)" },
  { code: "USD", label: "US dollar (USD)" },
];

export function SettingsPage({ currency, theme, view, onCurrencyChange, onThemeChange, onViewChange }: SettingsPageProps) {
  const activeThemeLabel = THEME_OPTIONS.find((option) => option.id === theme)?.label ?? "Forest";

  function handleBack() {
    onViewChange("settings");
  }

  return (
    <section id="settings-page" className="page settings-page" aria-labelledby="settings-title">
      {view === "settings" ? (
        <main key={view} id="screen-scroll" className="settings-panel-transition page-scroll min-h-0 flex-1">
          <h1 id="settings-title" className="page-heading settings-root-heading">Settings</h1>
          <div id="settings-home">
            <section className="settings-section" aria-labelledby="settings-preferences-heading">
              <h2 id="settings-preferences-heading" className="settings-section-heading">Preferences</h2>
              <SettingsGroup>
                <SettingsRow id="open-currency" onClick={() => onViewChange("currency")}>
                  <span>Currency</span>
                  <span className="flex items-center gap-2">
                    <span id="currency-value" className="text-body text-muted">{currency}</span>
                    <ChevronIcon />
                  </span>
                </SettingsRow>
                <SettingsRow id="open-theme" onClick={() => onViewChange("theme")}>
                  <span>Theme</span>
                  <span className="flex items-center gap-2">
                    <span id="theme-value" className="text-body text-muted">{activeThemeLabel}</span>
                    <ChevronIcon />
                  </span>
                </SettingsRow>
              </SettingsGroup>
              <p className="settings-section-note">Currency formats totals; theme changes app colors.</p>
            </section>
            <section className="settings-section" aria-labelledby="settings-app-heading">
              <h2 id="settings-app-heading" className="settings-section-heading">App</h2>
              <SettingsGroup>
                <SettingsRow id="open-about" onClick={() => onViewChange("about")}>
                  <span>About</span>
                  <span className="flex items-center gap-2">
                    <span className="text-label text-muted">v{version}</span>
                    <ChevronIcon />
                  </span>
                </SettingsRow>
              </SettingsGroup>
            </section>
          </div>
        </main>
      ) : (
        <>
          <header className="settings-header">
            <button id="close-settings" className="icon-button tap border-transparent bg-transparent text-muted" type="button" aria-label="Back to Settings" onClick={handleBack}>
              <ChevronLeft className="size-[1.125rem]" strokeWidth={2} aria-hidden="true" />
            </button>
            <h1 id="settings-title" className="settings-header-title text-title">{titles[view]}</h1>
          </header>

          <main key={view} id="screen-scroll" className="settings-panel-transition page-scroll min-h-0 flex-1">
            <div id="currency-page" className="pt-2" hidden={view !== "currency"}>
              <div role="radiogroup" aria-label="Currency">
                <SettingsGroup>
                  {currencyOptions.map(({ code, label }) => (
                    <SettingsRow key={code} id={`currency-option-${code}`} role="radio" checked={currency === code} onClick={() => onCurrencyChange(code)}>
                      <span>{label}</span>
                      {currency === code && (
                        <Check className="size-5 text-green" strokeWidth={2.5} aria-hidden="true" />
                      )}
                    </SettingsRow>
                  ))}
                </SettingsGroup>
              </div>
              <p id="currency-note" className="mx-4 mt-3 text-label text-muted">Changing currency updates formatting only. It doesn’t convert your amounts.</p>
            </div>

            <div id="theme-page" className="pt-2" hidden={view !== "theme"}>
              <div role="radiogroup" aria-label="Theme">
                <SettingsGroup>
                  {THEME_OPTIONS.map(({ id, label, swatch }) => (
                    <SettingsRow key={id} id={`theme-option-${id}`} role="radio" checked={theme === id} onClick={() => onThemeChange(id)}>
                      <span className="flex items-center gap-3">
                        <span className="theme-swatch" style={{ backgroundColor: swatch }} aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                      {theme === id && (
                        <Check className="size-5 text-green" strokeWidth={2.5} aria-hidden="true" />
                      )}
                    </SettingsRow>
                  ))}
                </SettingsGroup>
              </div>
              <p id="theme-note" className="mx-4 mt-3 text-label text-muted">Each theme adapts automatically to your device’s light or dark mode.</p>
            </div>

            <div id="about-page" className="pt-2" hidden={view !== "about"}>
              <SettingsGroup>
                <SettingsRow>
                  <span>Version</span>
                  <strong className="num text-body font-semibold text-muted">v{version}</strong>
                </SettingsRow>
                <SettingsRow href={releaseUrl}>
                  <span>What’s new</span>
                  <ExternalLink className="size-5 shrink-0 text-muted" strokeWidth={2} aria-hidden="true" />
                </SettingsRow>
              </SettingsGroup>
            </div>
          </main>
        </>
      )}
    </section>
  );
}
