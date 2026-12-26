import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans";
import "./styles/style.css";
import { createLocalStorageAdapter } from "./storage/storage";
import { applyTheme, loadTheme } from "./storage/theme";
import { App } from "./ui/App";

applyTheme(loadTheme());

// One storage adapter for the whole app; swap it here for IndexedDB / Capacitor Preferences later.
const storage = createLocalStorageAdapter();

createRoot(document.querySelector<HTMLDivElement>("#app")!).render(
  <StrictMode>
    <App storage={storage} />
  </StrictMode>,
);
