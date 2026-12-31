import { moveMenuFocus } from "./core/keyboard.mjs";

const tagLabels = new Map(Object.entries({
  "1brc": "1BRC", "asp dot net mvc": "ASP.NET MVC", csharp: "C#", devops: "DevOps",
  "dot net core": ".NET Core", dotnet: ".NET", github: "GitHub", "github actions": "GitHub Actions",
  guid: "GUID", indieauth: "IndieAuth", ios: "iOS", "json patch": "JSON Patch",
  "json-patch": "JSON Patch", linq: "LINQ", powershell: "PowerShell", vuejs: "Vue.js"
}));

function categoryLabel(tag) {
  const key = tag.trim().toLowerCase();
  return tagLabels.get(key) || key.replace(/\b[a-z]/g, letter => letter.toUpperCase());
}

export function categoriesFor(articles) {
  const groups = new Map();
  for (const article of articles) {
    for (const tag of new Set(article.tags.map(categoryLabel))) {
      if (!tag) continue;
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag).push(article);
    }
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "en", { ignorePunctuation: true }));
}

export function articleLists(articles, storage) {
  const index = new Map(articles.map(article => [article.url, article]));
  const read = key => {
    try {
      return [...new Set(JSON.parse(storage.getItem(key)))].filter(path => index.has(path));
    } catch {
      return [];
    }
  };
  const write = (key, paths) => {
    try {
      storage.setItem(key, JSON.stringify(paths));
    } catch {
      // The lists still work for this page when local storage is blocked.
    }
  };
  const recentKey = "michael95.recent";
  const favouritesKey = "michael95.favourites";
  let recent = read(recentKey);
  const favourites = new Set(read(favouritesKey));
  return {
    visit(path) {
      if (!index.has(path) || recent[0] === path) return;
      recent = [path, ...recent.filter(item => item !== path)].slice(0, 6);
      write(recentKey, recent);
    },
    clearHistory() {
      recent = [];
      write(recentKey, recent);
    },
    toggle(path) {
      if (!index.has(path)) return;
      if (favourites.has(path)) favourites.delete(path);
      else favourites.add(path);
      write(favouritesKey, [...favourites]);
    },
    has: path => favourites.has(path),
    recent: () => recent.map(path => index.get(path)),
    favourites: () => [...favourites].map(path => index.get(path))
  };
}

export function bindStart(menu, { compact, close, open, restart }) {
  const articles = JSON.parse(document.getElementById("start-articles").textContent);
  let storage;
  try { storage = window.localStorage; } catch { /* Disabled by the browser. */ }
  const lists = articleLists(articles, storage);
  const recent = menu.querySelector("#start-recent");
  const favourites = menu.querySelector("#start-favourites");
  const categories = menu.querySelector("#start-categories");
  const element = (tag, className, text = "") => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const links = items => items.map(article => {
    const link = element("a", "submenu-item");
    link.href = article.url;
    link.dataset.tip = article.title;
    const icon = element("img", "");
    icon.src = "/images/win95-icons/w95_2.ico";
    icon.alt = "";
    link.append(icon, element("span", "", article.title));
    return link;
  });

  for (const [tag, items] of categoriesFor(articles)) {
    const group = element("div", "category-group");
    group.dataset.menuParent = "";
    const button = element("button", "submenu-item");
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.append(element("span", "", tag), element("span", "start-arrow"));
    const panel = element("div", "submenu article-menu");
    panel.id = "category-" + categories.childElementCount;
    button.setAttribute("aria-controls", panel.id);
    panel.append(...links(items));
    group.append(button, panel);
    categories.append(group);
  }

  const refresh = () => {
    const history = lists.recent();
    recent.replaceChildren();
    if (history.length) recent.append(element("strong", "start-heading", "Recently read"), ...links(history));
    const latest = articles.slice(0, 6).filter(article => !history.includes(article));
    if (latest.length) recent.append(element("strong", "start-heading", "Latest published"), ...links(latest));
    favourites.replaceChildren(...links(lists.favourites()));
    if (!favourites.childElementCount) {
      const hint = element("p", "start-empty", "Choose “Add to Favourites” in an article’s menu to save it here.");
      hint.tabIndex = -1;
      favourites.append(hint);
    }
  };

  const updateButtons = () => {
    for (const button of document.querySelectorAll("[data-favourite]")) {
      const saved = lists.has(button.closest("[data-window-url]").dataset.windowUrl);
      button.setAttribute("aria-pressed", String(saved));
      button.textContent = saved ? "Remove from Favourites" : "Add to Favourites";
      button.title = button.textContent;
    }
  };
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-favourite]");
    if (!button) return;
    lists.toggle(button.closest("[data-window-url]").dataset.windowUrl);
    updateButtons();
  });

  let hoverTimer;
  const cancelHover = () => clearTimeout(hoverTimer);
  const collapse = root => {
    cancelHover();
    root.querySelectorAll("[data-menu-parent].is-active").forEach(group => {
      group.classList.remove("is-active");
      group.firstElementChild.setAttribute("aria-expanded", "false");
    });
  };
  const expand = group => {
    if (group.classList.contains("is-active")) return;
    collapse(group.parentElement);
    group.classList.add("is-active");
    const button = group.firstElementChild;
    const panel = group.lastElementChild;
    button.setAttribute("aria-expanded", "true");
    if (compact()) return;
    // Fixed flyouts escape the scrolling category list and stay above the taskbar.
    const rect = button.getBoundingClientRect();
    const bottom = menu.getBoundingClientRect().bottom;
    const rightLimit = window.innerWidth - panel.offsetWidth - 4;
    const left = rect.left - panel.offsetWidth + 2;
    panel.style.left = (rect.right > rightLimit && left >= 2 ? left : Math.min(rect.right - 2, rightLimit)) + "px";
    panel.style.top = Math.max(2, Math.min(rect.top, bottom - panel.offsetHeight)) + "px";
  };
  categories.addEventListener("scroll", () => {
    if (!compact()) collapse(categories);
  });
  menu.addEventListener("pointerover", event => {
    if (compact() || event.pointerType === "touch") return;
    const button = event.target.closest(".start-item, .submenu-item");
    if (button?.contains(event.relatedTarget)) return;
    cancelHover();
    if (!button) return;
    const group = button.parentElement;
    const change = () => {
      if (group.hasAttribute("data-menu-parent")) expand(group);
      else if (button.matches(".start-item")) collapse(menu);
    };
    const siblings = button.closest(".submenu") || menu;
    if (siblings.querySelector("[data-menu-parent].is-active")) hoverTimer = setTimeout(change, 200);
    else change();
  });
  menu.addEventListener("pointerleave", cancelHover);
  menu.addEventListener("click", event => {
    cancelHover();
    const link = event.target.closest("a:not([data-launch-application])");
    if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      close();
      open(link.pathname);
      return;
    }
    const button = event.target.closest("button[aria-expanded]");
    if (!button) return;
    const group = button.parentElement;
    if (compact() && group.classList.contains("is-active")) collapse(group.parentElement);
    else expand(group);
  });
  const choices = root => [...root.querySelectorAll(".start-item, .submenu-item")]
    .filter(item => !item.disabled && (item.closest(".submenu") || menu) === root);
  const keys = { programs: "p", recent: "e", favourites: "v", categories: "c", settings: "s",
    find: "f", about: "a", run: "r", shutdown: "u", display: "d", taskbar: "t" };
  for (const item of menu.querySelectorAll(".start-item, #start-settings button, #start-find button")) {
    const key = keys[item.dataset.startAction || item.getAttribute("aria-controls")?.slice(6)];
    const text = (item.querySelector(".start-item-label") || item).lastChild;
    const index = text.textContent.toLowerCase().indexOf(key);
    if (!key || index < 0) continue;
    const mark = document.createElement("u");
    mark.textContent = text.textContent[index];
    text.replaceWith(text.textContent.slice(0, index), mark, text.textContent.slice(index + 1));
    item.dataset.key = key;
  }
  const accessKey = event => {
    const root = event.target.closest(".submenu") || menu;
    const item = choices(root).find(node => node.dataset.key === event.key.toLowerCase());
    if (!item) return false;
    event.preventDefault();
    if (!event.repeat) {
      const group = item.parentElement;
      if (group.hasAttribute("data-menu-parent")) {
        expand(group);
        (choices(group.lastElementChild)[0] || group.querySelector(".start-empty"))?.focus();
      } else item.click();
    }
    return true;
  };
  menu.addEventListener("keydown", event => {
    cancelHover();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const button = event.target;
    const parent = button.parentElement;
    const panel = button.closest(".submenu");
    if (parent.matches("[data-menu-parent]") && ["ArrowRight", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      expand(parent);
      const submenu = parent.lastElementChild;
      (choices(submenu)[0] || submenu.querySelector(".start-empty"))?.focus();
    } else if (panel && ["ArrowLeft", "Escape"].includes(event.key)) {
      event.preventDefault();
      panel.parentElement.firstElementChild.focus({ preventScroll: true });
      collapse(panel.parentElement.parentElement);
    } else {
      const root = panel || menu;
      moveMenuFocus(event, choices(root));
      if (event.defaultPrevented) collapse(root);
    }
  });

  const shutdown = document.getElementById("shutdown");
  const power = document.getElementById("power-off");
  menu.querySelector('[data-start-action="shutdown"]').addEventListener("click", () => {
    close();
    document.getElementById("start-button").focus();
    shutdown.querySelector("form").reset();
    shutdown.returnValue = "cancel";
    shutdown.showModal();
  });
  shutdown.addEventListener("close", () => {
    if (shutdown.returnValue !== "ok") return;
    if (shutdown.querySelector(":checked").value === "restart") restart();
    else power.showModal();
  });

  return { accessKey, clearHistory: lists.clearHistory, refresh, updateButtons, visit: lists.visit, collapse: () => collapse(menu) };
}
