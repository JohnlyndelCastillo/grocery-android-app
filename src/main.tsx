import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans";
import "./styles/style.css";
import { createIndexedDbStorageAdapter } from "./storage/indexedDb";
import { applyTheme, loadTheme } from "./storage/theme";
import { App } from "./ui/App";

applyTheme(loadTheme());

const storage = createIndexedDbStorageAdapter();

async function boot() {
  await storage.hydrate();

  // Flush debounced IndexedDB writes before Android/browser suspends the page.
  const flush = () => { void storage.flush(); };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);

  createRoot(document.querySelector<HTMLDivElement>("#app")!).render(
    <StrictMode>
      <App storage={storage} />
    </StrictMode>,
  );
}

void boot();
