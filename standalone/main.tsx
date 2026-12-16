// Standalone entry for free static hosting (GitHub Pages / Cloudflare Pages).
// Use this instead of client/src/main.tsx (which is the Muse artifact shell).
// The app itself (client/src/App.tsx + lib/core.ts) is identical either way:
// all data stays in the visitor's browser via localStorage.
// Premium fintech UI (hero, floating nav, sheets, dark mode) comes from the
// shared App.tsx + theme.css — keep this entry in sync when pushing to GitHub.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../client/src/App";
import "../client/src/theme.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root element");

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
