import { arrangeWindows } from "./core/geometry.mjs";

export function planLayout(mode, visible, viewport) {
  const minimize = mode === "minimize";
  const items = visible.filter(({ capabilities: caps }) => minimize
    ? caps?.minimize !== false
    : caps?.move !== false && !caps?.fixedSize);
  if (minimize) return items.length ? { mode, items } : null;
  if (items.length < 2) return null;
  const bounds = arrangeWindows(items, viewport, mode);
  return bounds ? { mode, items, bounds } : null;
}

export function applyLayout({ mode, items, bounds }, activeWindowId) {
  const windows = new Map();
  items.forEach((item, index) => {
    const { x, y, width, height, z, state, previousState, restoreBounds } = item;
    windows.set(item.id, { x, y, width, height, z, state, previousState, restoreBounds });
    if (mode === "minimize") {
      item.previousState = state;
      item.state = "minimized";
    } else {
      Object.assign(item, bounds[index], { state: "normal", restoreBounds: bounds[index] });
    }
  });
  const label = mode === "minimize" ? "Minimize All" : mode === "cascade" ? "Cascade" : "Tile";
  return { windows, activeWindowId, label };
}

export function undoLayout(saved, windows) {
  for (const [id, snapshot] of saved.windows) {
    if (windows[id]) Object.assign(windows[id], snapshot);
  }
  return saved.activeWindowId;
}

const defaults = { onTop: true, autoHide: false, smallIcons: false, clock: true };
const preferenceKey = "michael95.taskbar";

export function taskbarPreferences(raw) {
  const options = { ...defaults };
  try {
    const stored = JSON.parse(raw);
    for (const key of Object.keys(defaults)) {
      if (typeof stored?.[key] === "boolean") options[key] = stored[key];
    }
  } catch { /* Ignore an invalid saved preference. */ }
  return options;
}

export function bindTaskbarProperties({ compact, clearHistory, relayout }) {
  const dialog = document.getElementById("taskbar-properties");
  const form = dialog.querySelector("form");
  const fields = form.elements;
  const apply = form.querySelector("[data-apply]");
  let raw;
  try { raw = localStorage.getItem(preferenceKey); } catch { /* Storage unavailable. */ }
  const options = taskbarPreferences(raw);
  const render = () => {
    const root = document.documentElement;
    root.classList.toggle("small-start", options.smallIcons);
    root.classList.toggle("hide-taskbar", !compact.matches && options.autoHide);
    root.classList.toggle("lower-taskbar", !compact.matches && !options.onTop);
    document.getElementById("tray-time-button").hidden = !options.clock;
  };
  const syncMode = () => {
    fields.autoHide.disabled = fields.onTop.disabled = compact.matches;
    render();
  };
  syncMode();
  compact.addEventListener("change", syncMode);
  const commit = () => {
    const boundsChanged = options.onTop !== fields.onTop.checked || options.autoHide !== fields.autoHide.checked;
    for (const key of Object.keys(options)) options[key] = fields[key].checked;
    try { localStorage.setItem(preferenceKey, JSON.stringify(options)); } catch { /* Session only. */ }
    if (fields.clearHistory.checked) clearHistory();
    fields.clearHistory.checked = false;
    apply.disabled = true;
    render();
    if (boundsChanged) relayout();
  };
  form.addEventListener("change", () => { apply.disabled = false; });
  form.addEventListener("submit", commit);
  apply.addEventListener("click", commit);
  for (const button of form.querySelectorAll("[data-cancel]")) {
    button.addEventListener("click", () => dialog.close());
  }
  return () => {
    for (const key of Object.keys(options)) fields[key].checked = options[key];
    fields.clearHistory.checked = false;
    apply.disabled = true;
    dialog.showModal();
  };
}

// One shared tip outside the scrolling strips, including for keyboard focus.
export function bindShellTips() {
  const tip = document.getElementById("shell-tip");
  let timer;
  const hide = () => {
    clearTimeout(timer);
    tip.hidden = true;
  };
  const show = event => {
    const target = event.target.closest("[data-tip]");
    if (!target || target.contains(event.relatedTarget) || event.pointerType === "touch") return;
    hide();
    const label = target.querySelector("span");
    if (label && label.clientWidth && label.scrollWidth <= label.clientWidth) return;
    timer = setTimeout(() => {
      if (!target.getClientRects().length || !target.matches(":hover, :focus-visible")) return;
      const rect = target.getBoundingClientRect();
      tip.textContent = target.dataset.tip;
      tip.hidden = false;
      tip.style.left = Math.max(2, Math.min(rect.left, innerWidth - tip.offsetWidth - 4)) + "px";
      const top = rect.top - tip.offsetHeight - 3;
      tip.style.top = (top < 2 ? rect.bottom + 3 : top) + "px";
    }, 450);
  };
  for (const type of ["pointerover", "focusin"]) document.addEventListener(type, show);
  for (const type of ["pointerout", "focusout"]) document.addEventListener(type, event => {
    const target = event.target.closest("[data-tip]");
    if (target && !target.contains(event.relatedTarget)) hide();
  });
  for (const type of ["keydown", "pointerdown", "scroll"]) document.addEventListener(type, hide, true);
  window.addEventListener("resize", hide);
}
