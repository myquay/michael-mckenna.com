import { bindSound, windowMotion } from "./win95/effects.mjs";
import { beginBusy, finishBusy } from "./win95/busy.mjs";
import { systemCommands, keyboardBounds } from "./win95/window-commands.mjs";
import { bindReader, exitFocus, readerMenu } from "./win95/reading.mjs";
import { bindDisplay } from "./win95/display.mjs";
import { bindContextMenu, desktopGrid, itemMenu } from "./win95/context-menu.mjs";
import { bindStart } from "./win95/start.mjs";
import { bindFind } from "./win95/find.mjs";
import { bindIconNavigation, containDialogTab, moveMenuFocus, navigationTarget, setTabStop, tabStops } from "./win95/core/keyboard.mjs";
import { bindToolbar, syncToolbar } from "./win95/explorer-toolbar.mjs";
import { bindBookViews, showBookPreview } from "./win95/books.mjs";
import { bindSelectableItem, selectExclusive } from "./win95/core/selection.mjs";
import { applyLayout, undoLayout, planLayout, bindShellTips, bindTaskbarProperties } from "./win95/taskbar.mjs";
import { placeWindow, placeShortcut, clamp, constrainWindowBounds, resizeExplorerColumns } from "./win95/core/geometry.mjs";
import {
  allocateExplorerInstanceId,
  createExplorerSession,
  createExplorerTreeState,
  folderView,
  explorerMode,
  isExplorerWindowId,
  isWindowContractCompatible,
  navigateExplorerSession,
  navigateExplorerWindow
} from "./win95/core/explorer.mjs";
import { normalizePath, readExplorerRouteIndex, resolveExplorerWindowId } from "./win95/core/routing.mjs";
import {
  isVisibleNonModalWindow,
  migrateOsState as migrateStoredOsState,
  resolveActiveRouteOwner,
  routePresentation
} from "./win95/core/state.mjs";
import {
  buildMonthCalendar,
  formatDialogTime,
  formatNewZealandTaskbarTime,
  getClockHandAngles,
  getMonthName,
  getNewZealandZoneName,
  getNewZealandDateTime
} from "./win95/core/time.mjs";
import { observeMicropubClients } from "./win95/micropub.mjs";

  const desktop = document.getElementById("desktop");
  let shortcuts = Array.from(document.querySelectorAll(".desktop-shortcut"));
  const startButton = document.getElementById("start-button");
  const startMenu = document.getElementById("start-menu");
  const trayTime = document.getElementById("tray-time");
  const trayTimeButton = document.getElementById("tray-time-button");
  const dateTimeDialog = document.getElementById("date-time-properties");
  const findDialog = document.getElementById("find-dialog");
  const runDialog = document.getElementById("run-dialog");
  const runForm = document.getElementById("run-dialog-form");
  const runCommand = document.getElementById("run-command");
  const runError = document.getElementById("run-dialog-error");
  const startRunButtons = Array.from(document.querySelectorAll("[data-start-action='run']"));
  let rssSetupWindow = document.getElementById("rss-setup-window");
  let rssSetupClose = document.getElementById("rss-setup-close");
  let rssSetupBack = document.getElementById("rss-setup-back");
  let rssSetupNext = document.getElementById("rss-setup-next");
  let rssSetupCancel = document.getElementById("rss-setup-cancel");
  let feedUrlList = document.getElementById("feed-url-list");
  let feedChoices = Array.from(document.querySelectorAll("[data-feed-choice]"));
  let wizardSteps = Array.from(document.querySelectorAll("[data-wizard-step]"));
  const aboutWindow = document.getElementById("about-window");
  const deviceErrorDialog = document.getElementById("floppy-not-ready-dialog");
  const startAboutButtons = Array.from(document.querySelectorAll("[data-start-action='about']"));
  const appWindows = Array.from(document.querySelectorAll("[data-window-id]"));
  const modalWindows = Array.from(document.querySelectorAll("[data-modal-window]"));
  const taskbarApps = document.getElementById("taskbar-apps");
  const createExplorerContext = (list, root) => {
    const windowEl = root || list?.closest("[data-window-id]");
    const menu = windowEl?.querySelector("[data-view-menu]");

    return {
      list,
      scrollPositions: new Map(),
      windowEl,
      panes: windowEl?.querySelector(".explorer-panes"),
      paneResizer: windowEl?.querySelector("[data-explorer-pane-resizer]"),
      tree: windowEl?.querySelector("[data-explorer-tree]"),
      fileItems: Array.from(list?.querySelectorAll("[data-file-item]") || []),
      columnResizers: Array.from(list?.querySelectorAll("[data-file-column-resizer]") || []),
      viewMenuButton: windowEl?.querySelector("[data-view-menu-button]"),
      viewMenu: menu,
      viewOptionButtons: Array.from(menu?.querySelectorAll("[data-view-option]") || []),
      arrangeIconButtons: Array.from(menu?.querySelectorAll("[data-arrange-icons]") || []),
      lineUpIconsButton: menu?.querySelector("[data-line-up-icons]")
    };
  };
  const explorerContexts = appWindows
    .filter((windowEl) => windowEl.classList.contains("explorer-window"))
    .map((windowEl) => createExplorerContext(windowEl.querySelector("[data-explorer-list]"), windowEl));
  const osStorageKey = "michael95.osState";
  const legacyShortcutStorageKey = "michael95.win95Theme.shortcutPositions";
  const compactModeQuery = window.matchMedia("(max-width: 700px), (max-height: 500px) and (max-width: 900px)");
  const isCompactMode = () => compactModeQuery.matches;
  const taskbarHeight = () => {
    const root = document.documentElement.classList;
    if (root.contains("hide-taskbar")) return 2;
    if (root.contains("lower-taskbar")) return 0;
    return document.querySelector(".taskbar")?.offsetHeight || 30;
  };
  const dragThreshold = 4;
  const desktopUrl = "/";
  const explorerTreeVersion = 2;
  const windowContractVersion = document.body?.dataset.windowContractVersion || "";
  const modalWindowKind = "modal";
  const defaultCapabilities = {
    move: true,
    minimize: true,
    maximize: true,
    close: true,
    fixedSize: false,
    taskbar: true
  };
  // Content applications register from the current DOM or fetched WINDOW
  // fragments, avoiding a second hand-maintained catalogue in JavaScript.
  const applications = {};
  let osState = {
    version: 5,
    shortcuts: {},
    windows: {},
    explorers: {},
    modals: {},
    taskbarOrder: [],
    activeWindowId: null
  };
  let activeDrag = null;
  let activeFileDrag = null;
  let activeWindowDrag = null;
  let activeWindowResize = null;
  let activeModalDrag = null;
  let directModalRouteId = document.body?.dataset.pageWindowKind === modalWindowKind
    ? document.body?.dataset.pageWindowId || null
    : null;
  let overlayRouteOwnerId = null;
  const routeMetadata = new Map();
  const rememberRouteMetadata = (url, source) => {
    routeMetadata.set(url, {
      title: source.title,
      description: source.querySelector('meta[name="description"]').content,
      canonical: source.querySelector('link[rel="canonical"]').href
    });
  };
  rememberRouteMetadata(normalizePath(document.body.dataset.pageUrl), document);

  const applyRouteMetadata = (url) => {
    const metadata = routeMetadata.get(url);
    if (!metadata) return;
    document.title = metadata.title;
    document.querySelector('meta[name="description"]').content = metadata.description;
    document.querySelector('link[rel="canonical"]').href = metadata.canonical;
  };

  const latestWindowActivations = new Map();
  const latestExplorerNavigations = new Map();
  let wizardStep = 0;
  let deviceErrorDrive = "floppy-a";
  const lastWindowFocus = new WeakMap();
  const dialogOpeners = new WeakMap();
  const windowOpeners = new WeakMap();
  let renderedCalendarKey = "";

  const explorerWindowIdsByPath = readExplorerRouteIndex(document);
  const explorerWindowIdForUrl = (url) => resolveExplorerWindowId(
    url,
    explorerWindowIdsByPath,
    window.location.origin
  );

  const migrateOsState = () => {
    osState = migrateStoredOsState(osState, {
      routeIndex: explorerWindowIdsByPath,
      baseUrl: window.location.origin
    });
  };

  const isDesktopPath = () => normalizePath(window.location.pathname) === desktopUrl;
  const isModalApplication = (app) => app?.windowKind === modalWindowKind;

  const loadOsState = () => {
    try {
      osState = { ...osState, ...(JSON.parse(window.localStorage.getItem(osStorageKey) || "{}") || {}) };
    } catch {
      osState = { version: 5, shortcuts: {}, windows: {}, explorers: {}, modals: {}, taskbarOrder: [], activeWindowId: null };
    }

    if (!osState.shortcuts) {
      osState.shortcuts = {};
    }

    if (!osState.windows) {
      osState.windows = {};
    }

    if (!osState.folderViews || typeof osState.folderViews !== "object" || Array.isArray(osState.folderViews)) {
      osState.folderViews = {};
    }
    if (!osState.explorers) {
      osState.explorers = {};
    }

    if (!osState.modals) {
      osState.modals = {};
    }

    if (!Array.isArray(osState.taskbarOrder)) {
      osState.taskbarOrder = Object.keys(osState.windows);
    }

    migrateOsState();

    try {
      const legacyShortcuts = JSON.parse(window.localStorage.getItem(legacyShortcutStorageKey) || "{}") || {};
      osState.shortcuts = { ...legacyShortcuts, ...osState.shortcuts };
    } catch {
      // Ignore legacy shortcut state if it was edited by hand.
    }

    Object.keys(osState.windows).forEach((appId) => {
      if (isModalApplication(applications[appId])) {
        delete osState.windows[appId];
      }
    });
    osState.taskbarOrder = osState.taskbarOrder.filter((appId) => !isModalApplication(applications[appId]));
  };

  const saveOsState = () => {
    const persistedWindows = Object.fromEntries(Object.entries(osState.windows)
      .filter(([, item]) => !isModalApplication(item)));
    const nextState = {
      ...osState,
      version: 5,
      windows: persistedWindows,
      activeWindowId: isModalApplication(osState.windows[osState.activeWindowId]) ? null : osState.activeWindowId
    };

    try {
      window.localStorage.setItem(osStorageKey, JSON.stringify(nextState));
    } catch {
      // Keep the desktop usable when storage is unavailable or blocked.
    }
  };

  const rememberTaskbarOrder = (appId) => {
    if (!appId || isModalApplication(applications[appId]) || osState.taskbarOrder.includes(appId)) {
      return false;
    }

    osState.taskbarOrder.push(appId);
    return true;
  };

  const taskbarSortIndex = (appId) => {
    const index = osState.taskbarOrder.indexOf(appId);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };

  const explorerId = (context) => context?.windowEl?.dataset.windowId || "explorer-blog";

  const ensureExplorerTreeState = (context) => {
    const explorer = ensureExplorerState(context);
    explorer.tree = createExplorerTreeState(explorer.tree, explorerTreeVersion);
    return explorer.tree;
  };

  const ensureExplorerState = (context) => {
    const id = explorerId(context);
    const location = normalizePath(context?.windowEl?.dataset.windowUrl || osState.windows[id]?.url || desktopUrl);
    osState.explorers[id] = createExplorerSession({
      view: context?.list?.dataset.view || "details",
      sort: context?.list?.dataset.sort || "date",
      icons: {},
      ...osState.explorers[id]
    }, location);

    if (!osState.explorers[id].icons) {
      osState.explorers[id].icons = {};
    }

    return osState.explorers[id];
  };

  const readWindowMetadata = (appWindow) => {
    if (!appWindow?.dataset.windowId) {
      return null;
    }

    const appId = appWindow.dataset.windowId;
    const windowKind = appWindow.dataset.windowKind || applications[appId]?.windowKind || "normal";
    const modalCapabilities = windowKind === modalWindowKind
      ? { minimize: false, maximize: false, fixedSize: true, taskbar: false }
      : {};

    return {
      id: appId,
      contentWindowId: appWindow.dataset.windowContentId || appId,
      title: appWindow.dataset.windowTitle || applications[appId]?.title || appId,
      url: normalizePath(appWindow.dataset.windowUrl || applications[appId]?.url || window.location.pathname),
      icon: appWindow.dataset.windowIcon || applications[appId]?.icon || "/images/win95-icons/w95_16.ico",
      defaultX: Number(appWindow.dataset.windowDefaultX || applications[appId]?.defaultX || 90),
      defaultY: Number(appWindow.dataset.windowDefaultY || applications[appId]?.defaultY || 52),
      defaultWidth: Number(appWindow.dataset.windowDefaultWidth || applications[appId]?.defaultWidth || 640),
      defaultHeight: Number(appWindow.dataset.windowDefaultHeight || applications[appId]?.defaultHeight || 420),
      minWidth: Number(appWindow.dataset.windowMinWidth || applications[appId]?.minWidth || 280),
      minHeight: Number(appWindow.dataset.windowMinHeight || applications[appId]?.minHeight || 180),
      windowKind,
      capabilities: {
        ...defaultCapabilities,
        ...(applications[appId]?.capabilities || {}),
        ...modalCapabilities,
        fixedSize: windowKind === modalWindowKind || appWindow.dataset.windowFixedSize === "true",
        taskbar: windowKind !== modalWindowKind && appWindow.dataset.windowTaskbar !== "false"
      }
    };
  };

  const registerDomWindows = () => {
    appWindows.forEach((appWindow) => {
      const app = readWindowMetadata(appWindow);

      if (app) {
        applications[app.id] = { ...applications[app.id], ...app };
      }
    });
  };

  const viewportBounds = () => ({
    width: Math.max(320, window.innerWidth),
    height: Math.max(240, window.innerHeight - taskbarHeight())
  });

  const defaultWindowBounds = (appId) => {
    const app = applications[appId];

    if (isCompactMode()) {
      return {
        x: Math.round(app?.defaultX || 90),
        y: Math.round(app?.defaultY || 52),
        width: Math.round(app?.defaultWidth || 640),
        height: Math.round(app?.defaultHeight || 420)
      };
    }

    return constrainWindowBounds({
      bounds: {
        x: app?.defaultX || 90,
        y: app?.defaultY || 52,
        width: app?.defaultWidth || 640,
        height: app?.defaultHeight || 420
      },
      minimums: { width: app?.minWidth || 280, height: app?.minHeight || 180 },
      viewport: viewportBounds(),
      sizeMargin: 16
    });
  };

  const clampWindowBounds = (appId, bounds) => {
    const app = applications[appId];

    if (isCompactMode()) {
      return {
        x: Math.round(bounds.x ?? app?.defaultX ?? 90),
        y: Math.round(bounds.y ?? app?.defaultY ?? 52),
        width: Math.round(bounds.width ?? app?.defaultWidth ?? 640),
        height: Math.round(bounds.height ?? app?.defaultHeight ?? 420)
      };
    }

    return constrainWindowBounds({
      bounds,
      defaults: {
        x: 0,
        y: 0,
        width: app?.defaultWidth || 640,
        height: app?.defaultHeight || 420
      },
      minimums: { width: app?.minWidth || 280, height: app?.minHeight || 180 },
      viewport: viewportBounds()
    });
  };

  const clampModalPosition = (modal, x, y) => {
    const viewport = viewportBounds();
    const width = modal.offsetWidth || 320;
    const height = modal.offsetHeight || 180;
    const nextX = Math.round(clamp(x, 0, Math.max(0, viewport.width - Math.min(80, width))));
    const nextY = Math.round(clamp(y, 0, Math.max(0, viewport.height - Math.min(24, height))));

    return { x: nextX, y: nextY };
  };

  const setModalPosition = (modal, position) => {
    if (!modal || !position) {
      return;
    }

    const next = clampModalPosition(modal, position.x, position.y);
    modal.classList.add("is-positioned");
    modal.style.left = `${next.x}px`;
    modal.style.top = `${next.y}px`;
    modal.style.transform = "none";
  };

  const focusModal = (modal) => {
    if (!modal?.dataset.modalWindow) {
      return;
    }

    const id = modal.dataset.modalWindow;
    osState.modals[id] = {
      ...osState.modals[id],
      z: Date.now()
    };

    modalWindows.forEach((item) => item.classList.toggle("is-active", item === modal));
    modal.style.zIndex = String(1000 + modalWindows
      .filter((item) => item.classList.contains("is-open"))
      .sort((a, b) => ((osState.modals[a.dataset.modalWindow]?.z || 0) - (osState.modals[b.dataset.modalWindow]?.z || 0)))
      .findIndex((item) => item === modal) + modalWindows.length);
    saveOsState();
  };

  const applyModalState = () => {
    modalWindows.forEach((modal) => {
      const id = modal.dataset.modalWindow;
      const item = osState.modals[id];

      if (modal === dateTimeDialog && isCompactMode()) {
        modal.classList.remove("is-positioned");
        modal.style.removeProperty("left");
        modal.style.removeProperty("top");
        modal.style.removeProperty("transform");
        return;
      }

      if (item?.position) {
        setModalPosition(modal, item.position);
      }

      if (item?.z && modal.classList.contains("is-open")) {
        modal.style.zIndex = String(1000 + Math.min(99, item.z % 100));
      }
    });
  };

  const openingBounds = (appId) => {
    const existing = osState.windows[appId];
    if (existing) return existing.restoreBounds || clampWindowBounds(appId, existing);
    if (isModalApplication(applications[appId])) return defaultWindowBounds(appId);

    const saved = osState.closedBounds?.[appId];
    const bounds = saved ? clampWindowBounds(appId, saved) : defaultWindowBounds(appId);
    return isCompactMode() ? bounds : placeWindow(bounds, visibleNonModalWindows(), viewportBounds());
  };

  let previousLayout = null;

  const ensureWindowState = (appId, state = "maximized") => {
    const app = applications[appId];

    if (!app) {
      return null;
    }

    const existing = osState.windows[appId] || {};
    const restoreBounds = openingBounds(appId);
    const bounds = clampWindowBounds(appId, restoreBounds);
    const nextState = isModalApplication(app) ? "normal" : state || existing.state || "normal";

    osState.windows[appId] = {
      ...existing,
      ...app,
      capabilities: { ...defaultCapabilities, ...(app.capabilities || {}) },
      ...bounds,
      state: nextState,
      previousState: existing.previousState || "normal",
      restoreBounds,
      z: existing.z || Date.now()
    };

    rememberTaskbarOrder(appId);

    if (nextState !== "minimized") {
      focusWindowState(appId, { save: false });
    }

    saveOsState();
    applyWindowState();
    return osState.windows[appId];
  };

  const nextWindowZ = () => Object.values(osState.windows)
    .reduce((highest, item) => Math.max(highest, Number(item.z) || 0), 0) + 1;

  const isVisibleWindow = (item) => isVisibleNonModalWindow(item, modalWindowKind);

  const visibleNonModalWindows = () => Object.values(osState.windows)
    .filter(isVisibleWindow)
    .sort((a, b) => (b.z || 0) - (a.z || 0));

  const resolveRouteOwner = () => resolveActiveRouteOwner(
    osState.windows, osState.activeWindowId, overlayRouteOwnerId, modalWindowKind
  );

  const routeSnapshot = () => {
    const directModal = osState.windows[directModalRouteId];
    const directModalIsActive = Boolean(directModal && osState.activeWindowId === directModalRouteId);
    const owner = resolveRouteOwner();
    const target = directModalIsActive
      ? normalizePath(directModal.url)
      : owner ? normalizePath(owner.url) : desktopUrl;

    return {
      owner,
      target,
      state: {
        michael95WindowRoute: true,
        windowId: owner?.id || null,
        contentWindowId: owner?.contentWindowId || null,
        explorerMode: owner && isExplorerWindowId(owner.id) ? explorerMode(owner) : null,
        presentation: owner?.state || null,
        modalWindowId: directModalIsActive ? directModal.id : null
      }
    };
  };

  const syncUrlToWindowStack = ({ mode = "replace" } = {}) => {
    if (mode === "none") {
      return;
    }

    const { target, state } = routeSnapshot();
    const current = normalizePath(window.location.pathname);

    start?.visit(target);
    applyRouteMetadata(target);
    // My Computer and its drive both use "/" but are distinct destinations.
    const previous = window.history.state;
    const changedFolder = state.explorerMode && (previous?.contentWindowId !== state.contentWindowId
      || previous?.windowId !== state.windowId);
    if (target === current && !(mode === "push" && changedFolder)) {
      window.history.replaceState(state, "");
      return;
    }

    if (mode === "replace") {
      window.history.replaceState(state, "", target);
    } else {
      window.history.pushState(state, "", target);
    }
  };

  const presentRouteWindow = (app) => {
    const existing = osState.windows[app.id] || null;
    const restoreBounds = openingBounds(app.id);
    const bounds = clampWindowBounds(app.id, restoreBounds);

    osState.windows[app.id] = {
      ...existing,
      ...app,
      ...bounds,
      capabilities: { ...defaultCapabilities, ...(app.capabilities || {}) },
      state: routePresentation(app, window.history.state),
      previousState: "normal",
      restoreBounds,
      z: nextWindowZ()
    };

    if (isExplorerWindowId(app.id)) {
      const item = osState.windows[app.id];
      item.explorerMode = explorerMode(item, window.history.state);
    }
    rememberTaskbarOrder(app.id);
    focusWindowState(app.id, { save: false });
    saveOsState();
    applyWindowState();
  };

  const focusWindowState = (appId, { save = true } = {}) => {
    const item = osState.windows[appId];

    if (!item || item.state === "minimized") {
      return;
    }

    const previousOwnerId = resolveRouteOwner()?.id || null;
    const lostDirectModalFocus = Boolean(directModalRouteId && directModalRouteId !== appId);

    if (isModalApplication(item) && !directModalRouteId) {
      overlayRouteOwnerId = previousOwnerId;
    } else if (!isModalApplication(item)) {
      overlayRouteOwnerId = null;
    }

    if (lostDirectModalFocus) {
      directModalRouteId = null;
    }

    item.z = nextWindowZ();
    osState.activeWindowId = appId;

    if (save) {
      saveOsState();
      applyWindowState();

      if (!isModalApplication(item) || lostDirectModalFocus) {
        syncUrlToWindowStack();
      }
    }
  };

  const blurModalWindowState = (appId) => {
    const item = osState.windows[appId];

    if (!isModalApplication(item) || osState.activeWindowId !== appId) {
      return;
    }

    const preferredOwner = osState.windows[overlayRouteOwnerId];
    directModalRouteId = null;
    osState.activeWindowId = isVisibleWindow(preferredOwner)
      ? preferredOwner.id
      : visibleNonModalWindows()[0]?.id || null;
    overlayRouteOwnerId = null;
    saveOsState();
    applyWindowState();
    syncUrlToWindowStack({ mode: "replace" });
  };

  const blurActiveModalOutside = (target) => {
    const activeWindow = osState.windows[osState.activeWindowId];

    if (!isModalApplication(activeWindow)) {
      return;
    }

    if (target.closest?.("[data-taskbar-app], .desktop-shortcut, [data-window-id]")) {
      return;
    }

    const activeWindowElement = appWindows.find((appWindow) => appWindow.dataset.windowId === activeWindow.id);

    if (activeWindowElement && !activeWindowElement.contains(target)) {
      blurModalWindowState(activeWindow.id);
    }
  };

  // Keep DOM references local to this tab. Hydrating another folder replaces
  // its file nodes, so ignore stale or hidden targets when restoring focus.
  const focusActiveContent = ({ restore = true } = {}) => {
    const root = appWindows.find((el) => el.dataset.windowId === osState.activeWindowId && !el.hidden);
    if (!root) {
      (shortcuts.find((item) => item.tabIndex === 0) || startButton)?.focus();
      return;
    }
    const previous = lastWindowFocus.get(root);
    const target = restore && previous?.getClientRects().length && !previous.disabled ? previous
      : root.querySelector('[data-file-item][tabindex="0"], [data-about-tab].is-active')
        || root.querySelector(".document-content, .activity-stream, .blogroll-list, .first-webpage, [data-explorer-list]")
        || root;
    if (!target.hasAttribute("tabindex") && target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (target.matches("[data-file-item]")) target.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const removeWindowState = (appId) => {
    const removedDirectModalRoute = directModalRouteId === appId;
    const removedModal = isModalApplication(osState.windows[appId]);
    const preferredOwner = osState.windows[overlayRouteOwnerId];
    const removedActiveWindow = osState.activeWindowId === appId;
    const closing = appWindows.find((root) => root.dataset.windowId === appId);
    finishBusy(closing);
    finishBusy(taskbarButton(appId));
    latestExplorerNavigations.delete(appId);
    latestWindowActivations.delete(appId);
    const opener = windowOpeners.get(closing);
    windowOpeners.delete(closing);

    if (removedDirectModalRoute) {
      directModalRouteId = null;
    }

    const item = osState.windows[appId];
    if (item && !removedModal && !item.capabilities?.fixedSize) {
      // Keep only geometry for the last 50 closed windows, never their content.
      const recent = Object.entries(osState.closedBounds || {}).filter(([id]) => id !== appId);
      recent.push([appId, item.restoreBounds || clampWindowBounds(appId, item)]);
      osState.closedBounds = Object.fromEntries(recent.slice(-50));
    }
    previousLayout?.windows.delete(appId);
    delete osState.windows[appId];
    delete osState.explorers[appId];

    if (removedActiveWindow) {
      osState.activeWindowId = removedModal
        && isVisibleWindow(preferredOwner)
        ? preferredOwner.id
        : visibleNonModalWindows()[0]?.id || null;
    }

    if (removedModal) {
      overlayRouteOwnerId = null;
    }

    saveOsState();
    applyWindowState();
    syncUrlToWindowStack();
    if (removedActiveWindow) {
      const ownerId = opener?.closest("[data-window-id]")?.dataset.windowId;
      if (opener?.getClientRects().length && (opener === startButton || (ownerId || null) === osState.activeWindowId)) {
        opener.focus({ preventScroll: true });
      } else {
        focusActiveContent();
      }
    }
  };

  const animateWindow = windowMotion(isCompactMode);
  const taskbarButton = id => Array.from(taskbarApps.children).find(button => button.dataset.taskbarApp === id);
  const taskbarBounds = id => taskbarButton(id)?.getBoundingClientRect();

  const minimizeWindowState = (appId) => {
    const item = osState.windows[appId] || ensureWindowState(appId, "normal");

    if (!item || item.capabilities?.minimize === false) {
      return;
    }

    animateWindow(appWindows.find(root => root.dataset.windowId === appId), taskbarBounds(appId), false);
    item.previousState = item.state === "minimized" ? item.previousState || "normal" : item.state;
    item.state = "minimized";

    const wasActive = osState.activeWindowId === appId;
    if (wasActive) {
      osState.activeWindowId = visibleNonModalWindows()[0]?.id || null;
    }

    saveOsState();
    applyWindowState();
    syncUrlToWindowStack();
    if (wasActive) focusActiveContent();
  };

  const toggleMaximizeWindowState = (appId) => {
    const item = osState.windows[appId] || ensureWindowState(appId, "normal");

    if (!item || item.capabilities?.maximize === false) {
      return;
    }

    if (item.state === "maximized") {
      const restoreBounds = item.restoreBounds || defaultWindowBounds(appId);
      Object.assign(item, clampWindowBounds(appId, restoreBounds));
      item.state = "normal";
    } else {
      item.restoreBounds ??= clampWindowBounds(appId, item);
      item.state = "maximized";
    }

    focusWindowState(appId, { save: false });
    saveOsState();
    applyWindowState();
    syncUrlToWindowStack();
  };

  // A fresh visit should show the requested page, even with an existing desktop.
  // Keep other windows available on the taskbar without covering the new page.
  const showDesktop = (historyState) => {
    const shell = osState.windows[historyState?.windowId];
    const owner = shell?.url === desktopUrl && !isModalApplication(shell) ? shell : null;
    for (const item of visibleNonModalWindows()) {
      if (item === owner) continue;
      item.previousState = item.state;
      item.state = "minimized";
    }
    directModalRouteId = null;
    overlayRouteOwnerId = null;
    osState.activeWindowId = owner?.id || null;
    if (owner) {
      if (isExplorerWindowId(owner.id)) owner.explorerMode = explorerMode(owner, historyState);
      owner.state = routePresentation(owner, historyState);
      owner.z = nextWindowZ();
    }
  };

  const syncPageToOsState = () => {
    const pageUrl = normalizePath(document.body?.dataset.pageUrl);
    const historyState = window.history.state;

    if (isDesktopPath()) {
      showDesktop(historyState);
      saveOsState();
      syncUrlToWindowStack();
      return;
    }

    if (!historyState?.michael95WindowRoute) {
      for (const item of visibleNonModalWindows()) {
        if (normalizePath(item.url) === pageUrl) continue;
        item.previousState = item.state;
        item.state = "minimized";
      }
    }

    const app = Object.values(applications).find((item) => normalizePath(item.url) === pageUrl);

    if (!app) {
      return;
    }

    const restored = osState.windows[historyState?.windowId];
    const isCopy = app.id.startsWith("document-") && restored?.contentWindowId === app.id && restored.id !== app.id;
    if (document.body?.dataset.pageKind === "explorer" || isCopy) {
      const routeInstance = [
        restored,
        osState.windows[osState.activeWindowId]
      ].find((item) => item && normalizePath(item.url) === pageUrl);
      const instanceId = routeInstance?.id
        || allocateExplorerInstanceId([...Object.keys(osState.windows), ...Object.keys(applications)]);
      const routeWindow = appWindows.find((windowEl) => windowEl.dataset.windowId === app.id);
      rekeyWindowDom(routeWindow, instanceId, app.id);
      const instanceApp = { ...app, id: instanceId, contentWindowId: app.id };
      applications[instanceId] = instanceApp;
      presentRouteWindow(instanceApp);
      syncUrlToWindowStack({ mode: "replace" });
      return;
    }

    if (isModalApplication(app)) {
      overlayRouteOwnerId = resolveRouteOwner()?.id || null;
      directModalRouteId = app.id;
    }

    presentRouteWindow(app);

    syncUrlToWindowStack({ mode: "replace" });
  };

  const windowFragmentCache = new Map();
  let osContextPromise = null;

  const fragmentUrlForRoute = (url) => {
    const routeUrl = normalizePath(url);

    return routeUrl === desktopUrl ? "/window.html" : `${routeUrl}window.html`;
  };

  const fetchWindowFragment = async (url) => {
    const routeUrl = normalizePath(url);

    if (!windowFragmentCache.has(routeUrl)) {
      const loadFragment = async ({ cache = "no-cache", cacheBuster = false } = {}) => {
        const fragmentUrl = fragmentUrlForRoute(routeUrl);
        const requestUrl = cacheBuster
          ? `${fragmentUrl}${fragmentUrl.includes("?") ? "&" : "?"}window-contract=${encodeURIComponent(windowContractVersion)}`
          : fragmentUrl;
        const response = await fetch(requestUrl, { credentials: "same-origin", cache });

        if (!response.ok) {
          throw new Error(`Unable to load the window fragment for ${routeUrl}`);
        }

        const fragmentDocument = new DOMParser().parseFromString(await response.text(), "text/html");
        const fragmentVersion = fragmentDocument.querySelector("[data-window-contract-version]")?.dataset.windowContractVersion;

        return { fragmentDocument, fragmentVersion };
      };

      const request = loadFragment().then(async ({ fragmentDocument, fragmentVersion }) => {
        if (isWindowContractCompatible(windowContractVersion, fragmentVersion)) {
          return fragmentDocument;
        }

        const refreshed = await loadFragment({ cache: "reload", cacheBuster: true });

        if (!isWindowContractCompatible(windowContractVersion, refreshed.fragmentVersion)) {
          throw new Error(`Window fragment contract mismatch for ${routeUrl}`);
        }

        return refreshed.fragmentDocument;
      }).catch((error) => {
        windowFragmentCache.delete(routeUrl);
        throw error;
      });

      windowFragmentCache.set(routeUrl, request.then((fragment) => {
        rememberRouteMetadata(routeUrl, fragment);
        if (normalizePath(window.location.pathname) === routeUrl) applyRouteMetadata(routeUrl);
        return fragment;
      }));
    }

    return windowFragmentCache.get(routeUrl);
  };

  const registerFragmentApplications = (fragmentDocument) => {
    Array.from(fragmentDocument?.querySelectorAll("[data-window-id]") || []).forEach((sourceWindow) => {
      const app = readWindowMetadata(sourceWindow);

      if (app) {
        applications[app.id] = { ...applications[app.id], ...app };
      }
    });
  };

  const mountDesktopShortcuts = (fragmentDocument) => {
    if (!desktop || shortcuts.length > 0) {
      return;
    }

    Array.from(fragmentDocument?.querySelectorAll(".desktop-shortcut") || []).forEach((sourceShortcut) => {
      desktop.append(document.importNode(sourceShortcut, true));
    });
    shortcuts = Array.from(document.querySelectorAll(".desktop-shortcut"));
    bindShortcuts();
  };

  const ensureOsContext = () => {
    if (!osContextPromise) {
      osContextPromise = fetchWindowFragment(desktopUrl).then((fragmentDocument) => {
        registerFragmentApplications(fragmentDocument);
        mountDesktopShortcuts(fragmentDocument);
        return fragmentDocument;
      }).catch((error) => {
        osContextPromise = null;
        throw error;
      });
    }

    return osContextPromise;
  };

  const rekeyWindowDom = (appWindow, instanceId, contentWindowId) => {
    if (!appWindow || !instanceId || !contentWindowId) {
      return appWindow;
    }

    appWindow.dataset.windowId = instanceId;
    appWindow.dataset.windowContentId = contentWindowId;
    const ids = new Map();
    const copy = instanceId !== contentWindowId && contentWindowId.startsWith("document-");
    // Copies can contain headings, footnotes and labels with author-defined IDs.
    for (const element of [appWindow, ...appWindow.querySelectorAll("[id]")]) {
      const id = element.id;
      if (!id) continue;
      if (id === contentWindowId || id.startsWith(contentWindowId + "-")) {
        ids.set(id, instanceId + id.slice(contentWindowId.length));
      } else if (copy) {
        ids.set(id, instanceId + "-" + id);
      }
      if (ids.has(id)) element.id = ids.get(id);
    }
    const references = ["aria-controls", "aria-labelledby", "aria-describedby", "for"];
    const selector = references.map(name => "[" + name + "]").join(", ");
    for (const element of [appWindow, ...appWindow.querySelectorAll(selector)]) {
      for (const name of references) {
        const value = element.getAttribute(name);
        if (value) element.setAttribute(name, value.split(/\s+/).map(token => ids.get(token) || token).join(" "));
      }
    }
    if (copy) {
      for (const link of appWindow.querySelectorAll('a[href^="#"]')) {
        const id = link.getAttribute("href").slice(1);
        if (ids.has(id)) link.setAttribute("href", "#" + ids.get(id));
      }
    }

    return appWindow;
  };

  const syncExplorerTreeLocation = (context, location, contentWindowId) => {
    const tree = context?.tree;

    if (!tree) {
      return;
    }

    const targetPath = normalizePath(location);
    let selectedRow = null;

    tree.querySelectorAll("[data-open-kind='folder']").forEach((link) => {
      const row = link.closest(".tree-row");
      const linkPath = normalizePath(new URL(link.href || link.dataset.openUrl || desktopUrl, window.location.href).pathname);
      const linkWindowId = link.dataset.openWindowId || null;
      const selected = linkPath === targetPath
        && (!contentWindowId || linkWindowId === contentWindowId || (!linkWindowId && contentWindowId === "desktop"));

      row?.classList.toggle("is-selected", selected);
      if (selected) {
        link.setAttribute("aria-current", "page");
        selectedRow = row;
      } else {
        link.removeAttribute("aria-current");
      }

      const icon = row?.querySelector("[data-tree-folder-icon]");
      if (icon) {
        icon.src = selected ? icon.dataset.openIcon : icon.dataset.closedIcon;
      }
    });

    const siteDrive = tree.querySelector("[data-tree-node-id='site-drive']");
    const siteDriveRow = siteDrive?.querySelector(":scope > .tree-row");
    siteDriveRow?.classList.toggle(
      "is-selected-parent",
      Boolean(selectedRow && selectedRow !== siteDriveRow && siteDrive?.contains(selectedRow))
    );

    let ancestor = selectedRow?.closest("li")?.parentElement?.closest("[data-tree-node-id]") || null;
    let stateChanged = false;
    const treeState = ensureExplorerTreeState(context);

    while (ancestor) {
      const toggle = ancestor.querySelector(":scope > .tree-row [data-tree-toggle]");
      const childList = ancestor.querySelector(":scope > ul");

      if (toggle && childList) {
        toggle.textContent = "-";
        toggle.setAttribute("aria-expanded", "true");
        toggle.parentElement.querySelector(".tree-link")?.setAttribute("aria-expanded", "true");
        childList.hidden = false;
        ancestor.classList.remove("is-collapsed");

        if (treeState.expanded[ancestor.dataset.treeNodeId] !== true) {
          treeState.expanded[ancestor.dataset.treeNodeId] = true;
          stateChanged = true;
        }
      }

      ancestor = ancestor.parentElement?.closest("[data-tree-node-id]") || null;
    }

    const links = Array.from(tree.querySelectorAll(".tree-link"));
    setTabStop(links, selectedRow?.querySelector(".tree-link") || links[0]);
    if (stateChanged) {
      saveOsState();
    }
  };

  const scopeExplorerTreeIds = (tree, instanceId) => {
    if (!tree || !instanceId || tree.dataset.treeIdsScoped === instanceId) {
      return;
    }

    const idMap = new Map();
    tree.querySelectorAll("[id]").forEach((element) => {
      const originalId = element.id;
      const scopedId = `${instanceId}--${originalId}`;
      idMap.set(originalId, scopedId);
      element.id = scopedId;
    });

    tree.querySelectorAll("[aria-controls]").forEach((element) => {
      const targetId = idMap.get(element.getAttribute("aria-controls"));
      if (targetId) {
        element.setAttribute("aria-controls", targetId);
      }
    });

    tree.dataset.treeIdsScoped = instanceId;
  };

  const hydrateExplorerWindowDom = (item, sourceWindow, existing) => {
    const sourceContents = sourceWindow?.querySelector(".explorer-contents");
    const existingContents = existing?.querySelector(".explorer-contents");
    const context = explorerContexts.find((candidate) => candidate.windowEl === existing);

    if (!sourceContents || !existingContents || !context) {
      return null;
    }

    const importedContents = document.importNode(sourceContents, true);
    const sourceStatus = sourceWindow.querySelector(".explorer-statusbar");
    const existingStatus = existing.querySelector(".explorer-statusbar");
    const sourceTitle = sourceWindow.querySelector(".window-title span");
    const existingTitle = existing.querySelector(".window-title span");
    const sourceTitleIcon = sourceWindow.querySelector(".window-title img");
    const existingTitleIcon = existing.querySelector(".window-title img");

    existing.dataset.windowContentId = item.contentWindowId || item.id;
    existing.dataset.windowUrl = item.url;
    existing.dataset.windowTitle = item.title;
    existing.dataset.windowIcon = item.icon;
    existing.dataset.windowContractVersion = sourceWindow.dataset.windowContractVersion;

    if (sourceTitle && existingTitle) {
      existingTitle.dataset.exploreTitle = sourceTitle.textContent;
      existingTitle.textContent = sourceTitle.textContent;
    }

    if (sourceTitleIcon && existingTitleIcon) {
      existingTitleIcon.src = sourceTitleIcon.getAttribute("src");
    }

    if (sourceStatus && existingStatus) {
      existingStatus.replaceChildren(...Array.from(sourceStatus.childNodes).map((node) => document.importNode(node, true)));
    }

    existing.removeAttribute("data-compact-tree");
    existingContents.replaceWith(importedContents);
    Object.assign(context, createExplorerContext(importedContents.querySelector("[data-explorer-list]"), existing));
    syncExplorerTreeLocation(context, item.url, item.contentWindowId || item.id);
    bindExplorerView(context);
    return existing;
  };

  const hydrateWindowDom = async (item, { apply = true } = {}) => {
    if (!item?.id || !item.url || item.state === "minimized") {
      return null;
    }

    const existing = appWindows.find((windowEl) => windowEl.dataset.windowId === item.id);

    if (existing
      && normalizePath(existing.dataset.windowUrl) === normalizePath(item.url)
      && (existing.dataset.windowContentId || existing.dataset.windowId) === (item.contentWindowId || item.id)) {
      return existing;
    }

    const contentWindowId = item.contentWindowId || item.id;
    const fragmentDocument = await fetchWindowFragment(item.url);
    const sourceWindow = Array.from(fragmentDocument.querySelectorAll("[data-window-id]"))
      .find((windowEl) => windowEl.dataset.windowId === contentWindowId);

    if (!sourceWindow) {
      throw new Error(`Window content ${contentWindowId} was not found at ${item.url}`);
    }

    if (existing && isExplorerWindowId(item.id) && sourceWindow.querySelector(".explorer-contents")) {
      const hydratedExplorer = hydrateExplorerWindowDom(item, sourceWindow, existing);

      if (hydratedExplorer) {
        if (apply) {
          applyWindowState();
        }

        return hydratedExplorer;
      }
    }

    const imported = document.importNode(sourceWindow, true);
    rekeyWindowDom(imported, item.id, contentWindowId);
    imported.hidden = !apply;

    if (existing) {
      unregisterDynamicWindow(existing);
      existing.replaceWith(imported);
    } else {
      desktop?.append(imported);
    }

    registerDynamicWindow(imported);

    if (apply) {
      applyWindowState();
    }

    return imported;
  };

  const proposedWindowState = (appId, requestedState) => {
    const existing = osState.windows[appId] || null;
    const app = applications[appId] || existing;

    if (!app) {
      return null;
    }

    applications[appId] = { ...applications[appId], ...app, id: appId };
    const restoreBounds = openingBounds(appId);
    const bounds = clampWindowBounds(appId, restoreBounds);
    const state = isModalApplication(app)
      ? "normal"
      : requestedState || (existing?.state === "minimized"
        ? existing.previousState === "maximized" ? "maximized" : "normal"
        : existing?.state || "normal");

    return {
      ...existing,
      ...applications[appId],
      ...bounds,
      capabilities: { ...defaultCapabilities, ...(app.capabilities || {}) },
      state,
      previousState: "normal",
      restoreBounds,
      z: existing?.z || Date.now()
    };
  };

  const fallbackWindowNavigation = (item) => {
    if (!item) {
      return;
    }

    osState.windows[item.id] = { ...item, z: nextWindowZ() };
    osState.activeWindowId = item.id;
    directModalRouteId = isModalApplication(item) ? item.id : null;
    saveOsState();
    window.location.assign(item.url);
  };

  const activateWindow = (appId, { requestedState, historyMode = "push", directModal = false, folderMode } = {}) => {
    const launcher = document.activeElement;
    const activationId = Symbol(appId);
    latestWindowActivations.set(appId, activationId);
    const activation = (async () => {
      const proposed = proposedWindowState(appId, requestedState);

      if (!proposed) {
        return null;
      }

      if (folderMode && isExplorerWindowId(appId)) proposed.explorerMode = folderMode;
      const priorOwnerId = resolveRouteOwner()?.id || null;
      const opening = !osState.windows[appId];
      const restoring = osState.windows[appId]?.state === "minimized" ? taskbarBounds(appId) : null;
      const replacingDirectModalRoute = Boolean(directModalRouteId && directModalRouteId !== appId);
      let root;

      try {
        root = await hydrateWindowDom(proposed, { apply: false });
      } catch (error) {
        if (activationId !== latestWindowActivations.get(appId)) {
          return null;
        }

        throw error;
      }

      if (activationId !== latestWindowActivations.get(appId)) {
        return root;
      }

      if (opening && root && launcher !== document.body && !launcher.matches("[data-taskbar-app]")) {
        windowOpeners.set(root, launcher);
      }
      osState.windows[appId] = { ...proposed, z: nextWindowZ() };
      rememberTaskbarOrder(appId);
      osState.activeWindowId = appId;

      if (isModalApplication(proposed)) {
        overlayRouteOwnerId = priorOwnerId;
        directModalRouteId = directModal ? appId : null;
      } else {
        overlayRouteOwnerId = null;
        directModalRouteId = null;
      }

      saveOsState();
      applyWindowState();

      if (restoring) animateWindow(root, restoring, true);
      if (!isModalApplication(proposed) || directModal) {
        syncUrlToWindowStack({ mode: replacingDirectModalRoute ? "replace" : historyMode });
      }

      focusActiveContent();
      return root;
    })();

    return activation;
  };

  const activateTaskbarWindow = async (appId) => {
    const current = osState.windows[appId];

    if (!current || isModalApplication(current)) {
      return;
    }

    if (current.state !== "minimized" && osState.activeWindowId === appId) {
      focusActiveContent();
      return;
    }

    const requestedState = current.state === "minimized"
      ? current.previousState === "maximized" ? "maximized" : "normal"
      : current.state;
    const proposed = proposedWindowState(appId, requestedState);

    const done = beginBusy(taskbarButton(appId), "Opening " + current.title + "…");
    try {
      await activateWindow(appId, { requestedState, historyMode: "replace" });
    } catch {
      fallbackWindowNavigation(proposed);
    } finally {
      done();
    }
  };

  const hydratePersistedWindows = async () => {
    const missingVisibleWindows = Object.values(osState.windows)
      .filter((item) => item.state !== "minimized")
      .filter((item) => !appWindows.some((windowEl) => windowEl.dataset.windowId === item.id
        && normalizePath(windowEl.dataset.windowUrl) === normalizePath(item.url)));

    await Promise.allSettled(missingVisibleWindows.map((item) => hydrateWindowDom(item)));
    applyWindowState();
  };

  const activateRouteUrl = async (url, historyState = window.history.state) => {
    const routeUrl = normalizePath(url);
    if (directModalRouteId) delete osState.windows[directModalRouteId];

    // My Computer and the drive share "/" with the desktop.
    const shellId = routeUrl === desktopUrl && ["my-computer", "my-documents"].includes(historyState?.contentWindowId)
      ? historyState.contentWindowId : null;
    if (routeUrl === desktopUrl && !shellId) {
      showDesktop(historyState);
      saveOsState();
      applyWindowState();
      syncUrlToWindowStack();
      focusActiveContent();
      return;
    }

    const fragmentDocument = await fetchWindowFragment(routeUrl);
    if (normalizePath(window.location.pathname) !== routeUrl) return;
    const sourceWindow = fragmentDocument.querySelector(shellId ? `[data-window-id="${shellId}"]` : "[data-window-id]");
    const routeWindowId = sourceWindow?.dataset.windowId;

    if (!routeWindowId || !sourceWindow) {
      throw new Error(`No route window was found at ${routeUrl}`);
    }

    const app = readWindowMetadata(sourceWindow);
    const isExplorerRoute = sourceWindow.classList.contains("explorer-window");
    const historyInstance = osState.windows[historyState?.windowId];
    const restoreCopy = routeWindowId.startsWith("document-") && historyInstance?.contentWindowId === routeWindowId;
    const restoreExplorer = isExplorerRoute && historyState?.windowId && (!historyInstance || isExplorerWindowId(historyState.windowId));
    const instanceId = restoreCopy || restoreExplorer
      ? historyState.windowId
      : isExplorerRoute
        ? allocateExplorerInstanceId([...Object.keys(osState.windows), ...Object.keys(applications)])
        : routeWindowId;
    const instanceApp = {
      ...app,
      id: instanceId,
      contentWindowId: routeWindowId,
      url: routeUrl
    };
    applications[instanceId] = { ...applications[instanceId], ...instanceApp };
    const existing = osState.windows[instanceId];
    const restoreBounds = openingBounds(instanceId);

    osState.windows[instanceId] = {
      ...existing,
      ...applications[instanceId],
      ...restoreBounds,
      state: routePresentation(instanceApp, historyState),
      previousState: "normal",
      restoreBounds,
      z: nextWindowZ()
    };

    if (isModalApplication(applications[instanceId])) {
      overlayRouteOwnerId = resolveRouteOwner()?.id || null;
      directModalRouteId = instanceId;
    } else {
      overlayRouteOwnerId = null;
      directModalRouteId = null;
    }

    if (isExplorerRoute) {
      const item = osState.windows[instanceId];
      item.explorerMode = explorerMode(item, historyState);
      const defaultView = sourceWindow.querySelector("[data-explorer-list]")?.dataset.view;
      osState.explorers[instanceId] = navigateExplorerSession(osState.explorers[instanceId] || { view: defaultView }, routeUrl);
    }
    osState.activeWindowId = instanceId;
    rememberTaskbarOrder(instanceId);
    saveOsState();
    await hydrateWindowDom(osState.windows[instanceId]);
    applyWindowState();
    syncUrlToWindowStack();
    focusActiveContent();
  };

  function renderTaskbar() {
    if (!taskbarApps) {
      return;
    }

    const focusedId = document.activeElement?.dataset.taskbarApp;
    taskbarApps.replaceChildren();

    Object.values(osState.windows)
      .filter((item) => item.capabilities?.taskbar !== false)
      .sort((a, b) => taskbarSortIndex(a.id) - taskbarSortIndex(b.id) || (a.title || a.id).localeCompare(b.title || b.id))
      .forEach((item) => {
        const button = document.createElement("button");
        const icon = document.createElement("img");
        const label = document.createElement("span");

        button.className = "taskbar-button";
        button.type = "button";
        button.dataset.taskbarApp = item.id;
        button.addEventListener("mousedown", event => {
          if (event.button === 2) event.preventDefault();
        });
        button.classList.toggle("is-active", osState.activeWindowId === item.id && item.state !== "minimized");
        button.classList.toggle("is-minimized", item.state === "minimized");
        button.setAttribute("aria-pressed", String(osState.activeWindowId === item.id && item.state !== "minimized"));
        icon.src = item.icon || applications[item.id]?.icon || "/images/win95-icons/w95_16.ico";
        icon.alt = "";
        const title = item.title || applications[item.id]?.title || item.id;
        label.textContent = isExplorerWindowId(item.id) && explorerMode(item) === "explore" ? "Exploring - " + title : title;

        // Compact mode hides inactive labels but the buttons still need names.
        button.setAttribute("aria-label", label.textContent);
        button.dataset.tip = label.textContent;
        button.append(icon, label);
        button.addEventListener("click", () => {
          activateTaskbarWindow(item.id);
        });

        taskbarApps.append(button);
        if (focusedId === item.id) button.focus({ preventScroll: true });
      });
    const current = taskbarButton(focusedId || osState.activeWindowId);
    if (current && taskbarApps.scrollWidth > taskbarApps.clientWidth) {
      const strip = taskbarApps.getBoundingClientRect();
      const bounds = current.getBoundingClientRect();
      if (bounds.left < strip.left) taskbarApps.scrollLeft += bounds.left - strip.left;
      else if (bounds.right > strip.right) taskbarApps.scrollLeft += bounds.right - strip.right;
    }
  }

  const closeViewMenu = (context) => {
    const contexts = context ? [context] : explorerContexts;

    contexts.forEach((item) => {
      if (item.viewMenu?.contains(document.activeElement)) item.viewMenuButton?.focus();
      item.viewMenu?.classList.remove("is-open");
      item.viewMenuButton?.setAttribute("aria-expanded", "false");
    });
  };

  const toggleViewMenu = (context) => {
    if (!context?.viewMenu || !context.viewMenuButton) {
      return;
    }

    const isOpen = context.viewMenu.classList.toggle("is-open");
    context.viewMenuButton.setAttribute("aria-expanded", String(isOpen));

    if (isOpen) {
      closeStartMenu();
      explorerContexts.forEach((item) => {
        if (item !== context) {
          closeViewMenu(item);
        }
      });
    }
  };

  const fileName = (item) => (item.dataset.name || "").toLocaleLowerCase();
  const fileType = (item) => (item.dataset.type || "").toLocaleLowerCase();
  const fileDate = (item) => item.dataset.date || "";

  const setFileIconPosition = (context, item, x, y) => {
    if (!context?.list) {
      return { x: 0, y: 0 };
    }

    const maxX = Math.max(8, context.list.scrollWidth - item.offsetWidth - 10, x);
    const maxY = Math.max(8, context.list.scrollHeight - item.offsetHeight - 10, y);
    const nextX = Math.round(clamp(x, 8, maxX));
    const nextY = Math.round(clamp(y, 8, maxY));
    item.style.setProperty("--x", `${nextX}px`);
    item.style.setProperty("--y", `${nextY}px`);
    return { x: nextX, y: nextY };
  };

  function lineUpExplorerIcons(context, { save = false, items = context.fileItems, startY = 8 } = {}) {
    if (!context?.list || context.list.hasAttribute("data-book-list") || context.fileItems.length === 0) {
      return;
    }

    const state = ensureExplorerState(context);
    const iconWidth = 108;
    const iconHeight = 82;
    const gapX = 16;
    const gapY = 10;
    const startX = 8;
    const availableWidth = Math.max(iconWidth, context.list.clientWidth - startX * 2);
    const columns = Math.max(1, Math.floor((availableWidth + gapX) / (iconWidth + gapX)));

    items.forEach((item, index) => {
      const x = startX + (index % columns) * (iconWidth + gapX);
      const y = startY + Math.floor(index / columns) * (iconHeight + gapY);
      const next = setFileIconPosition(context, item, x, y);

      if (save) {
        state.icons[item.dataset.fileId] = next;
      }
    });

    const rows = Math.ceil(items.length / columns);
    context.list.style.setProperty("--icons-flow-height", `${startY + rows * (iconHeight + gapY) + 12}px`);

    if (save) {
      saveOsState();
    }
  }

  const applySavedExplorerIconPositions = (context) => {
    if (!context?.list || context.list.hasAttribute("data-book-list")) {
      return;
    }

    const state = ensureExplorerState(context);
    const missing = [];
    let maxBottom = 0;
    for (const item of context.fileItems) {
      const saved = state.icons[item.dataset.fileId];
      if (saved) {
        setFileIconPosition(context, item, saved.x, saved.y);
        maxBottom = Math.max(maxBottom, saved.y + item.offsetHeight);
      } else {
        missing.push(item);
      }
    }

    // Newly published items must not overwrite manually positioned icons.
    if (missing.length) {
      lineUpExplorerIcons(context, { save: true, items: missing, startY: maxBottom + 8 });
      return;
    }
    context.list.style.setProperty("--icons-flow-height", `${maxBottom + 18}px`);
  };

  const sortExplorerItems = (context, sort, { save = false, lineUp = false } = {}) => {
    if (!context?.list) {
      return;
    }

    const sorted = [...context.fileItems].sort((a, b) => {
      if (sort === "type") {
        return fileType(a).localeCompare(fileType(b)) || fileName(a).localeCompare(fileName(b));
      }

      if (sort === "date") {
        return fileDate(b).localeCompare(fileDate(a)) || fileName(a).localeCompare(fileName(b));
      }

      return fileName(a).localeCompare(fileName(b));
    });

    // Preserve the array captured by the keyboard handlers across re-sorts.
    context.fileItems.splice(0, context.fileItems.length, ...sorted);
    sorted.forEach((item) => context.list.append(item));
    if (!context.list.querySelector(".is-selected")) setTabStop(sorted, sorted[0]);
    ensureExplorerState(context).sort = sort;

    if (lineUp) {
      lineUpExplorerIcons(context, { save: ensureExplorerState(context).view === "icons" });
    }

    if (save) {
      saveOsState();
    }
  };

  const setExplorerView = (context, view, { save = false, persist = true } = {}) => {
    if (!context?.list) {
      return;
    }

    const state = ensureExplorerState(context);
    const { list, scrollPositions } = context;
    const switching = list.dataset.view !== view && list.clientHeight > 0;
    let anchor;
    if (switching) {
      const bounds = list.getBoundingClientRect();
      const headerBottom = list.querySelector(".file-header")?.getBoundingClientRect().bottom || bounds.top;
      const visible = item => {
        const rect = item.getBoundingClientRect();
        return rect.bottom > headerBottom && rect.top < bounds.bottom &&
          rect.right > bounds.left && rect.left < bounds.right;
      };
      const selected = list.querySelector(".is-selected");
      if (selected && visible(selected)) anchor = selected;
      else if (!scrollPositions.has(view)) anchor = context.fileItems.find(visible);
      scrollPositions.set(list.dataset.view, { left: list.scrollLeft, top: list.scrollTop });
    }
    if (persist) {
      state.view = view;
      osState.folderViews[state.viewFolder] = view;
    }
    context.list.dataset.view = view;
    syncToolbar(context, view);

    context.viewOptionButtons.forEach((button) => {
      button.setAttribute("aria-checked", String(button.dataset.viewOption === view));
    });

    if (context.lineUpIconsButton) {
      context.lineUpIconsButton.disabled = view !== "icons" || context.list.hasAttribute("data-book-list");
    }

    if (view === "icons") {
      applySavedExplorerIconPositions(context);
    }

    if (switching) {
      const position = scrollPositions.get(view);
      list.scrollLeft = position?.left || 0;
      list.scrollTop = position?.top || 0;
      anchor?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    if (save) {
      saveOsState();
    }
  };

  const setTreeNodeExpanded = (toggle, expanded, { save = false } = {}) => {
    const context = explorerContexts.find((item) => item.tree?.contains(toggle));
    const node = toggle.closest("[data-tree-node-id]");
    const childList = node?.querySelector(":scope > ul");

    if (!node || !childList) {
      return;
    }

    toggle.textContent = expanded ? "-" : "+";
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.parentElement.querySelector(".tree-link")?.setAttribute("aria-expanded", String(expanded));
    childList.hidden = !expanded;
    node.classList.toggle("is-collapsed", !expanded);

    if (save) {
      ensureExplorerTreeState(context).expanded[node.dataset.treeNodeId] = expanded;
      saveOsState();
    }
  };

  const openExplorerItemInWindow = (event, trigger, context) => {
    if (trigger?.dataset.openKind === "folder") {
      return false;
    }

    const targetWindowId = trigger?.dataset.openWindowId;

    if (!targetWindowId || !context?.windowEl || (typeof event.button === "number" && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return false;
    }

    const sourceWindowId = explorerId(context);
    const sourceWindow = osState.windows[sourceWindowId];
    const destination = new URL(trigger.href || trigger.dataset.openUrl || desktopUrl, window.location.href);

    if (!sourceWindow || destination.origin !== window.location.origin) {
      return false;
    }

    const windowKind = trigger.dataset.openWindowKind || applications[targetWindowId]?.windowKind || "normal";

    if (!applications[targetWindowId]) {
      applications[targetWindowId] = {
        id: targetWindowId,
        title: trigger.dataset.name || trigger.textContent.trim() || targetWindowId,
        url: normalizePath(destination.pathname),
        icon: trigger.dataset.openIcon || trigger.querySelector("img")?.getAttribute("src") || "/images/win95-icons/w95_16.ico",
        kind: "document",
        windowKind,
        defaultX: 124,
        defaultY: 46,
        defaultWidth: 820,
        defaultHeight: 560,
        minWidth: 360,
        minHeight: 260,
        capabilities: windowKind === modalWindowKind
          ? { ...defaultCapabilities, minimize: false, maximize: false, fixedSize: true, taskbar: false }
          : { ...defaultCapabilities }
      };
    }

    applications[targetWindowId] = {
      ...applications[targetWindowId],
      url: normalizePath(destination.pathname),
      windowKind
    };

    const existingTarget = osState.windows[targetWindowId];
    const targetState = isModalApplication(applications[targetWindowId])
      ? "normal"
      : existingTarget?.state && existingTarget.state !== "minimized"
      ? existingTarget.state
      : existingTarget?.previousState === "maximized" || sourceWindow.state === "maximized" ? "maximized" : "normal";
    const proposed = proposedWindowState(targetWindowId, targetState);

    if (!proposed) {
      return false;
    }

    event.preventDefault();
    event.stopPropagation();
    closeStartMenu();
    closeViewMenu();

    const done = beginBusy(context.windowEl, "Opening " + proposed.title + "…");
    activateWindow(targetWindowId, { requestedState: targetState })
      .catch(() => fallbackWindowNavigation(proposed)).finally(done);
    return true;
  };

  const navigateExplorerToFolder = (event, trigger, context) => {
    if (trigger?.dataset.openKind !== "folder" || !context?.windowEl) {
      return false;
    }

    if ((typeof event.button === "number" && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return false;
    }

    const destination = new URL(trigger.href || trigger.dataset.openUrl || desktopUrl, window.location.href);

    if (destination.origin !== window.location.origin || (normalizePath(destination.pathname) === desktopUrl && !trigger.dataset.openWindowId)) {
      return false;
    }

    const sourceWindowId = explorerId(context);
    const sourceWindow = osState.windows[sourceWindowId];
    const targetWindowId = trigger.dataset.openWindowId || explorerWindowIdForUrl(destination.pathname);

    if (!sourceWindow || !targetWindowId) {
      return false;
    }

    event.preventDefault();
    event.stopPropagation();
    closeStartMenu();
    closeViewMenu();

    if (sourceWindow.contentWindowId === targetWindowId && normalizePath(sourceWindow.url) === normalizePath(destination.pathname)) {
      latestExplorerNavigations.delete(sourceWindowId);
      context.windowEl.removeAttribute("data-compact-tree");
      focusWindowState(sourceWindowId);
      focusActiveContent({ restore: false });
      return true;
    }

    const navigationId = Symbol(sourceWindowId);
    latestExplorerNavigations.set(sourceWindowId, navigationId);

    const done = beginBusy(context.windowEl, "Opening " + (trigger.dataset.name || trigger.textContent.trim()) + "…");
    fetchWindowFragment(destination.pathname).then(async (fragmentDocument) => {
      if (navigationId !== latestExplorerNavigations.get(sourceWindowId)) {
        return;
      }

      const sourceTargetWindow = Array.from(fragmentDocument.querySelectorAll("[data-window-id]"))
        .find((windowEl) => windowEl.dataset.windowId === targetWindowId);
      const targetApp = readWindowMetadata(sourceTargetWindow);

      if (!targetApp) {
        throw new Error(`Explorer window ${targetWindowId} was not found at ${destination.pathname}`);
      }

      const instanceApp = {
        ...targetApp,
        id: sourceWindowId,
        contentWindowId: targetWindowId,
        url: normalizePath(destination.pathname)
      };
      const nextWindow = navigateExplorerWindow(sourceWindow, instanceApp, {
        instanceId: sourceWindowId,
        contentWindowId: targetWindowId,
        z: nextWindowZ()
      });

      if (!nextWindow) {
        throw new Error(`Explorer window ${sourceWindowId} could not navigate to ${destination.pathname}`);
      }

      applications[sourceWindowId] = { ...applications[sourceWindowId], ...instanceApp };
      osState.windows[sourceWindowId] = nextWindow;
      osState.explorers[sourceWindowId] = navigateExplorerSession(
        ensureExplorerState(context),
        normalizePath(destination.pathname)
      );
      osState.activeWindowId = sourceWindowId;
      saveOsState();
      await hydrateWindowDom(nextWindow);

      if (navigationId !== latestExplorerNavigations.get(sourceWindowId)) {
        return;
      }

      applyWindowState();
      syncUrlToWindowStack({ mode: "push" });
      focusActiveContent({ restore: false });
    }).catch(() => {
      if (navigationId === latestExplorerNavigations.get(sourceWindowId)) window.location.assign(destination.href);
    }).finally(done);
    return true;
  };

  const bindExplorerTree = (context) => {
    if (!context?.tree) {
      return;
    }

    if (context.tree.dataset.treeBound === "true") {
      return;
    }

    scopeExplorerTreeIds(context.tree, explorerId(context));
    const state = ensureExplorerTreeState(context);
    const toggles = Array.from(context.tree.querySelectorAll("[data-tree-toggle]"));
    const links = Array.from(context.tree.querySelectorAll(".tree-link"));
    context.tree.addEventListener("focusin", (event) => {
      if (links.includes(event.target)) setTabStop(links, event.target);
    });
    context.tree.addEventListener("keydown", (event) => {
      const link = event.target;
      if (!links.includes(link) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const node = link.closest("li");
      const toggle = node.querySelector(":scope > .tree-row [data-tree-toggle]");
      const expanded = toggle?.getAttribute("aria-expanded") === "true";
      if (event.key === "ArrowRight") {
        if (toggle && !expanded) setTreeNodeExpanded(toggle, true, { save: true });
        else node.querySelector(":scope > ul .tree-link")?.focus();
      } else if (event.key === "ArrowLeft") {
        if (expanded) setTreeNodeExpanded(toggle, false, { save: true });
        else node.parentElement.closest("li")?.querySelector(":scope > .tree-row .tree-link")?.focus();
      } else {
        const visible = links.filter((item) => item.getClientRects().length);
        const index = visible.indexOf(link);
        const next = event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1
          : index + (event.key === "ArrowUp" ? -1 : 1);
        visible[next]?.focus();
      }
    });

    toggles.forEach((toggle) => {
      const node = toggle.closest("[data-tree-node-id]");
      const id = node?.dataset.treeNodeId;
      const link = toggle.parentElement.querySelector(".tree-link");
      toggle.tabIndex = -1;
      toggle.setAttribute("aria-label", link.textContent.trim());
      const saved = id ? state.expanded[id] : undefined;
      const defaultExpanded = toggle.dataset.treeDefaultExpanded === "true";
      const expanded = typeof saved === "boolean" ? saved : defaultExpanded;

      setTreeNodeExpanded(toggle, expanded);

      toggle.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        link.focus({ preventScroll: true });
        setTreeNodeExpanded(toggle, toggle.getAttribute("aria-expanded") !== "true", { save: true });
      });
    });

    context.tree.querySelectorAll("[data-open-kind='folder']").forEach((link) => {
      link.addEventListener("click", (event) => {
        navigateExplorerToFolder(event, link, context);
      });
    });

    context.tree.querySelectorAll("[data-open-window-id]").forEach((link) => {
      link.addEventListener("click", (event) => {
        openExplorerItemInWindow(event, link, context);
      });
    });

    context.tree.querySelectorAll("[data-drive-alert]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openDeviceErrorDialog(button.dataset.driveAlert);
      });
    });

    context.tree.querySelectorAll("[data-tree-select]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        context.tree.querySelectorAll(".tree-row.is-selected").forEach((row) => row.classList.remove("is-selected"));
        button.closest(".tree-row")?.classList.add("is-selected");
      });
    });

    syncExplorerTreeLocation(
      context,
      context.windowEl?.dataset.windowUrl || desktopUrl,
      context.windowEl?.dataset.windowContentId || context.windowEl?.dataset.windowId
    );
    context.tree.dataset.treeBound = "true";
  };

  const selectExplorerFile = (context, item) => {
    selectExclusive(context.fileItems, item);
    const status = context.windowEl.querySelector(".explorer-statusbar span:last-child");
    const books = context.list.hasAttribute("data-book-list");
    if (books) showBookPreview(context, item);
    if (!status) return;

    status.dataset.idleText ??= status.textContent;
    const selection = books ? "1 selected — " : "";
    const text = item ? selection + item.dataset.name : status.dataset.idleText;
    if (status.textContent !== text) status.textContent = text;
    status.title = text;
  };

  const bindExplorerView = (context) => {
    bindToolbar(context, view => setExplorerView(context, view, { save: true }), () => closeViewMenu(context));
    if (context.windowEl?.dataset.explorerMenuBound !== "true") {
      context.viewMenuButton?.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleViewMenu(context);
        if (context.viewMenu.classList.contains("is-open")) {
          context.viewMenu.querySelector("button")?.focus();
        }
      });

      context.viewMenu?.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const menu = event.target.closest('[role="menu"]');
        const child = event.target.closest(".window-dropdown-parent");
        const match = Array.from(menu.querySelectorAll("button:enabled")).find(button =>
          button.getClientRects().length && button.closest('[role="menu"]') === menu && button.querySelector("u")?.textContent.toLowerCase() === event.key.toLowerCase());
        if (match) {
          event.preventDefault();
          if (match.classList.contains("has-submenu")) {
            match.focus();
            match.parentElement.querySelector("[data-arrange-icons]")?.focus();
          } else match.click();
        } else if (event.key === "ArrowLeft" && menu !== context.viewMenu) {
          event.preventDefault();
          child.querySelector(".has-submenu").focus();
        } else if (child && menu === context.viewMenu && ["ArrowRight", "Enter", " "].includes(event.key)) {
          event.preventDefault();
          child.querySelector("[data-arrange-icons]").focus();
        } else {
          moveMenuFocus(event, tabStops(menu).filter((item) => item.closest('[role="menu"]') === menu));
        }
      });

      context.viewOptionButtons.forEach((button) => {
        button.addEventListener("click", () => {
          setExplorerView(context, button.dataset.viewOption, { save: true });
          closeViewMenu(context);
        });
      });

      context.arrangeIconButtons.forEach((button) => {
        button.addEventListener("click", () => {
          sortExplorerItems(context, button.dataset.arrangeIcons, { save: true, lineUp: context.list.dataset.view === "icons" });
          closeViewMenu(context);
        });
      });

      context.lineUpIconsButton?.addEventListener("click", () => {
        if (context.list.dataset.view === "icons") {
          lineUpExplorerIcons(context, { save: true });
        }

        closeViewMenu(context);
      });

      context.windowEl.dataset.explorerMenuBound = "true";
    }
    if (!context?.list) {
      return;
    }

    const state = ensureExplorerState(context);
    // The two shell folders share "/" but have different content IDs.
    const folder = context.windowEl.dataset.windowContentId || explorerId(context);
    state.view = folderView(state, folder, osState.folderViews, context.list.dataset.view);
    state.viewFolder = folder;
    const layout = state.layout && typeof state.layout === "object" ? state.layout : {};
    state.layout = layout;

    if (Number.isFinite(layout.paneWidth)) {
      context.panes?.style.setProperty("--tree-pane-width", `${layout.paneWidth}px`);
    }

    if (context.columnResizers.length) {
      const types = new Set(context.fileItems.map(fileType));
      context.list.classList.toggle("is-single-type", types.size === 1);
      context.windowEl.querySelector(".explorer-statusbar span:last-child")?.setAttribute("role", "status");
    }

    const applyColumnWidths = () => {
      for (const column of ["type", "date"]) {
        const width = layout[column + "Width"];
        context.list.style.setProperty("--file-" + column + "-width", Number.isFinite(width) ? width + "px" : "");
      }
    };
    applyColumnWidths();

    if (context.paneResizer && context.paneResizer.dataset.explorerResizeBound !== "true") {
      const resizePane = (width) => {
        const maximum = Math.max(150, (context.panes?.clientWidth || 0) - 300);
        const nextWidth = Math.round(clamp(width, 150, maximum));
        const currentState = ensureExplorerState(context);
        currentState.layout = currentState.layout && typeof currentState.layout === "object"
          ? currentState.layout
          : {};
        context.panes?.style.setProperty("--tree-pane-width", `${nextWidth}px`);
        currentState.layout.paneWidth = nextWidth;
      };
      let paneDrag = null;

      context.paneResizer.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || isCompactMode()) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        context.paneResizer.setPointerCapture(event.pointerId);
        paneDrag = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: context.tree?.getBoundingClientRect().width || 240
        };
      });

      context.paneResizer.addEventListener("pointermove", (event) => {
        if (paneDrag?.pointerId === event.pointerId) {
          resizePane(paneDrag.startWidth + event.clientX - paneDrag.startX);
        }
      });

      const finishPaneResize = (event) => {
        if (paneDrag?.pointerId !== event.pointerId) {
          return;
        }

        paneDrag = null;
        saveOsState();
      };

      context.paneResizer.addEventListener("pointerup", finishPaneResize);
      context.paneResizer.addEventListener("pointercancel", finishPaneResize);
      context.paneResizer.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }

        event.preventDefault();
        resizePane((context.tree?.getBoundingClientRect().width || 240) + (event.key === "ArrowLeft" ? -10 : 10));
        saveOsState();
      });
      context.paneResizer.dataset.explorerResizeBound = "true";
    }

    context.columnResizers.forEach((handle) => {
      if (handle.dataset.explorerResizeBound === "true") {
        return;
      }

      const column = handle.dataset.fileColumnResizer;
      const header = handle.closest(".file-header");
      const measure = () => ({
        nameWidth: header.querySelector(".file-header-name").getBoundingClientRect().width,
        typeWidth: header.querySelector(".file-header-type").getBoundingClientRect().width,
        dateWidth: header.querySelector(".file-header-date").getBoundingClientRect().width
      });
      const resize = (widths, delta) => {
        Object.assign(layout, resizeExplorerColumns(column, widths, delta));
        applyColumnWidths();
      };

      let columnDrag = null;
      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || isCompactMode()) return;
        event.preventDefault();
        handle.setPointerCapture(event.pointerId);
        columnDrag = { pointerId: event.pointerId, startX: event.clientX, widths: measure() };
      });

      handle.addEventListener("pointermove", (event) => {
        if (columnDrag?.pointerId !== event.pointerId) return;
        resize(columnDrag.widths, event.clientX - columnDrag.startX);
      });

      handle.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        resize(measure(), event.key === "ArrowLeft" ? -8 : 8);
        saveOsState();
      });

      handle.addEventListener("click", (event) => {
        // Keyboard activation or a double-click restores the default layout.
        if (event.detail === 1) return;
        delete layout.typeWidth;
        delete layout.dateWidth;
        applyColumnWidths();
        saveOsState();
      });

      const finishColumnResize = (event) => {
        if (columnDrag?.pointerId !== event.pointerId) {
          return;
        }

        columnDrag = null;
        saveOsState();
      };

      handle.addEventListener("pointerup", finishColumnResize);
      handle.addEventListener("pointercancel", finishColumnResize);
      handle.addEventListener("lostpointercapture", finishColumnResize);
      handle.dataset.explorerResizeBound = "true";
    });

    sortExplorerItems(context, state.sort || "date");
    setExplorerView(context, isCompactMode() && !context.list.hasAttribute("data-book-list") ? "list" : state.view || context.list.dataset.view || "details", { persist: false });

    bindBookViews(context, (event, link) => openExplorerItemInWindow(event, link, context));

    if (!context.list.dataset.keyboardBound) {
      context.list.dataset.keyboardBound = "true";
      bindIconNavigation(context.fileItems, item => selectExplorerFile(context, item));
    }
    context.fileItems.forEach((item) => {
      if (item.dataset.explorerItemBound === "true") {
        return;
      }

      if (!context.list.hasAttribute("data-book-list")) item.title = item.dataset.name;
      item.dataset.explorerItemBound = "true";
      item.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        selectExplorerFile(context, item);
        if (isCompactMode() || context.list.hasAttribute("data-book-list") || context.list.dataset.view !== "icons") return;

        item.focus({ preventScroll: true });
        event.preventDefault();
        closeViewMenu(context);
        item.setPointerCapture(event.pointerId);
        activeFileDrag = {
          context,
          item,
          id: item.dataset.fileId,
          startPointerX: event.clientX,
          startPointerY: event.clientY,
          startX: item.offsetLeft,
          startY: item.offsetTop,
          moved: false
        };
      });

      item.addEventListener("pointermove", (event) => {
        if (!activeFileDrag || activeFileDrag.item !== item) {
          return;
        }

        moveActiveFileDrag(event.clientX, event.clientY);
      });

      item.addEventListener("pointerup", () => {
        if (!activeFileDrag || activeFileDrag.item !== item) {
          return;
        }

        finishActiveFileDrag();
      });

      bindSelectableItem(item, {
        select: () => selectExplorerFile(context, item),
        isCompact: isCompactMode,
        open: (event) => {
          if (item.dataset.driveAlert) {
            event.stopPropagation();
            openDeviceErrorDialog(item.dataset.driveAlert);
          } else if (navigateExplorerToFolder(event, item, context) || openExplorerItemInWindow(event, item, context)) {
            event.stopImmediatePropagation();
          }
        }
      });
    });
    if (context.list.hasAttribute("data-book-list") && !context.list.querySelector(".is-selected")) {
      const first = context.list.querySelector("[data-file-item]");
      selectExplorerFile(context, first);
    }
  };

  function applyWindowState() {
    let hasMaximizedWindow = false;
    const compact = isCompactMode();
    const zIndexes = Object.values(osState.windows)
      .filter((item) => item.state !== "minimized")
      .sort((a, b) => (a.z || 0) - (b.z || 0))
      .reduce((lookup, item, index) => {
        lookup[item.id] = 10 + index;
        return lookup;
      }, {});

    appWindows.forEach((appWindow) => {
      const appId = appWindow.dataset.windowId;
      const item = osState.windows[appId];
      const controls = Array.from(appWindow.querySelectorAll("[data-window-action]"));
      if (appWindow.classList.contains("is-reading") && appId !== osState.activeWindowId) exitFocus(appWindow);

      if (!item) {
        appWindow.classList.remove("is-normal", "is-maximized", "is-minimized", "is-modal", "is-active");
        appWindow.hidden = true;
        return;
      }

      const bounds = clampWindowBounds(appId, item);
      Object.assign(item, bounds);
      const isCompactBackground = compact && osState.activeWindowId !== appId;
      appWindow.hidden = item.state === "minimized" || isCompactBackground;
      if (appWindow.classList.contains("explorer-window")) {
        const mode = explorerMode(item);
        appWindow.dataset.explorerMode = mode;
        const title = appWindow.querySelector(".window-title span");
        title.dataset.exploreTitle ??= title.textContent;
        const text = mode === "open" ? item.title : title.dataset.exploreTitle;
        if (title.textContent !== text) title.textContent = text;
        if (!compact) appWindow.removeAttribute("data-compact-tree");
        const treeVisible = compact ? appWindow.hasAttribute("data-compact-tree") : mode === "explore";
        appWindow.querySelector("[data-folder-menu]")?.setAttribute("aria-checked", String(treeVisible));
        appWindow.querySelector("[data-folders-toggle]")?.setAttribute("aria-pressed", String(treeVisible));
      }
      appWindow.classList.toggle("is-normal", item.state === "normal");
      appWindow.classList.toggle("is-maximized", item.state === "maximized");
      appWindow.classList.toggle("is-minimized", item.state === "minimized");
      appWindow.classList.toggle("is-modal", isModalApplication(item));
      appWindow.classList.toggle("is-active", osState.activeWindowId === appId && item.state !== "minimized");
      appWindow.classList.toggle("is-inactive", !compact && osState.activeWindowId !== appId && item.state !== "minimized");
      appWindow.style.setProperty("--window-x", `${bounds.x}px`);
      appWindow.style.setProperty("--window-y", `${bounds.y}px`);
      appWindow.style.setProperty("--window-width", `${bounds.width}px`);
      appWindow.style.setProperty("--window-height", `${bounds.height}px`);
      appWindow.style.zIndex = String(zIndexes[appId] || 10);

      if (item.state === "maximized") {
        hasMaximizedWindow = true;
      }

      controls.forEach((control) => {
        const action = control.dataset.windowAction;
        const allowed = item.capabilities?.[action] !== false;

        const compactlyUnavailable = compact && action === "maximize";
        control.hidden = !allowed || compactlyUnavailable;
        control.disabled = !allowed || compactlyUnavailable;

        if (action === "maximize") {
          const isMaximized = item.state === "maximized";
          control.classList.toggle("is-restore", isMaximized);
          control.setAttribute("aria-label", isMaximized ? "Restore" : "Maximize");
          control.title = isMaximized ? "Restore" : "Maximize";
        }
      });
    });

    const covered = hasMaximizedWindow || (compact && Boolean(osState.activeWindowId));
    desktop?.classList.toggle("has-maximized-window", covered);
    for (const shortcut of shortcuts) shortcut.inert = covered;
    desktop?.classList.toggle("is-compact", compact);
    renderTaskbar();
  }

  const shortcutBounds = item => ({
    x: item.offsetLeft, y: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight
  });

  const showShortcut = (item, point) => {
    item.style.setProperty("--x", point.x + "px");
    item.style.setProperty("--y", point.y + "px");
  };

  // Clamping for a smaller screen must never replace the saved desktop layout.
  const layoutShortcuts = () => {
    if (isCompactMode()) return;
    const viewport = viewportBounds();
    const occupied = [];
    for (const item of shortcuts) {
      const saved = osState.shortcuts[item.dataset.shortcutId];
      const bounds = {
        width: item.offsetWidth, height: item.offsetHeight,
        x: Number.isFinite(saved?.x) ? saved.x : Number(item.dataset.defaultX),
        y: Number.isFinite(saved?.y) ? saved.y : Number(item.dataset.defaultY)
      };
      const point = placeShortcut(bounds, occupied, viewport);
      occupied.push({ ...bounds, ...point });
      showShortcut(item, point);
    }
  };

  const commitShortcut = (item, bounds) => {
    const others = shortcuts.filter(other => other !== item).map(shortcutBounds);
    const point = placeShortcut(bounds, others, viewportBounds());
    showShortcut(item, point);
    osState.shortcuts[item.dataset.shortcutId] = point;
    saveOsState();
  };

  const moveShortcutByKeyboard = item => {
    keyboardBounds(item, "Move", shortcutBounds(item), {}, viewportBounds(),
      bounds => commitShortcut(item, bounds), bounds => showShortcut(item, bounds));
  };

  const selectShortcut = (shortcut) => {
    selectExclusive(shortcuts, shortcut);
  };

  const closeStartMenu = () => {
    startMenu?.classList.remove("is-open");
    startButton?.setAttribute("aria-expanded", "false");
    start?.collapse();
  };

  const toggleStartMenu = () => {
    if (!startMenu || !startButton) {
      return;
    }

    if (startMenu.classList.contains("is-open")) return closeStartMenu();
    start?.refresh();
    startMenu.classList.add("is-open");
    startButton.setAttribute("aria-expanded", "true");
  };

  const selectedFeeds = () => feedChoices
    .filter((choice) => choice.checked)
    .map((choice) => ({
      label: choice.dataset.feedLabel,
      url: choice.dataset.feedUrl
    }))
    .filter((feed) => feed.label && feed.url);

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const previous = document.activeElement;
      const fallback = document.createElement("textarea");
      fallback.value = text;
      fallback.setAttribute("readonly", "");
      fallback.style.left = "-9999px";
      fallback.style.position = "fixed";
      document.body.append(fallback);
      fallback.focus();
      fallback.select();
      try {
        return document.execCommand("copy");
      } finally {
        fallback.remove();
        previous?.focus({ preventScroll: true });
      }
    }
  };

  const renderFeedUrls = () => {
    if (!feedUrlList) {
      return;
    }

    const selected = selectedFeeds();
    feedUrlList.replaceChildren();

    if (selected.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "No feeds selected. Click Back to choose at least one feed.";
      feedUrlList.append(empty);
      return;
    }

    selected.forEach((feed) => {
      const row = document.createElement("div");
      const label = document.createElement("label");
      const input = document.createElement("input");
      const copy = document.createElement("button");
      const id = `feed-url-${feed.label.toLowerCase()}`;

      row.className = "feed-url-row";
      label.setAttribute("for", id);
      label.textContent = feed.label;
      input.id = id;
      input.type = "text";
      input.value = feed.url;
      input.disabled = true;
      copy.className = "setup-button";
      copy.type = "button";
      copy.textContent = "Copy";
      copy.addEventListener("click", async () => {
        if (await copyText(feed.url)) {
          copy.textContent = "Copied";
          window.setTimeout(() => {
            copy.textContent = "Copy";
          }, 1100);
        }
      });

      row.append(label, input, copy);
      feedUrlList.append(row);
    });
  };

  const setWizardStep = (step) => {
    if (wizardSteps.length === 0) {
      return;
    }

    wizardStep = clamp(step, 0, wizardSteps.length - 1);
    wizardSteps.forEach((item, index) => {
      item.classList.toggle("is-active", index === wizardStep);
    });

    if (rssSetupBack) {
      rssSetupBack.disabled = wizardStep === 0;
    }

    if (rssSetupNext) {
      rssSetupNext.textContent = wizardStep === wizardSteps.length - 1 ? "Finish" : "Next >";
    }

    if (wizardStep === 2) {
      renderFeedUrls();
    }
  };

  const bindRssSetup = (root = document) => {
    rssSetupWindow = root.querySelector?.("#rss-setup-window") || document.getElementById("rss-setup-window");

    if (!rssSetupWindow) {
      return;
    }

    rssSetupClose = rssSetupWindow.querySelector("#rss-setup-close");
    rssSetupBack = rssSetupWindow.querySelector("#rss-setup-back");
    rssSetupNext = rssSetupWindow.querySelector("#rss-setup-next");
    rssSetupCancel = rssSetupWindow.querySelector("#rss-setup-cancel");
    feedUrlList = rssSetupWindow.querySelector("#feed-url-list");
    feedChoices = Array.from(rssSetupWindow.querySelectorAll("[data-feed-choice]"));
    wizardSteps = Array.from(rssSetupWindow.querySelectorAll("[data-wizard-step]"));

    if (rssSetupWindow.dataset.rssSetupBound === "true") {
      return;
    }

    rssSetupWindow.dataset.rssSetupBound = "true";
    rssSetupBack?.addEventListener("click", () => {
      setWizardStep(wizardStep - 1);
      rssSetupNext?.focus();
    });
    rssSetupNext?.addEventListener("click", () => {
      if (wizardStep === wizardSteps.length - 1) {
        closeRssSetup();
        return;
      }

      setWizardStep(wizardStep + 1);
      rssSetupNext?.focus();
    });
    rssSetupCancel?.addEventListener("click", closeRssSetup);
    rssSetupClose?.addEventListener("click", closeRssSetup);
    feedChoices.forEach((choice) => choice.addEventListener("change", renderFeedUrls));
  };

  const ensureRssSetupDom = async () => {
    if (rssSetupWindow?.isConnected) {
      return rssSetupWindow;
    }

    const fragmentDocument = await ensureOsContext();
    const sourceWindow = fragmentDocument.querySelector("[data-modal-window='rss-setup']");

    if (!sourceWindow) {
      throw new Error("The RSS Setup fragment was not found");
    }

    const imported = document.importNode(sourceWindow, true);
    document.body.append(imported);
    modalWindows.push(imported);
    bindRssSetup(document);
    bindModalWindows();
    applyModalState();
    return imported;
  };

  const dismissDialog = (dialog) => {
    if (!dialog?.classList.contains("is-open")) return;
    dialog.classList.remove("is-open", "is-active");
    const opener = dialogOpeners.get(dialog);
    dialogOpeners.delete(dialog);
    if (opener?.getClientRects().length) opener.focus({ preventScroll: true });
    else focusActiveContent();
  };

  const openRssSetup = async () => {
    try {
      await ensureRssSetupDom();
    } catch {
      window.location.assign(desktopUrl);
      return;
    }

    if (!rssSetupWindow) {
      return;
    }

    finishActiveDrag();
    closeStartMenu();
    dialogOpeners.set(rssSetupWindow, document.activeElement);
    rssSetupWindow.classList.add("is-open");
    applyModalState();
    focusModal(rssSetupWindow);
    setWizardStep(0);
    rssSetupNext?.focus();
  };

  const closeRssSetup = () => {
    dismissDialog(rssSetupWindow);
  };

  const playSound = bindSound();
  const openDeviceErrorDialog = (drive = "floppy-a") => {
    if (!deviceErrorDialog) {
      return;
    }

    deviceErrorDrive = drive;
    const title = deviceErrorDialog.querySelector("[data-floppy-dialog-title]");
    const driveLabel = deviceErrorDialog.querySelector("[data-floppy-dialog-drive]");
    const defaultButton = deviceErrorDialog.querySelector(".setup-button.is-default");

    finishActiveDrag();
    closeStartMenu();
    closeViewMenu();

    if (title) {
      title.textContent = "Removable Disk (A:)";
    }

    if (driveLabel) {
      driveLabel.textContent = "A:\\";
    }

    dialogOpeners.set(deviceErrorDialog, document.activeElement);
    deviceErrorDialog.classList.add("is-open");
    playSound("error");
    applyModalState();
    focusModal(deviceErrorDialog);
    defaultButton?.focus();
  };

  const closeDeviceErrorDialog = () => {
    dismissDialog(deviceErrorDialog);
  };

  const setAboutTab = (tabId, root = aboutWindow) => {
    const tabs = Array.from(root?.querySelectorAll("[data-about-tab]") || []);
    const panels = Array.from(root?.querySelectorAll("[data-about-panel]") || []);

    tabs.forEach((tab) => {
      const isActive = tab.dataset.aboutTab === tabId;
      tab.tabIndex = isActive ? 0 : -1;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });

    panels.forEach((panel) => {
      const isActive = panel.dataset.aboutPanel === tabId;
      panel.classList.toggle("is-active", isActive);
      panel.hidden = !isActive;
    });
  };

  const openAboutWindow = async () => {
    finishActiveDrag();
    if (startMenu?.contains(document.activeElement)) startButton.focus();
    closeStartMenu();

    try {
      await ensureOsContext();
      const root = await activateWindow("about", { requestedState: "normal", historyMode: "none" });
      setAboutTab("about", root);
      root?.querySelector("[data-about-tab]")?.focus();
    } catch {
      fallbackWindowNavigation(proposedWindowState("about", "normal"));
    }
  };

  const closeAboutWindow = () => {
    removeWindowState("about");
  };

  const renderDateTimeCalendar = (parts) => {
    const calendar = dateTimeDialog?.querySelector("[data-date-time-calendar]");
    const key = `${parts.year}-${parts.month}-${parts.day}`;

    if (!calendar || renderedCalendarKey === key) {
      return;
    }

    renderedCalendarKey = key;
    const cells = buildMonthCalendar(parts.year, parts.month).map((day) => {
      const cell = document.createElement("span");
      cell.className = "date-time-day";
      cell.setAttribute("role", "gridcell");

      if (day === null) {
        cell.setAttribute("aria-hidden", "true");
        return cell;
      }

      const label = document.createElement("span");
      label.textContent = String(day);
      cell.append(label);

      if (day === parts.day) {
        cell.classList.add("is-today");
        cell.setAttribute("aria-current", "date");
      }

      return cell;
    });

    calendar.replaceChildren(...cells);
    calendar.setAttribute("aria-label", `${getMonthName(parts.month)} ${parts.year}; ${parts.day} selected`);
  };

  const syncClock = () => {
    if (!trayTime) {
      return;
    }

    const now = new Date();
    const parts = getNewZealandDateTime(now);
    const taskbarTime = formatNewZealandTaskbarTime(now);
    const monthName = getMonthName(parts.month);

    trayTime.textContent = taskbarTime;
    trayTime.dateTime = now.toISOString();
    if (trayTimeButton) trayTimeButton.dataset.tip = `${parts.day} ${monthName} ${parts.year}, New Zealand time`;
    trayTimeButton?.setAttribute("aria-label", `${taskbarTime}, ${parts.day} ${monthName} ${parts.year}, New Zealand time`);

    if (!dateTimeDialog || dateTimeDialog.hidden) return;

    const month = dateTimeDialog.querySelector("[data-date-time-month]");
    const year = dateTimeDialog.querySelector("[data-date-time-year]");
    const time = dateTimeDialog.querySelector("[data-date-time-value]");
    const angles = getClockHandAngles(parts);

    if (month) month.value = monthName;
    if (year) year.value = String(parts.year);
    if (time) time.value = formatDialogTime(parts);

    dateTimeDialog.querySelector("[data-zone-name]").textContent = getNewZealandZoneName(now);
    for (const [hand, angle] of Object.entries(angles)) {
      // Keep the lit edge toward the upper left as the hands turn.
      const flip = angle > 135 && angle < 315 ? " scale(-1 1)" : "";
      dateTimeDialog.querySelector(`[data-clock-${hand}]`).setAttribute("transform", `rotate(${angle})${flip}`);
    }
    renderDateTimeCalendar(parts);
  };

  const dateTabs = [...(dateTimeDialog?.querySelectorAll('[role="tab"]') ?? [])];
  const dateHelp = dateTimeDialog?.querySelector(".date-time-help");
  const setDateHelp = (open) => {
    dateHelp.setAttribute("aria-expanded", String(open));
    document.getElementById("date-time-tip").hidden = !open;
  };
  const selectDateTab = (selected) => {
    setDateHelp(false);
    dateTabs.forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab === selected));
      tab.tabIndex = tab === selected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = tab !== selected;
    });
  };

  dateHelp?.addEventListener("click", () => setDateHelp(dateHelp.getAttribute("aria-expanded") !== "true"));
  dateHelp?.addEventListener("blur", () => setDateHelp(false));
  dateTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectDateTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = dateTabs[event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index];
      selectDateTab(next);
      next.focus();
    });
  });

  const openDateTimeProperties = () => {
    if (!dateTimeDialog) {
      return;
    }

    finishActiveDrag();
    closeStartMenu();
    closeViewMenu();

    if (!dateTimeDialog.classList.contains("is-open")) {
      dialogOpeners.set(dateTimeDialog, trayTimeButton);
      selectDateTab(dateTabs[0]);
      dateTimeDialog.hidden = false;
      dateTimeDialog.classList.add("is-open");
      trayTimeButton?.setAttribute("aria-expanded", "true");
    }

    syncClock();
    applyModalState();
    focusModal(dateTimeDialog);
    dateTimeDialog.querySelector("[data-date-time-default]")?.focus();
  };

  const closeDateTimeProperties = () => {
    if (!dateTimeDialog?.classList.contains("is-open")) {
      return;
    }

    dismissDialog(dateTimeDialog);
    dateTimeDialog.hidden = true;
    trayTimeButton?.setAttribute("aria-expanded", "false");
  };

  const closeRunDialog = () => {
    dismissDialog(runDialog);
    if (runError) {
      runError.hidden = true;
      runError.textContent = "";
    }
  };

  const displayDialog = document.getElementById("display-properties");
  const prepareDisplay = bindDisplay(displayDialog, () => dismissDialog(displayDialog));
  const openDisplay = () => {
    const opener = startMenu?.contains(document.activeElement) ? startButton : document.activeElement;
    closeStartMenu();
    closeViewMenu();
    const opening = !displayDialog.classList.contains("is-open");
    if (opening) {
      dialogOpeners.set(displayDialog, opener === document.body ? startButton : opener);
      displayDialog.classList.add("is-open");
      applyModalState();
    }
    focusModal(displayDialog);
    if (opening) prepareDisplay();
    else displayDialog.querySelector("select").focus();
  };

  const openRunDialog = () => {
    if (!runDialog) {
      return;
    }

    finishActiveDrag();
    closeStartMenu();
    closeViewMenu();
    dialogOpeners.set(runDialog, startButton);
    runDialog.classList.add("is-open");
    applyModalState();
    focusModal(runDialog);
    runCommand?.focus();
    runCommand?.select();
  };

  const executeRunCommand = async () => {
    const command = (runCommand?.value || "").trim().toLowerCase().replace(/\.exe$/, "");
    if (command === "desk.cpl" || command === "control desk.cpl") {
      closeRunDialog();
      openDisplay();
      return;
    }
    if (command !== "micropub") {
      if (runError) {
        runError.textContent = `Cannot find the file '${runCommand?.value || ""}' (or one of its components).`;
        runError.hidden = false;
      }
      runCommand?.focus();
      return;
    }

    closeRunDialog();
    try {
      await ensureOsContext();
      await activateWindow("micropub", { requestedState: "normal" });
    } catch {
      fallbackWindowNavigation(proposedWindowState("micropub", "normal"));
    }
  };

  const moveActiveDrag = (clientX, clientY) => {
    if (!activeDrag) {
      return;
    }

    const deltaX = clientX - activeDrag.startPointerX;
    const deltaY = clientY - activeDrag.startPointerY;

    if (!activeDrag.moved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }

    activeDrag.moved = true;
    activeDrag.shortcut.classList.add("is-dragging");
    const { shortcut, initial } = activeDrag;
    showShortcut(shortcut, placeShortcut({
      ...initial, x: initial.x + deltaX, y: initial.y + deltaY
    }, [], viewportBounds()));
  };

  function finishActiveDrag(commit = false) {
    if (!activeDrag) return;
    const { shortcut, pointerId, moved, initial } = activeDrag;
    activeDrag = null;
    shortcut.classList.remove("is-dragging");
    if (shortcut.hasPointerCapture(pointerId)) shortcut.releasePointerCapture(pointerId);
    if (!moved) return;
    shortcut.dataset.wasDragged = "true";
    if (commit) commitShortcut(shortcut, shortcutBounds(shortcut));
    else showShortcut(shortcut, initial);
  }

  const moveActiveFileDrag = (clientX, clientY) => {
    if (!activeFileDrag) {
      return;
    }

    const deltaX = clientX - activeFileDrag.startPointerX;
    const deltaY = clientY - activeFileDrag.startPointerY;

    if (!activeFileDrag.moved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }

    activeFileDrag.moved = true;
    activeFileDrag.item.classList.add("is-dragging");
    setFileIconPosition(activeFileDrag.context, activeFileDrag.item, activeFileDrag.startX + deltaX, activeFileDrag.startY + deltaY);
  };

  function finishActiveFileDrag() {
    if (!activeFileDrag) {
      return;
    }

    const { item, id } = activeFileDrag;
    item.classList.remove("is-dragging");
    const next = setFileIconPosition(activeFileDrag.context, item, item.offsetLeft, item.offsetTop);

    if (activeFileDrag.moved) {
      const state = ensureExplorerState(activeFileDrag.context);
      state.icons[id] = next;
      item.dataset.wasDragged = "true";
      saveOsState();
    }

    activeFileDrag = null;
  }

  const moveActiveWindowDrag = (clientX, clientY) => {
    if (!activeWindowDrag) {
      return;
    }

    const deltaX = clientX - activeWindowDrag.startPointerX;
    const deltaY = clientY - activeWindowDrag.startPointerY;

    if (!activeWindowDrag.moved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }

    activeWindowDrag.moved = true;
    const item = osState.windows[activeWindowDrag.appId];

    if (!item) {
      return;
    }

    const next = clampWindowBounds(activeWindowDrag.appId, {
      x: activeWindowDrag.startX + deltaX,
      y: activeWindowDrag.startY + deltaY,
      width: activeWindowDrag.width,
      height: activeWindowDrag.height
    });

    Object.assign(item, next);
    applyWindowState();
  };

  function finishActiveWindowDrag() {
    if (!activeWindowDrag) {
      return;
    }

    const item = osState.windows[activeWindowDrag.appId];

    if (item && activeWindowDrag.moved) {
      Object.assign(item, clampWindowBounds(activeWindowDrag.appId, item));
      item.restoreBounds = {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height
      };
      saveOsState();
    }

    activeWindowDrag = null;
    applyWindowState();
  }

  const resizeDirections = ["n", "e", "s", "w", "ne", "se", "sw", "nw"];

  const addWindowResizeHandles = (appWindow, appId) => {
    if (appWindow.dataset.resizeHandles === "true") {
      return;
    }

    resizeDirections.forEach((direction) => {
      const handle = document.createElement("span");
      handle.className = `window-resize-handle window-resize-${direction}`;
      handle.dataset.windowResize = direction;
      handle.setAttribute("aria-hidden", "true");
      appWindow.append(handle);

      handle.addEventListener("pointerdown", (event) => {
        const item = osState.windows[appId];

        if (event.button !== 0 || isCompactMode() || !item || item.state !== "normal" || item.capabilities?.fixedSize) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        closeStartMenu();
        focusWindowState(appId);
        handle.setPointerCapture(event.pointerId);
        activeWindowResize = {
          appId,
          direction,
          pointerId: event.pointerId,
          startPointerX: event.clientX,
          startPointerY: event.clientY,
          startX: item.x,
          startY: item.y,
          startWidth: item.width,
          startHeight: item.height,
          moved: false
        };
      });

      handle.addEventListener("pointermove", (event) => {
        if (!activeWindowResize || activeWindowResize.appId !== appId) {
          return;
        }

        moveActiveWindowResize(event.clientX, event.clientY);
      });

      handle.addEventListener("pointerup", () => {
        if (!activeWindowResize || activeWindowResize.appId !== appId) {
          return;
        }

        finishActiveWindowResize();
      });
    });

    appWindow.dataset.resizeHandles = "true";
  };

  const resizedWindowBounds = (resize, clientX, clientY) => {
    const app = applications[resize.appId];
    const viewport = viewportBounds();
    const minWidth = app?.minWidth || 280;
    const minHeight = app?.minHeight || 180;
    const deltaX = clientX - resize.startPointerX;
    const deltaY = clientY - resize.startPointerY;
    const bounds = {
      x: resize.startX,
      y: resize.startY,
      width: resize.startWidth,
      height: resize.startHeight
    };

    if (resize.direction.includes("e")) {
      bounds.width = clamp(resize.startWidth + deltaX, minWidth, viewport.width - resize.startX);
    }

    if (resize.direction.includes("s")) {
      bounds.height = clamp(resize.startHeight + deltaY, minHeight, viewport.height - resize.startY);
    }

    if (resize.direction.includes("w")) {
      const maxX = resize.startX + resize.startWidth - minWidth;
      bounds.x = clamp(resize.startX + deltaX, 0, Math.max(0, maxX));
      bounds.width = resize.startWidth + resize.startX - bounds.x;
    }

    if (resize.direction.includes("n")) {
      const maxY = resize.startY + resize.startHeight - minHeight;
      bounds.y = clamp(resize.startY + deltaY, 0, Math.max(0, maxY));
      bounds.height = resize.startHeight + resize.startY - bounds.y;
    }

    return clampWindowBounds(resize.appId, bounds);
  };

  const moveActiveWindowResize = (clientX, clientY) => {
    if (!activeWindowResize) {
      return;
    }

    const deltaX = clientX - activeWindowResize.startPointerX;
    const deltaY = clientY - activeWindowResize.startPointerY;

    if (!activeWindowResize.moved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }

    activeWindowResize.moved = true;
    const item = osState.windows[activeWindowResize.appId];

    if (!item) {
      return;
    }

    Object.assign(item, resizedWindowBounds(activeWindowResize, clientX, clientY));
    applyWindowState();
  };

  function finishActiveWindowResize() {
    if (!activeWindowResize) {
      return;
    }

    const item = osState.windows[activeWindowResize.appId];

    if (item && activeWindowResize.moved) {
      Object.assign(item, clampWindowBounds(activeWindowResize.appId, item));
      item.restoreBounds = {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height
      };
      saveOsState();
    }

    activeWindowResize = null;
    applyWindowState();
  }

  const moveActiveModalDrag = (clientX, clientY) => {
    if (!activeModalDrag) {
      return;
    }

    const deltaX = clientX - activeModalDrag.startPointerX;
    const deltaY = clientY - activeModalDrag.startPointerY;

    if (!activeModalDrag.moved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }

    activeModalDrag.moved = true;
    setModalPosition(activeModalDrag.modal, {
      x: activeModalDrag.startX + deltaX,
      y: activeModalDrag.startY + deltaY
    });
  };

  function finishActiveModalDrag() {
    if (!activeModalDrag) {
      return;
    }

    const { modal, id } = activeModalDrag;
    const rect = modal.getBoundingClientRect();
    const position = clampModalPosition(modal, rect.left, rect.top);

    if (activeModalDrag.moved) {
      osState.modals[id] = {
        ...osState.modals[id],
        position
      };
      saveOsState();
    }

    activeModalDrag = null;
  }

  const openApplicationShortcut = (shortcut) => openApplication(
    shortcut.dataset.shortcutUrl || desktopUrl,
    shortcut.dataset.shortcutWindowId,
    { folderMode: shortcut.dataset.explorerLaunch,
      restorePrevious: shortcut.dataset.shortcutRestore === "previous",
      launcher: shortcut.matches(".desktop-shortcut") ? shortcut : startButton }
  );

  // Find results carry canonical paths. Resolve the application from the
  // same window fragment used by a desktop shortcut.
  const openApplication = async (url, targetWindowId, {
    restorePrevious = true, newWindow = false, launcher = startButton, folderMode = "open"
  } = {}) => {
    const done = beginBusy(launcher, "Opening " + (launcher?.querySelector(".shortcut-label")?.textContent || applications[targetWindowId]?.title || url) + "…");
    try {
      if (url === desktopUrl) {
        await ensureOsContext();
      } else if (!targetWindowId || !applications[targetWindowId]) {
        const fragment = await fetchWindowFragment(url);
        registerFragmentApplications(fragment);
        targetWindowId ||= fragment.querySelector("[data-window-id]")?.dataset.windowId;
      }
      if (!targetWindowId) throw new Error("Missing application for " + url);
      const targetApp = applications[targetWindowId];
      const occupied = [...Object.keys(osState.windows), ...Object.keys(applications)];
      let windowId = targetWindowId;
      if (isExplorerWindowId(targetWindowId)) {
        windowId = allocateExplorerInstanceId(occupied);
      } else if (newWindow && targetWindowId.startsWith("document-") && osState.windows[targetWindowId]) {
        windowId = allocateExplorerInstanceId(occupied, targetWindowId + "-copy");
      }

      if (windowId !== targetWindowId && targetApp) {
        applications[windowId] = {
          ...targetApp,
          id: windowId,
          contentWindowId: targetWindowId,
          url: normalizePath(url)
        };
      }

      const current = osState.windows[windowId];
      const requestedState = current?.state === "minimized"
        ? restorePrevious && current.previousState === "maximized" ? "maximized" : "normal"
        : current?.state || "normal";

      await activateWindow(windowId, { requestedState, folderMode });
    } catch {
      window.location.assign(url);
    } finally {
      done();
    }
  };

  const closeFind = () => { finishBusy(findDialog); dismissDialog(findDialog); };
  const prepareFind = bindFind(findDialog, {
    close: closeFind,
    isCompact: isCompactMode,
    open: (url) => {
      closeFind();
      openApplication(url);
    }
  });

  const openFind = (opener) => {
    closeStartMenu();
    closeViewMenu();
    if (!findDialog.classList.contains("is-open")) {
      dialogOpeners.set(findDialog, opener === document.body ? null : opener);
      findDialog.classList.add("is-open");
      applyModalState();
      focusModal(findDialog);
    }
    prepareFind();
  };

  const openShortcut = async (id) => {
    if (id === "rss-feed") {
      try {
        await ensureOsContext();
      } catch {
        window.location.assign(desktopUrl);
        return;
      }
    }

    if (id === "rss-feed") {
      openRssSetup();
      return;
    }

    if (id === "about-me") {
      openAboutWindow();
      return;
    }

    const shortcut = shortcuts.find((item) => item.dataset.shortcutId === id);
    await openApplicationShortcut(shortcut);
  };

  const bindShortcuts = () => {
    layoutShortcuts();
    if (shortcuts.length && !shortcuts[0].dataset.shortcutBound) bindIconNavigation(shortcuts, selectShortcut);
    shortcuts.forEach((shortcut) => {
      if (shortcut.dataset.shortcutBound === "true") {
        return;
      }

      shortcut.dataset.shortcutBound = "true";
      shortcut.inert = desktop.classList.contains("has-maximized-window");
      const id = shortcut.dataset.shortcutId;

      shortcut.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !event.isPrimary || activeDrag) return;
        shortcut.dataset.wasDragged = "false";
        closeStartMenu();
        selectShortcut(shortcut);
        if (isCompactMode() || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        shortcut.setPointerCapture(event.pointerId);
        activeDrag = {
          shortcut, pointerId: event.pointerId,
          startPointerX: event.clientX, startPointerY: event.clientY,
          initial: shortcutBounds(shortcut), moved: false
        };
      });

      shortcut.addEventListener("pointermove", event => {
        if (activeDrag?.pointerId === event.pointerId) moveActiveDrag(event.clientX, event.clientY);
      });
      shortcut.addEventListener("pointerup", event => {
        if (activeDrag?.pointerId === event.pointerId) finishActiveDrag(true);
      });
      for (const name of ["pointercancel", "lostpointercapture"]) {
        shortcut.addEventListener(name, event => {
          if (activeDrag?.pointerId === event.pointerId) finishActiveDrag();
        });
      }

      bindSelectableItem(shortcut, {
        select: () => selectShortcut(shortcut),
        isCompact: isCompactMode,
        open: () => openShortcut(id)
      });
    });
  };

  const bindWindowControls = () => {
    start?.updateButtons();
    appWindows.forEach((appWindow) => {
      if (appWindow.dataset.windowControlsBound === "true") {
        return;
      }

      appWindow.dataset.windowControlsBound = "true";
      const appId = appWindow.dataset.windowId;
      const titlebar = appWindow.querySelector(".window-titlebar");
      const bar = appWindow.querySelector(".window-menu");
      if (appWindow.matches(".explorer-window")) {
        const folders = appWindow.querySelector("[data-folders-toggle]");
        bar.querySelector("[data-folder-menu]").addEventListener("click", () => folders.click());
        folders.addEventListener("click", () => {
          closeViewMenu();
          const item = osState.windows[appId];
          if (isCompactMode()) {
            appWindow.toggleAttribute("data-compact-tree");
          } else {
            item.explorerMode = explorerMode(item) === "open" ? "explore" : "open";
            saveOsState();
            syncUrlToWindowStack();
          }
          applyWindowState();
          const visibleTree = appWindow.querySelector('.tree-link[tabindex="0"]');
          if (visibleTree?.getClientRects().length) visibleTree.focus();
          else focusActiveContent({ restore: false });
        });
      }
      if (appWindow.matches(".explorer-window, [data-reader]")) {
        bar?.addEventListener("keydown", event => {
          if (event.altKey || event.metaKey || event.ctrlKey || event.target.closest('[role="menu"]')) return;
          const buttons = Array.from(bar.querySelectorAll("[data-reader-menu], [data-explorer-menu], [data-view-menu-button]:enabled"));
          const match = buttons.find(button => button.querySelector("u")?.textContent.toLowerCase() === event.key.toLowerCase());
          if (match || event.key === "ArrowDown") {
            event.preventDefault();
            (match || event.target).click();
          } else if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
            event.preventDefault();
            const index = buttons.indexOf(event.target);
            buttons[(index + (event.key === "ArrowLeft" ? -1 : 1) + buttons.length) % buttons.length]?.focus();
          }
        });
      }

      addWindowResizeHandles(appWindow, appId);
      if (appWindow.hasAttribute("data-reader")) bindReader(appWindow, { copyText, openFind, announce });

      const activateWindow = () => {
        const item = osState.windows[appId];

        if (item && item.state !== "minimized" && osState.activeWindowId !== appId) {
          focusWindowState(appId);
        }
      };
      appWindow.addEventListener("pointerdown", activateWindow);
      appWindow.addEventListener("focusin", (event) => {
        if (!event.target.closest(".window-titlebar, .window-menu")) lastWindowFocus.set(appWindow, event.target);
        activateWindow();
      });

      titlebar?.addEventListener("pointerdown", (event) => {
        const item = osState.windows[appId];

        if (event.button !== 0 || isCompactMode() || event.target.closest("[data-window-action], [data-system-menu]") || !item?.capabilities?.move || item.state !== "normal") {
          return;
        }

        closeStartMenu();
        focusWindowState(appId);
        titlebar.setPointerCapture(event.pointerId);
        activeWindowDrag = {
          appId,
          pointerId: event.pointerId,
          startPointerX: event.clientX,
          startPointerY: event.clientY,
          startX: item.x,
          startY: item.y,
          width: item.width,
          height: item.height,
          moved: false
        };
      });

      titlebar?.addEventListener("pointermove", (event) => {
        if (!activeWindowDrag || activeWindowDrag.appId !== appId) {
          return;
        }

        moveActiveWindowDrag(event.clientX, event.clientY);
      });

      titlebar?.addEventListener("pointerup", () => {
        if (!activeWindowDrag || activeWindowDrag.appId !== appId) {
          return;
        }

        finishActiveWindowDrag();
      });

      titlebar?.addEventListener("dblclick", (event) => {
        if (isCompactMode() || event.target.closest("[data-window-action], [data-system-menu]") || osState.windows[appId]?.capabilities?.maximize === false) {
          return;
        }

        toggleMaximizeWindowState(appId);
      });

      appWindow.querySelectorAll("[data-window-action]").forEach((control) => {
        control.addEventListener("click", (event) => {
          const action = control.dataset.windowAction;

          if (action === "minimize") {
            minimizeWindowState(appId);
            return;
          }

          if (action === "close") {
            event.preventDefault();
            closeApplication(appId);
            return;
          }

          if (action === "maximize") {
            toggleMaximizeWindowState(appId);
          }
        });
      });
    });
  };

  const unregisterDynamicWindow = (appWindow) => {
    const windowIndex = appWindows.indexOf(appWindow);

    if (windowIndex !== -1) {
      appWindows.splice(windowIndex, 1);
    }

    for (let index = explorerContexts.length - 1; index >= 0; index -= 1) {
      if (explorerContexts[index].windowEl === appWindow) {
        explorerContexts.splice(index, 1);
      }
    }
  };

  const registerDynamicWindow = (appWindow) => {
    if (!appWindow || appWindows.includes(appWindow)) {
      return;
    }

    appWindows.push(appWindow);
    const app = readWindowMetadata(appWindow);

    if (app) {
      applications[app.id] = { ...applications[app.id], ...app };
      osState.windows[app.id] = { ...osState.windows[app.id], ...app };
    }

    if (appWindow.classList.contains("explorer-window")) {
      const context = createExplorerContext(appWindow.querySelector("[data-explorer-list]"), appWindow);
      explorerContexts.push(context);
      bindExplorerTree(context);
      bindExplorerView(context);
    }

    bindWindowControls();

    if (app?.id === "about") {
      bindAboutWindow(appWindow);
    }
  };

  const arrangeMenu = document.getElementById("arrange-menu");
  const closeArrangeMenu = () => {
    if (!arrangeMenu) return;
    arrangeMenu.hidden = true;
  };

  const arrange = mode => {
    if (mode === "undo") {
      if (!previousLayout) return;
      const activeId = undoLayout(previousLayout, osState.windows);
      previousLayout = null;
      osState.activeWindowId = isVisibleWindow(osState.windows[activeId])
        ? activeId : visibleNonModalWindows()[0]?.id || null;
    } else {
      const plan = planLayout(mode, visibleNonModalWindows().reverse(), viewportBounds());
      if (!plan) return;
      previousLayout = applyLayout(plan, osState.activeWindowId);
      if (mode === "minimize") osState.activeWindowId = visibleNonModalWindows()[0]?.id || null;
    }
    saveOsState();
    applyWindowState();
    syncUrlToWindowStack();
    focusActiveContent();
  };

  const bindTaskbar = () => {
    renderTaskbar();
    const taskbar = arrangeMenu?.closest(".taskbar");
    if (!taskbar) return;
    bindShellTips();
    const properties = () => {
      closeStartMenu();
      startButton.focus({ preventScroll: true });
      showTaskbarProperties();
    };
    startMenu.querySelector('[data-start-action="taskbar"]').addEventListener("click", properties);
    const commands = Array.from(arrangeMenu.querySelectorAll("[data-arrange]"));
    const open = (x) => {
      closeStartMenu();
      closeViewMenu();
      const items = visibleNonModalWindows().reverse();
      for (const command of commands) {
        const mode = command.dataset.arrange;
        if (mode === "undo") {
          command.hidden = command.disabled = !previousLayout?.windows.size;
          command.textContent = command.hidden ? "" : "Undo " + previousLayout.label;
        } else if (mode !== "properties") {
          command.disabled = !planLayout(mode, items, viewportBounds());
        }
      }
      arrangeMenu.hidden = false;
      arrangeMenu.style.left = clamp(x, 2, window.innerWidth - arrangeMenu.offsetWidth - 2) + "px";
      (commands.find(command => !command.disabled) || arrangeMenu).focus();
    };
    taskbar.addEventListener("contextmenu", event => {
      if (isCompactMode() || event.target.closest(".tray, .start-button, [data-taskbar-app]")) return;
      event.preventDefault();
      open(event.clientX);
    });
    arrangeMenu.addEventListener("click", event => {
      const command = event.target.closest("[data-arrange]");
      if (!command || command.disabled) return;
      closeArrangeMenu();
      if (command.dataset.arrange === "properties") properties();
      else arrange(command.dataset.arrange);
    });
    arrangeMenu.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "F3") {
        if (event.key === "Escape") event.preventDefault();
        closeArrangeMenu();
        taskbar.focus();
      } else {
        moveMenuFocus(event, commands.filter(command => !command.disabled));
      }
    });
    const dismiss = event => {
      if (!arrangeMenu.hidden && !arrangeMenu.contains(event.target)) {
        closeArrangeMenu();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
  };

  const bindModalWindows = () => {
    modalWindows.forEach((modal) => {
      if (modal.dataset.modalBound === "true") {
        return;
      }

      modal.dataset.modalBound = "true";
      const titlebar = modal.querySelector("[data-modal-titlebar], .window-titlebar, .setup-titlebar");
      const id = modal.dataset.modalWindow;

      modal.addEventListener("pointerdown", () => {
        if (modal.classList.contains("is-open")) {
          focusModal(modal);
        }
      });

      titlebar?.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || isCompactMode() || event.target.closest("button, a, input, textarea, select")) {
          return;
        }

        if (!modal.classList.contains("is-open")) {
          return;
        }

        const rect = modal.getBoundingClientRect();
        focusModal(modal);
        titlebar.setPointerCapture(event.pointerId);
        activeModalDrag = {
          modal,
          id,
          pointerId: event.pointerId,
          startPointerX: event.clientX,
          startPointerY: event.clientY,
          startX: rect.left,
          startY: rect.top,
          moved: false
        };
      });

      titlebar?.addEventListener("pointermove", (event) => {
        if (!activeModalDrag || activeModalDrag.modal !== modal) {
          return;
        }

        moveActiveModalDrag(event.clientX, event.clientY);
      });

      titlebar?.addEventListener("pointerup", () => {
        if (!activeModalDrag || activeModalDrag.modal !== modal) {
          return;
        }

        finishActiveModalDrag();
      });
    });
  };

  const bindAboutWindow = (root = aboutWindow) => {
    if (root && root.dataset.aboutBound !== "true") {
      root.dataset.aboutBound = "true";
      const tabs = Array.from(root.querySelectorAll("[data-about-tab]"));
      const closeButtons = Array.from(root.querySelectorAll("[data-about-close]"));
      const copyButtons = Array.from(root.querySelectorAll("[data-copy-target]"));

      if (!root.hidden) {
        setAboutTab("about", root);
      }

      tabs.forEach((tab) => {
        tab.addEventListener("keydown", (event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = navigationTarget(tabs, tab, event.key);
          setAboutTab(next.dataset.aboutTab, root);
          next.focus();
        });
        tab.addEventListener("click", () => {
          setAboutTab(tab.dataset.aboutTab, root);
        });
      });

      closeButtons.forEach((button) => {
        button.addEventListener("click", closeAboutWindow);
      });

      copyButtons.forEach((button) => {
        button.addEventListener("click", async () => {
          const target = root.querySelector(`#${button.dataset.copyTarget}`);

          if (!target || !("value" in target)) {
            return;
          }

          if (await copyText(target.value)) {
            button.textContent = "Copied";
            window.setTimeout(() => {
              button.textContent = "Copy";
            }, 1100);
          }
        });
      });
    }

    startAboutButtons.forEach((button) => {
      if (button.dataset.aboutBound === "true") {
        return;
      }

      button.dataset.aboutBound = "true";
      button.addEventListener("click", () => {
        openAboutWindow();
      });
    });
  };

  const arrangeDesktop = (reset) => {
    const ordered = [...shortcuts];
    if (!reset) ordered.sort((a, b) => a.textContent.trim().localeCompare(b.textContent.trim()));
    const rowHeight = Math.max(76, ...ordered.map(item => item.offsetHeight + 4));
    ordered.forEach((item, index) => {
      const point = reset
        ? { x: Number(item.dataset.defaultX), y: Number(item.dataset.defaultY) }
        : desktopGrid(index, viewportBounds().height, rowHeight);
      osState.shortcuts[item.dataset.shortcutId] = point;
    });
    layoutShortcuts();
    saveOsState();
  };

  const refreshDesktop = async () => {
    windowFragmentCache.delete(desktopUrl);
    osContextPromise = null;
    const fragment = await ensureOsContext().finally(beginBusy(desktop, "Refreshing desktop…"));
    if (!fragment.querySelector(".desktop-shortcut")) throw new Error("Missing desktop shortcuts");
    const focusedId = document.activeElement.dataset.shortcutId;
    shortcuts.forEach(shortcut => shortcut.remove());
    shortcuts = [];
    mountDesktopShortcuts(fragment);
    shortcuts.find(item => item.dataset.shortcutId === focusedId)?.focus();
    return "Desktop refreshed.";
  };

  const refreshFolder = async context => {
    const id = explorerId(context);
    const item = osState.windows[id];
    const path = normalizePath(item.url);
    windowFragmentCache.delete(path);
    const fragment = await fetchWindowFragment(path).finally(beginBusy(context.windowEl, "Refreshing folder…"));
    if (osState.windows[id] !== item || !context.windowEl.isConnected) return;
    const source = Array.from(fragment.querySelectorAll("[data-window-id]"))
      .find(root => root.dataset.windowId === (item.contentWindowId || id));
    if (!hydrateExplorerWindowDom(item, source, context.windowEl)) throw new Error("Missing folder");
    if (osState.activeWindowId === id) focusActiveContent({ restore: false });
    return "Folder refreshed.";
  };

  const closeApplication = id => {
    const root = appWindows.find(el => el.dataset.windowId === id);
    if (root && !root.dispatchEvent(new CustomEvent("window-before-close", { cancelable: true }))) return;
    removeWindowState(id);
  };

  const windowCommand = async (id, command) => {
    const item = osState.windows[id];
    if (!item) return;
    if (command === "Close") return closeApplication(id);
    if (command === "Minimize") return minimizeWindowState(id);
    if (item.state === "minimized") {
      if (command === "Restore") return activateTaskbarWindow(id);
      return activateWindow(id, { requestedState: "maximized", historyMode: "replace" });
    }
    if (command === "Restore" || command === "Maximize") {
      toggleMaximizeWindowState(id);
      focusActiveContent();
      return;
    }
    focusWindowState(id);
    const root = appWindows.find(el => el.dataset.windowId === id);
    root.querySelector("[data-system-menu]")?.focus();
    keyboardBounds(root, command, clampWindowBounds(id, item),
      { width: item.minWidth || 280, height: item.minHeight || 180 }, viewportBounds(), bounds => {
        Object.assign(item, bounds, { restoreBounds: bounds });
        saveOsState();
        applyWindowState();
      });
  };

  const fileCommands = item => itemMenu(item, {
    openWindow: (path, id, folderMode) => {
      closeStartMenu();
      return openApplication(path, id, {
        newWindow: true, folderMode, launcher: item.closest("[data-window-id]") || item
      });
    },
    copyText
  });

  const explorerMenu = button => {
    const root = button.closest("[data-window-id]");
    const selected = root.querySelector("[data-file-item].is-selected");
    const actions = selected ? fileCommands(selected)?.commands : [];
    const action = label => actions?.find(entry => entry?.label === label) || { label, disabled: true };
    const menus = {
      file: [action("Open"), action("Explore"), action("Open in New Window"), null,
        { label: "Close", run: () => closeApplication(root.dataset.windowId) }],
      edit: [action("Copy Link")],
      help: [{ label: "Keyboard Shortcuts...", run: () => document.getElementById("keyboard-help").showModal() }]
    };
    return { item: button, label: button.textContent, commands: menus[button.dataset.explorerMenu] };
  };

  const contextCommands = target => {
    if (target.closest("input, textarea, [contenteditable=true], .document-content, [data-window-action]")) return null;
    const speaker = target.closest("#volume-button");
    if (speaker) return {
      item: speaker, label: "Volume", commands: [
        { label: "Volume...", run: () => speaker.click() },
        { label: "Test Sound", disabled: speaker.classList.contains("is-muted"), run: () => playSound("test") }
      ]
    };
    const readerButton = target.closest("[data-reader-menu]");
    if (readerButton) return readerMenu(readerButton, copyText);
    const menuButton = target.closest("[data-explorer-menu]");
    if (menuButton) return explorerMenu(menuButton);
    const task = target.closest("[data-taskbar-app]");
    const icon = target.closest(".window-titlebar")?.querySelector("[data-system-menu]");
    if (task || icon) {
      const id = task ? task.dataset.taskbarApp : icon.closest("[data-window-id]").dataset.windowId;
      const item = osState.windows[id];
      if (!item) return null;
      return { item: icon, label: item.title, commands: systemCommands(item, isCompactMode(), command => windowCommand(id, command)) };
    }
    const item = target.closest('.desktop-shortcut, [data-file-item], .tree-link, .submenu-item[data-open-kind="folder"]');
    if (item) {
      if (item.matches(".book-file")) {
        const context = explorerContexts.find(candidate => candidate.list === item.closest("[data-book-list]"));
        if (context) selectExplorerFile(context, item);
      }
      const menu = fileCommands(item);
      if (menu && item.matches(".desktop-shortcut") && !isCompactMode()) {
        menu.commands.push(null, { label: "Move", run: () => moveShortcutByKeyboard(item) });
      }
      return menu;
    }
    if (target === desktop) {
      const commands = [];
      if (!isCompactMode()) {
        commands.push({ label: "Arrange Icons by Name", run: () => arrangeDesktop(false) },
          { label: "Restore Icon Positions", key: "i", run: () => arrangeDesktop(true) }, null);
      }
      commands.push({ label: "Refresh", run: refreshDesktop }, null, { label: "Properties", run: openDisplay });
      return { label: "Desktop", commands };
    }
    const list = target.closest("[data-explorer-list]");
    if (!list || target.closest("button, a, input, [role=separator]")) return null;
    const context = explorerContexts.find(candidate => candidate.list === list);
    if (!context) return null;
    const icons = list.dataset.view === "icons" && !list.hasAttribute("data-book-list");
    const sorts = { name: "Name", type: list.hasAttribute("data-book-list") ? "Author" : "Type", date: "Date" };
    const commands = Object.entries(sorts).map(([sort, label]) => ({
      label: "Arrange Icons by " + label, key: label[0].toLowerCase(),
      run: () => sortExplorerItems(context, sort, { save: true, lineUp: icons })
    }));
    if (icons) commands.push({ label: "Line Up Icons", run: () => lineUpExplorerIcons(context, { save: true }) });
    commands.push(null, { label: "Refresh", run: () => refreshFolder(context) });
    return { label: "Folder", commands };
  };

  const announce = bindContextMenu({ commandsFor: contextCommands, viewport: viewportBounds });

  const start = startMenu && bindStart(startMenu, {
    compact: isCompactMode,
    close: closeStartMenu,
    open: openApplication,
    restart: () => {
      for (const modal of modalWindows) dismissDialog(modal);
      activateRouteUrl(desktopUrl, null);
    }
  });

  const showTaskbarProperties = start && bindTaskbarProperties({
    compact: compactModeQuery, clearHistory: start.clearHistory, relayout: resizeDesktop
  });

  loadOsState();
  registerDomWindows();
  observeMicropubClients();
  syncPageToOsState();
  applyWindowState();
  applyModalState();
  bindShortcuts();
  bindWindowControls();
  bindTaskbar();
  bindModalWindows();
  bindRssSetup();
  explorerContexts.forEach((context) => {
    bindExplorerTree(context);
    bindExplorerView(context);
  });
  bindAboutWindow();
  document.querySelectorAll("[data-launch-application]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      closeStartMenu();
      openApplicationShortcut(link);
    });
  });
  startMenu?.querySelectorAll('[data-start-action="find"]').forEach((button) => {
    button.addEventListener("click", () => openFind(startButton));
  });
  startMenu?.querySelector('[data-start-action="display"]')?.addEventListener("click", openDisplay);
  startRunButtons.forEach((button) => button.addEventListener("click", openRunDialog));
  runDialog?.querySelectorAll("[data-run-close]").forEach((button) =>
    button.addEventListener("click", closeRunDialog));
  runForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    executeRunCommand();
  });
  deviceErrorDialog?.querySelectorAll("[data-floppy-dialog-close]").forEach((button) => {
    button.addEventListener("click", closeDeviceErrorDialog);
  });
  deviceErrorDialog?.querySelector("[data-floppy-dialog-retry]")?.addEventListener("click", () => {
    closeDeviceErrorDialog();
    window.setTimeout(() => openDeviceErrorDialog(deviceErrorDrive), 80);
  });
  trayTimeButton?.addEventListener("click", event => {
    if (!event.detail || event.detail === 2 || event.pointerType === "touch" || isCompactMode()) {
      openDateTimeProperties();
    }
  });
  dateTimeDialog?.querySelectorAll("[data-date-time-close]").forEach((button) => {
    button.addEventListener("click", closeDateTimeProperties);
  });
  hydratePersistedWindows();
  ensureOsContext().catch(() => {
    // The normal route remains usable; individual actions retain hard-navigation fallbacks.
  });

  document.addEventListener("mousemove", (event) => {
    moveActiveFileDrag(event.clientX, event.clientY);
    moveActiveWindowDrag(event.clientX, event.clientY);
    moveActiveWindowResize(event.clientX, event.clientY);
    moveActiveModalDrag(event.clientX, event.clientY);
  });

  document.addEventListener("mouseup", () => {
    finishActiveFileDrag();
    finishActiveWindowDrag();
    finishActiveWindowResize();
    finishActiveModalDrag();
  });

  startButton?.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleStartMenu();
    if (event.detail === 0 && startMenu.classList.contains("is-open")) startMenu.querySelector(".start-item")?.focus();
  });

  document.addEventListener("pointerdown", (event) => {
    blurActiveModalOutside(event.target);

    if (startMenu && startButton && !startMenu.contains(event.target) && !startButton.contains(event.target)) {
      closeStartMenu();
    }

    explorerContexts.forEach((context) => {
      if (context.viewMenu && context.viewMenuButton && !context.viewMenu.contains(event.target) && !context.viewMenuButton.contains(event.target)) {
        closeViewMenu(context);
      }
    });

    if (event.target === desktop) {
      selectExclusive(shortcuts, null);
    }
    const list = event.target.closest("[data-explorer-list]");
    if (list && !event.target.closest("[data-file-item], .file-header")) {
      const context = explorerContexts.find((candidate) => candidate.list === list);
      if (context) selectExplorerFile(context, null);
    }
  });

  document.addEventListener("focusin", (event) => {
    blurActiveModalOutside(event.target);
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.target.closest("dialog[open]")) return;
    if (activeDrag && event.key === "Escape") {
      event.preventDefault();
      finishActiveDrag();
      return;
    }
    const reading = desktop?.querySelector(".is-reading");
    if (reading) {
      if (event.key === "Escape") {
        event.preventDefault();
        exitFocus(reading);
        const target = reading.classList.contains("hide-tools") ? "[data-reader-menu=view]" : "[data-reading=focus]";
        reading.querySelector(target).focus({ preventScroll: true });
      }
      return;
    }
    const dialog = event.target.closest('[role="dialog"]');
    const menu = explorerContexts.find((context) => context.viewMenu?.classList.contains("is-open"));
    if (startButton && event.key === "Escape" && event.ctrlKey && !event.altKey && !event.metaKey &&
        !dialog && !event.target.closest("input, textarea, select, [contenteditable]")) {
      event.preventDefault();
      if (!event.repeat) {
        toggleStartMenu();
        if (startMenu.classList.contains("is-open")) startMenu.querySelector(".start-item").focus();
        else startButton.focus();
      }
      return;
    }
    if (event.target === startButton && event.key === "ArrowDown" && startMenu.classList.contains("is-open")) {
      event.preventDefault();
      startMenu.querySelector(".start-item").focus();
      return;
    }
    if (startMenu?.classList.contains("is-open") && !event.target.closest("input, textarea, select, [contenteditable=true]")
      && !event.altKey && !event.ctrlKey && !event.metaKey && start.accessKey(event)) return;
    if (event.key === "F3" && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      if (dialog && dialog !== findDialog) return;
      event.preventDefault();
      if (!event.repeat) {
        const trigger = startMenu?.contains(event.target) ? startButton
          : menu?.viewMenuButton || document.activeElement;
        openFind(trigger);
      }
      return;
    }
    if (event.key === "Escape") {
      if (startMenu?.classList.contains("is-open")) {
        closeStartMenu();
        startButton.focus();
      } else if (menu) {
        closeViewMenu(menu);
        menu.viewMenuButton.focus();
      } else if (!dialog) return;
      else if (dialog === findDialog) closeFind();
      else if (dialog === displayDialog) dismissDialog(displayDialog);
      else if (dialog === runDialog) closeRunDialog();
      else if (dialog === rssSetupWindow) closeRssSetup();
      else if (dialog === deviceErrorDialog) closeDeviceErrorDialog();
      else if (dialog === dateTimeDialog) closeDateTimeProperties();
      else if (dialog?.dataset.windowKind === modalWindowKind) {
        dialog.querySelector('[data-window-action="close"]')?.click();
      } else return;
      event.preventDefault();
      return;
    }
    if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (dialog) {
      containDialogTab(event, dialog);
      return;
    }
    if (startMenu?.classList.contains("is-open")) {
      closeStartMenu();
      startButton.focus();
      return;
    }
    if (menu) {
      closeViewMenu(menu);
      return;
    }

    // Keep background windows out of the Tab sequence without blocking clicks.
    // Let the browser handle Tab within a window and at the page boundaries.
    const active = desktop?.querySelector(".app-window.is-active");
    if (!active || !startButton) return;
    const shortcut = shortcuts.find((item) => item.tabIndex === 0);
    const stops = tabStops(active);
    const first = stops[0];
    const last = stops.at(-1);
    const onDesktop = event.target === shortcut;
    let destination;
    if (event.shiftKey) {
      if (event.target === startButton) destination = last;
      else if (event.target === first) {
        destination = desktop.classList.contains("has-maximized-window") ? (trayTimeButton.hidden ? document.getElementById("volume-button") : trayTimeButton) : shortcut;
      }
    } else {
      if (event.target === last) destination = startButton;
      else if (onDesktop) destination = first;
    }
    if (destination) {
      event.preventDefault();
      destination.focus();
    }
  });

  window.addEventListener("popstate", (event) => {
    activateRouteUrl(window.location.pathname, event.state).catch(() => {
      window.location.reload();
    });
  });

  window.addEventListener("blur", () => finishActiveDrag());
  function resizeDesktop() {
    finishActiveDrag();
    closeArrangeMenu();
    closeStartMenu();
    if (isCompactMode()) {
      finishActiveFileDrag();
      finishActiveWindowDrag();
      finishActiveWindowResize();
      finishActiveModalDrag();
      applyWindowState();
      applyModalState();
      return;
    }

    layoutShortcuts();
    Object.keys(osState.windows).forEach((appId) => {
      osState.windows[appId] = {
        ...osState.windows[appId],
        ...clampWindowBounds(appId, osState.windows[appId].restoreBounds || osState.windows[appId])
      };
    });
    modalWindows.forEach((modal) => {
      const id = modal.dataset.modalWindow;
      const item = osState.modals[id];

      if (item?.position) {
        item.position = clampModalPosition(modal, item.position.x, item.position.y);
      }
    });
    saveOsState();
    applyWindowState();
    applyModalState();

    explorerContexts.forEach((context) => {
      if (context.list?.dataset.view === "icons") {
        lineUpExplorerIcons(context, { save: false });
        applySavedExplorerIconPositions(context);
      }
    });
  }
  window.addEventListener("resize", resizeDesktop, { passive: true });

  compactModeQuery.addEventListener("change", () => {
    explorerContexts.forEach((context) => {
      const state = ensureExplorerState(context);
      setExplorerView(context, isCompactMode() && !context.list?.hasAttribute("data-book-list") ? "list" : state.view || "details", { persist: false });
    });
    applyWindowState();
    applyModalState();
  });

  syncClock();
  window.setInterval(syncClock, 1000);
