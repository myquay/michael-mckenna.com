import { displayKey, paintDisplay, readDisplay } from "./core/display.mjs";

// Apply the saved colours before the first paint, including direct article visits.
try {
  const saved = localStorage.getItem(displayKey);
  if (saved) paintDisplay(document.documentElement, readDisplay(saved));
} catch {
  // Keep the stylesheet defaults when storage is unavailable.
}
