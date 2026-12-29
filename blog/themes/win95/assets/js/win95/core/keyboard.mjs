// Use rendered positions so rearranged icons, wrapped rows and responsive grids
// navigate in the direction the user sees, independent of source order.
export function navigationTarget(items, current, key) {
  if (key === "Home") return items[0];
  if (key === "End") return items.at(-1);
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const sign = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  const origin = current.getBoundingClientRect();
  let next = current;
  let best = Infinity;
  for (const item of items) {
    if (item === current) continue;
    const box = item.getBoundingClientRect();
    const dx = box.left - origin.left;
    const dy = box.top - origin.top;
    const forward = sign * (horizontal ? dx : dy);
    const across = Math.abs(horizontal ? dy : dx);
    if (forward < 1 || across > forward) continue;
    const distance = forward + across * 2;
    if (distance < best) {
      best = distance;
      next = item;
    }
  }
  return next;
}

export function setTabStop(items, active) {
  for (const item of items) item.tabIndex = item === active ? 0 : -1;
}

export function bindIconNavigation(items, select) {
  if (!items.length) return;
  setTabStop(items, items.find((item) => item.classList.contains("is-selected")) || items[0]);
  for (const item of items) {
    item.addEventListener("focus", () => {
      setTabStop(items, item);
      select(item);
    });
    item.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const target = navigationTarget(items, item, event.key);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
}

export function tabStops(root) {
  return Array.from(root.querySelectorAll("a[href], button, input, textarea, select, summary, [tabindex], [contenteditable=true]"))
    .filter((item) => item.tabIndex >= 0 && !item.disabled && item.getClientRects().length);
}

export function containDialogTab(event, dialog) {
  const items = tabStops(dialog);
  const first = items[0];
  const last = items.at(-1);
  if (!items.includes(event.target) || event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

// Move between siblings without entering a nested submenu.
export function moveMenuFocus(event, items) {
  const index = items.indexOf(event.target);
  if (index < 0 || !["Home", "End", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
    : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
  items[next].focus();
}
