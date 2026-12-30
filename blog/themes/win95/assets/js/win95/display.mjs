import { displayKey, displaySettings, paintDisplay, readDisplay, schemes } from "./core/display.mjs";

export function bindDisplay(dialog, close) {
  const form = dialog.querySelector("form");
  const { scheme, desktop, motion } = form.elements;
  const preview = dialog.querySelector(".display-preview");
  const swatches = dialog.querySelector(".display-swatches");
  const apply = dialog.querySelector("[data-display-apply]");
  const status = dialog.querySelector('[role="status"]');
  let saved = displaySettings();
  let temporary = false;
  try {
    saved = readDisplay(localStorage.getItem(displayKey));
  } catch {
    temporary = true;
  }
  const render = () => {
    paintDisplay(preview, { scheme: scheme.value, desktop: desktop.value });
    for (const swatch of swatches.children) {
      swatch.setAttribute("aria-pressed", String(swatch.value === desktop.value));
    }
    apply.disabled = saved.scheme === scheme.value && saved.desktop === desktop.value && saved.motion === motion.checked;
    status.textContent = temporary ? "Changes last for this page only." : "";
  };
  const load = settings => {
    scheme.value = settings.scheme;
    desktop.value = settings.desktop;
    motion.checked = settings.motion;
    render();
  };
  for (const [key, { name }] of Object.entries(schemes)) scheme.add(new Option(name, key));
  const colours = {
    Black: "#000000", Navy: "#000080", Teal: "#008080", Green: "#008000",
    Maroon: "#800000", Purple: "#800080", Olive: "#808000", Grey: "#808080",
    Silver: "#c0c0c0", White: "#ffffff"
  };
  for (const [name, value] of Object.entries(colours)) {
    const button = document.createElement("button");
    button.type = "button";
    button.value = value;
    button.style.backgroundColor = value;
    button.title = name;
    button.setAttribute("aria-label", name);
    button.addEventListener("click", () => {
      desktop.value = value;
      render();
    });
    swatches.append(button);
  }
  const commit = () => {
    saved = displaySettings({ scheme: scheme.value, desktop: desktop.value, motion: motion.checked });
    paintDisplay(document.documentElement, saved);
    try {
      localStorage.setItem(displayKey, JSON.stringify(saved));
      temporary = false;
    } catch {
      temporary = true;
    }
    render();
    if (!temporary) status.textContent = "Saved on this browser.";
  };
  scheme.addEventListener("change", () => load(displaySettings({ scheme: scheme.value, motion: motion.checked })));
  desktop.addEventListener("input", render);
  motion.addEventListener("change", render);
  dialog.querySelector("[data-display-defaults]").addEventListener("click", () => load(displaySettings()));
  dialog.querySelectorAll("[data-display-cancel]").forEach(button => button.addEventListener("click", close));
  apply.addEventListener("click", () => {
    commit();
    scheme.focus();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!apply.disabled) commit();
    close();
  });
  window.addEventListener("storage", event => {
    if (event.key !== displayKey && event.key !== null) return;
    const editing = dialog.classList.contains("is-open") && !apply.disabled;
    saved = readDisplay(event.newValue);
    paintDisplay(document.documentElement, saved);
    if (editing) render();
    else load(saved);
  });
  return () => {
    load(saved);
    scheme.focus();
  };
}
