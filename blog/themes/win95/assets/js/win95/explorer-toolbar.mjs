// Explorer keeps its frame when a folder's contents are replaced.
export function syncToolbar(context, view) {
  context.windowEl.querySelectorAll("[data-toolbar-view]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.toolbarView === view));
  });
}

function setPane(root, pane, visible) {
  root.querySelectorAll(`[data-toggle-pane="${pane}"]`).forEach(button => {
    button.setAttribute(button.hasAttribute("role") ? "aria-checked" : "aria-pressed", String(visible));
  });
  if (pane === "preview") root.toggleAttribute("data-hide-preview", !visible);
  else root.querySelector(pane === "toolbar" ? ".explorer-toolbar" : ".explorer-statusbar").hidden = !visible;
}

export function bindToolbar(context, setView, closeMenu) {
  const { windowEl: root, viewMenu, list } = context;
  const books = list?.hasAttribute("data-book-list");
  const preview = Boolean(root.querySelector("[data-book-preview]"));
  root.querySelectorAll("[data-list-command]").forEach(node => { node.hidden = !list; });
  root.querySelectorAll("[data-preview-command]").forEach(node => { node.hidden = !preview; });
  const icons = root.querySelector('[data-toolbar-view="icons"]');
  icons.dataset.tip = books ? "Book Covers" : "Large Icons";
  icons.setAttribute("aria-label", icons.dataset.tip);
  const label = viewMenu.querySelector('[data-view-option="icons"] span:last-child');
  label.innerHTML = books ? "Book <u>C</u>overs" : "Large <u>I</u>cons";
  viewMenu.querySelector('[data-arrange-icons="type"] span:last-child').innerHTML =
    books ? "by <u>A</u>uthor" : "by <u>T</u>ype";

  if (root.dataset.toolbarBound) return;
  root.dataset.toolbarBound = "true";
  for (const pane of ["toolbar", "status", "preview"]) {
    const key = "michael95.explorer." + pane;
    let visible = true;
    try { visible = localStorage.getItem(key) !== "false"; } catch { /* Session only. */ }
    setPane(root, pane, visible);
    root.querySelectorAll(`[data-toggle-pane="${pane}"]`).forEach(button => {
      button.addEventListener("click", () => {
        visible = !visible;
        setPane(root, pane, visible);
        try { localStorage.setItem(key, String(visible)); } catch { /* Session only. */ }
        closeMenu();
      });
    });
  }
  root.querySelectorAll("[data-toolbar-view]").forEach(button => {
    button.addEventListener("click", () => setView(button.dataset.toolbarView));
  });
  root.querySelector("[data-up-folder]").addEventListener("click", () => {
    const current = context.tree.querySelector('.tree-link[aria-current="page"]');
    const parent = current?.closest("li")?.parentElement.closest("li");
    const link = parent?.querySelector(":scope > .tree-row .tree-link");
    (link || context.tree.querySelector(".tree-row--desktop .tree-link")).click();
  });
}
