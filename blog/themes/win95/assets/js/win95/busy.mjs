// Independent launchers can be busy at once. A second request from the same
// surface replaces its status without letting the older completion clear it.
const pending = new Map();

export function finishBusy(surface) {
  pending.get(surface)?.();
}

export function beginBusy(surface, message) {
  if (!surface) return () => {};
  finishBusy(surface);
  surface.setAttribute("aria-busy", "true");
  const status = document.createElement("div");
  status.className = "context-status busy-status";
  status.setAttribute("role", "status");
  const timer = setTimeout(() => {
    surface.classList.add("is-busy");
    document.body.append(status);
    status.textContent = message;
  }, 150);
  const finish = () => {
    if (pending.get(surface) !== finish) return;
    pending.delete(surface);
    clearTimeout(timer);
    status.remove();
    surface.classList.remove("is-busy");
    surface.removeAttribute("aria-busy");
  };
  pending.set(surface, finish);
  return finish;
}
