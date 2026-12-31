import assert from "node:assert/strict";
import test from "node:test";
import { desktopGrid, itemMenu, menuPosition } from "../../blog/themes/win95/assets/js/win95/context-menu.mjs";

test("context menus stay inside the desktop work area near the taskbar", () => {
  const area = { width: 800, height: 570 };
  assert.deepEqual(menuPosition(25, 15, 180, 90, area), { left: 25, top: 15 });
  assert.deepEqual(menuPosition(799, 568, 180, 90, area), { left: 617, top: 477 });
  assert.deepEqual(menuPosition(-2, -1, 180, 90, area), { left: 0, top: 0 });
});

test("arranging desktop shortcuts wraps into columns before reaching the taskbar", () => {
  assert.deepEqual(desktopGrid(5, 470, 76), { x: 18, y: 394 });
  assert.deepEqual(desktopGrid(6, 470, 76), { x: 118, y: 14 });
  assert.deepEqual(desktopGrid(1, 60, 76), { x: 118, y: 14 });
});

test("Open, Open in New Window and Copy Link use the clicked file and its public URL", async () => {
  const calls = [];
  const file = {
    href: "https://example.org/blog/post/",
    dataset: { name: "Post", openWindowId: "document-123", openUrl: "/blog/post/" },
    click: () => calls.push("open")
  };
  const menu = itemMenu(file, {
    openWindow: (...args) => calls.push(args),
    copyText: url => { calls.push(url); return true; }
  });
  const actions = menu.commands.filter(Boolean);
  assert.deepEqual(actions.map(action => action.label), ["Open", "Open in New Window", "Copy Link"]);
  for (const action of actions) await action.run();
  assert.deepEqual(calls, ["open", ["/blog/post/", "document-123"], file.href]);
});

test("shell drives and modal applications only offer supported actions", () => {
  const labels = (dataset, pathname) => itemMenu({ dataset: { name: "Item", ...dataset },
    pathname, href: pathname }, {})?.commands.filter(Boolean).map(command => command.label);
  assert.deepEqual(labels({ openWindowId: "my-documents", openUrl: "/" }, "/"), ["Open", "Explore", "Open in New Window"]);
  assert.deepEqual(labels({ driveAlert: "floppy-a" }), ["Open"]);
  assert.deepEqual(labels({ openWindowId: "document-1", openWindowKind: "modal" }, "/modal/"), ["Open", "Copy Link"]);
  assert.equal(labels({}), undefined);
});

test("folder commands distinguish navigating, exploring and opening another window", () => {
  const calls = [];
  const folder = {
    href: "https://example.org/blog/",
    dataset: { name: "Posts", openWindowId: "explorer-blog", openUrl: "/blog/" },
    click: () => calls.push("navigate")
  };
  const actions = () => itemMenu(folder, { openWindow: (...args) => calls.push(args) }).commands;
  const [open, explore, copy] = actions();
  open.run();
  explore.run();
  copy.run();
  folder.closest = () => true;
  actions()[0].run();
  assert.deepEqual(calls, ["navigate", ["/blog/", "explorer-blog", "explore"],
    ["/blog/", "explorer-blog"], ["/blog/", "explorer-blog"]]);
});
