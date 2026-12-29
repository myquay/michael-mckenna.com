import { isExplorerWindowId } from "./core/explorer.mjs";
import { moveMenuFocus } from "./core/keyboard.mjs";

export function menuPosition(x, y, width, height, viewport) {
  return {
    left: Math.max(0, Math.min(x, viewport.width - width - 3)),
    top: Math.max(0, Math.min(y, viewport.height - height - 3))
  };
}

export function desktopGrid(index, height, rowHeight) {
  const rows = Math.max(1, Math.floor((height - 14) / rowHeight));
  return { x: 18 + Math.floor(index / rows) * 100, y: 14 + (index % rows) * rowHeight };
}

export function itemMenu(item, { openWindow, copyText }) {
  const id = item.dataset.openWindowId || item.dataset.shortcutWindowId;
  if (!item.href && !item.dataset.driveAlert && !item.dataset.shortcutId) return null;
  const commands = [{ label: "Open", primary: true, run: () => item.click() }];
  if (id && (isExplorerWindowId(id) || (id.startsWith("document-") && item.dataset.openWindowKind !== "modal"))) {
    const path = item.dataset.openUrl || item.dataset.shortcutUrl;
    commands.push({ label: "Open in New Window", run: () => openWindow(path, id) });
  }
  if (item.href && !(item.pathname === "/" && id)) {
    commands.push(null, { label: "Copy Link", run: async () =>
      await copyText(item.href) ? "Link copied." : "Could not copy link." });
  }
  return { item, label: item.dataset.name || item.getAttribute("aria-label") || item.textContent.trim(), commands };
}

// Keep the menu outside window stacking contexts and delegate events so newly
// hydrated folders and desktop shortcuts work without rebinding listeners.
export function bindContextMenu({ commandsFor, viewport }) {
  const menu = document.createElement("div");
  menu.className = "window-dropdown context-menu";
  menu.setAttribute("role", "menu");
  const status = document.createElement("div");
  status.className = "context-status";
  status.setAttribute("role", "status");
  document.body.append(menu, status);
  let timer;
  let opener;

  const announce = message => {
    clearTimeout(timer);
    status.textContent = message;
    timer = setTimeout(() => { status.textContent = ""; }, 2400);
  };
  const close = (restore = false) => {
    menu.classList.remove("is-open");
    menu.replaceChildren();
    if (restore && opener?.getClientRects().length) opener.focus({ preventScroll: true });
    opener = null;
  };
  const show = (event, keyboard) => {
    const target = event.target;
    const context = commandsFor(target);
    if (!context) return;
    event.preventDefault();
    close();
    context.item?.focus({ preventScroll: true });
    opener = context.item || document.activeElement;
    menu.setAttribute("aria-label", context.label);
    for (const command of context.commands) {
      if (!command) {
        const divider = document.createElement("span");
        divider.className = "window-dropdown-separator";
        divider.setAttribute("role", "separator");
        menu.append(divider);
        continue;
      }
      const button = document.createElement("button");
      button.className = "window-dropdown-item";
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.tabIndex = -1;
      button.textContent = command.label;
      if (command.primary) button.classList.add("is-default");
      button.addEventListener("click", async () => {
        close(true);
        try {
          const message = await command.run();
          if (typeof message === "string") announce(message);
        } catch {
          announce(command.label + " failed. Please try again.");
        }
      });
      menu.append(button);
    }
    menu.classList.add("is-open");
    const box = target.getBoundingClientRect();
    const point = menuPosition(keyboard ? box.left + 8 : event.clientX,
      keyboard ? box.bottom : event.clientY, menu.offsetWidth, menu.offsetHeight, viewport());
    menu.style.left = point.left + "px";
    menu.style.top = point.top + "px";
    menu.querySelector("button").focus({ preventScroll: true });
  };

  document.addEventListener("contextmenu", event => {
    if (event.defaultPrevented || event.shiftKey || event.pointerType === "touch") return;
    if (menu.contains(event.target)) {
      event.preventDefault();
      return;
    }
    show(event, event.clientX === 0 && event.clientY === 0);
  });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      show(event, true);
    }
  });
  menu.addEventListener("keydown", event => {
    if (["Escape", "Tab", "F3"].includes(event.key)) {
      if (event.key !== "F3") event.preventDefault();
      close(true);
    } else {
      moveMenuFocus(event, Array.from(menu.querySelectorAll("button")));
    }
  });
  const dismiss = event => {
    if (opener && !menu.contains(event.target)) close();
  };
  document.addEventListener("pointerdown", dismiss, true);
  document.addEventListener("focusin", dismiss);
  document.addEventListener("scroll", dismiss, true);
  window.addEventListener("blur", () => close());
  window.addEventListener("resize", () => close());
}
