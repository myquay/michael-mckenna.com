export function systemCommands(item, compact, run) {
  const normal = item.state === "normal";
  const caps = item.capabilities || {};
  const command = (label, enabled, key) => ({
    label, key, disabled: !enabled, run: () => run(label)
  });
  return [
    command("Restore", !normal, "r"),
    command("Move", normal && !compact && caps.move !== false, "m"),
    command("Size", normal && !compact && !caps.fixedSize, "s"),
    command("Minimize", item.state !== "minimized" && caps.minimize !== false, "n"),
    command("Maximize", item.state !== "maximized" && !compact && caps.maximize !== false, "x"),
    null,
    command("Close", caps.close !== false, "c")
  ];
}

export function adjustBounds(bounds, mode, key, step, minimums, viewport) {
  const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
  const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
  const { x, y, width, height } = bounds;
  if (mode === "Move") {
    return { ...bounds,
      x: Math.max(0, Math.min(x + dx, viewport.width - width)),
      y: Math.max(0, Math.min(y + dy, viewport.height - height))
    };
  }
  return { ...bounds,
    width: Math.min(viewport.width - x, Math.max(minimums.width, width + dx)),
    height: Math.min(viewport.height - y, Math.max(minimums.height, height + dy))
  };
}

// Preview geometry outside stored window state until Enter commits it.
export function keyboardBounds(root, mode, initial, minimums, viewport, commit, preview) {
  let next = initial;
  const hint = document.createElement("div");
  hint.className = "context-status";
  hint.setAttribute("role", "status");
  document.body.append(hint);
  const listeners = new AbortController();
  const show = bounds => {
    if (preview) {
      preview(bounds);
    } else {
      for (const [key, value] of Object.entries(bounds)) root.style.setProperty("--window-" + key, value + "px");
    }
    hint.textContent = mode + " " + (mode === "Move" ? bounds.x + ", " + bounds.y : bounds.width + " × " + bounds.height)
      + " · Arrows to adjust · Enter to accept · Esc to cancel";
  };
  const finish = accept => {
    listeners.abort();
    show(accept ? next : initial);
    hint.remove();
    if (accept) commit(next);
  };
  const options = { capture: true, signal: listeners.signal };
  document.addEventListener("keydown", event => {
    if (["Tab", "F3", "ContextMenu", "F10"].includes(event.key)) return finish(false);
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!["Enter", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Enter" || event.key === "Escape") return finish(event.key === "Enter");
    next = adjustBounds(next, mode, event.key, event.shiftKey ? 1 : 8, minimums, viewport);
    show(next);
  }, options);
  for (const name of ["pointerdown", "blur", "resize", "popstate"]) {
    window.addEventListener(name, () => finish(false), { ...options, capture: name === "pointerdown" });
  }
  show(next);
}
