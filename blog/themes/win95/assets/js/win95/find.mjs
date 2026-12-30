import { beginBusy } from "./busy.mjs";
import { bindIconNavigation, setTabStop } from "./core/keyboard.mjs";
import { bindSelectableItem, selectExclusive } from "./core/selection.mjs";

export function findFiles(entries, { query = "", contents = true, folder, type, from, to, exact, matchCase }) {
  const normalize = (value) => (matchCase ? value : value.toLowerCase()).replace(/\s+/g, " ").trim();
  const phrase = normalize(query);
  const words = exact ? [phrase] : phrase.split(" ");
  const matches = [];
  for (const entry of entries) {
    if (folder && entry.folder !== folder) continue;
    if (type && entry.type !== type) continue;
    if (from && entry.date < from) continue;
    if (to && (!entry.date || entry.date > to)) continue;
    const title = normalize(entry.title);
    const inTitle = words.every((word) => title.includes(word));
    if (!inTitle) {
      if (!contents) continue;
      const body = normalize(entry.text);
      if (!words.every((word) => title.includes(word) || body.includes(word))) continue;
    }
    const rank = title === phrase ? 0 : title.includes(phrase) ? 1 : inTitle ? 2 : 3;
    matches.push({ entry, rank });
  }
  return matches.sort((a, b) => a.rank - b.rank || b.entry.date.localeCompare(a.entry.date)
    || a.entry.title.localeCompare(b.entry.title)).map(({ entry }) => entry);
}

export function bindFind(dialog, { isCompact, open, close }) {
  const form = dialog.querySelector("form");
  const fields = form.elements;
  const tabs = Array.from(dialog.querySelectorAll('[role="tab"]'));
  const results = dialog.querySelector("[data-find-results]");
  const status = dialog.querySelector("[data-find-status]");
  const selection = dialog.querySelector("[data-find-selection]");
  const openButton = dialog.querySelector("[data-find-open]");
  let indexRequest;
  let selected;

  function showTab(tab) {
    setTabStop(tabs, tab);
    for (const item of tabs) {
      item.setAttribute("aria-selected", String(item === tab));
      document.getElementById(item.getAttribute("aria-controls")).hidden = item !== tab;
    }
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => showTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      showTab(target);
      target.focus();
    });
  });

  function clear(message, hint) {
    results.replaceChildren();
    selected = null;
    openButton.disabled = true;
    status.textContent = message;
    selection.textContent = "";
    if (hint) {
      const paragraph = document.createElement("p");
      paragraph.className = "find-message";
      paragraph.textContent = hint;
      results.append(paragraph);
    }
  }

  function loadIndex() {
    if (indexRequest) return indexRequest;
    clear("Loading…");
    const done = beginBusy(dialog, "Loading search index…");
    indexRequest = fetch(dialog.dataset.index).then(async (response) => {
      if (!response.ok) throw new Error("Search index unavailable");
      const entries = await response.json();
      for (const key of ["folder", "type"]) {
        const values = [...new Set(entries.map((entry) => entry[key]))].sort();
        for (const value of values) fields[key].add(new Option(value, value));
      }
      clear("Ready", "Enter a name or leave it blank to list all files and folders.");
      return entries;
    }).catch(() => {
      indexRequest = null;
      clear("Search unavailable", "Could not load the file list. Select Find Now to try again.");
    }).finally(done);
    return indexRequest;
  }

  function render(matches) {
    clear(matches.length + " object(s) found", matches.length ? "" : "No matches. Try fewer words or choose New Search to clear all filters.");
    const rows = matches.map((entry) => {
      const row = document.createElement("a");
      row.href = entry.url;
      row.title = entry.title;
      row.className = "find-result";
      const icon = document.createElement("img");
      icon.src = entry.icon;
      icon.alt = "";
      for (const value of [entry.title, entry.folder, entry.date]) {
        const cell = document.createElement("span");
        cell.textContent = value;
        row.append(cell);
      }
      row.firstElementChild.prepend(icon);
      return row;
    });
    const select = (row) => {
      selectExclusive(rows, row);
      selected = row;
      openButton.disabled = false;
      selection.textContent = row.title;
    };
    for (const row of rows) {
      bindSelectableItem(row, { select: () => select(row), isCompact, open: () => open(row.pathname) });
    }
    results.append(...rows);
    bindIconNavigation(rows, select);
    results.parentElement.scrollTop = 0;
    if (rows.length && dialog.classList.contains("is-open")) rows[0].focus({ preventScroll: true });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const index = await loadIndex();
    if (!index || !dialog.classList.contains("is-open")) return;
    const { query, folder, type, from, to, contents, exact, matchCase } = fields;
    if (from.value && to.value && from.value > to.value) {
      showTab(tabs[1]);
      clear("Invalid dates", "The start date must be on or before the end date.");
      from.focus();
      return;
    }
    render(findFiles(index, {
      query: query.value, folder: folder.value, type: type.value, from: from.value, to: to.value,
      contents: contents.checked, exact: exact.checked, matchCase: matchCase.checked
    }));
  });

  function focusQuery() {
    showTab(tabs[0]);
    fields.query.focus();
    fields.query.select();
  }
  // The filters survive reopening Find. Flag active options on hidden tabs.
  form.addEventListener("input", () => {
    tabs[1].classList.toggle("has-filters", Boolean(fields.from.value || fields.to.value));
    tabs[2].classList.toggle("has-filters", Boolean(fields.type.value || fields.exact.checked || fields.matchCase.checked));
    if (selected || status.textContent !== "Ready") clear("Ready", "Select Find Now to search with these settings.");
  });
  form.addEventListener("reset", () => {
    tabs.forEach((tab) => tab.classList.remove("has-filters"));
    clear("Ready", "Enter a name or leave it blank to list all files and folders.");
    focusQuery();
  });
  fields.query.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" && selected) {
      event.preventDefault();
      selected.focus();
    }
  });
  openButton.addEventListener("click", () => { if (selected) open(selected.pathname); });
  dialog.querySelector("[data-find-close]").addEventListener("click", close);
  return () => {
    loadIndex();
    focusQuery();
  };
}
