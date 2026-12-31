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
    if (isExplorerWindowId(id)) {
      // Explicit Open from the tree leaves the two-pane browser in place.
      if (item.closest?.('[data-explorer-mode="explore"]')) commands[0].run = () => openWindow(path, id);
      commands.push({ label: "Explore", key: "e", run: () => openWindow(path, id, "explore") });
    }
    commands.push({ label: "Open in New Window", key: "n", run: () => openWindow(path, id) });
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
  menu.tabIndex = -1;
  const status = document.createElement("div");
  status.className = "context-status";
  status.setAttribute("role", "status");
  document.body.append(menu, status);
  const menuTrigger = "[data-system-menu], [data-explorer-menu], [data-reader-menu]";
  let timer;
  let opener;
  let trigger;

  const announce = message => {
    clearTimeout(timer);
    status.textContent = message;
    timer = setTimeout(() => { status.textContent = ""; }, 2400);
  };
  const close = (restore = false) => {
    trigger?.setAttribute("aria-expanded", "false");
    trigger = null;
    menu.classList.remove("is-open");
    menu.replaceChildren();
    if (restore && opener?.getClientRects().length) opener.focus({ preventScroll: true });
    opener = null;
  };
  const show = (event, keyboard) => {
    const target = event.target.closest(menuTrigger) || event.target;
    const context = commandsFor(target);
    if (!context) return;
    event.preventDefault();
    close();
    if (target.matches(menuTrigger)) {
      trigger = target;
      trigger.setAttribute("aria-expanded", "true");
    }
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
      if (typeof command.checked === "boolean") {
        button.setAttribute("role", command.radio ? "menuitemradio" : "menuitemcheckbox");
        button.setAttribute("aria-checked", String(command.checked));
      } else button.setAttribute("role", "menuitem");
      button.tabIndex = -1;
      button.disabled = Boolean(command.disabled);
      const key = command.key || command.label[0].toLowerCase();
      const index = command.label.toLowerCase().indexOf(key);
      if (!button.disabled && !menu.querySelector('[data-key="' + key + '"]') && index >= 0) {
        button.dataset.key = key;
        const underline = document.createElement("u");
        underline.textContent = command.label[index];
        button.append(command.label.slice(0, index), underline, command.label.slice(index + 1));
      } else button.textContent = command.label;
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
    (menu.querySelector("button:enabled") || menu).focus({ preventScroll: true });
  };

  document.addEventListener("click", event => {
    const button = event.target.closest(menuTrigger);
    if (!button) return;
    if (button.hasAttribute("data-system-menu") && event.detail === 2) {
      close();
      button.closest("[data-window-id]").querySelector('[data-window-action="close"]')?.click();
    } else if (trigger === button) close(true);
    else show(event, true);
  });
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
    const match = Array.from(menu.querySelectorAll("[data-key]")).find(button => button.dataset.key === event.key.toLowerCase());
    if ((trigger?.dataset.explorerMenu || trigger?.dataset.readerMenu) && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const bar = trigger.closest(".window-menu");
      const buttons = Array.from(bar.querySelectorAll("[data-reader-menu], [data-explorer-menu], [data-view-menu-button]:enabled"));
      const index = buttons.indexOf(trigger);
      close();
      const next = buttons[(index + (event.key === "ArrowLeft" ? -1 : 1) + buttons.length) % buttons.length];
      next.focus();
      next.click();
    } else if (match && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      match.click();
    } else if (["Escape", "Tab", "F3"].includes(event.key)) {
      if (event.key !== "F3") event.preventDefault();
      close(true);
    } else {
      moveMenuFocus(event, Array.from(menu.querySelectorAll("button:enabled")));
    }
  });
  const dismiss = event => {
    if (event.type === "pointerdown" && !menu.contains(event.target)) status.textContent = "";
    if (opener && !menu.contains(event.target) && !trigger?.contains(event.target)) close();
  };
  document.addEventListener("pointerdown", dismiss, true);
  document.addEventListener("focusin", dismiss);
  document.addEventListener("scroll", dismiss, true);
  window.addEventListener("blur", () => close());
  window.addEventListener("resize", () => close());
  return announce;
}
