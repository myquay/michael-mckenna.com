// Scoped to a single Explorer instance, including contents hydrated during navigation.
export function showBookPreview(context, item) {
  const contents = context.list.closest(".explorer-contents");
  const preview = contents.querySelector("[data-book-preview]");
  if (!item) {
    if (preview) preview.textContent = "Select a book to preview its review.";
    return;
  }
  const template = Array.from(contents.querySelectorAll("[data-book-preview-for]"))
    .find((candidate) => candidate.dataset.bookPreviewFor === item.dataset.fileId);
  if (!preview || !template) return;
  preview.replaceChildren(template.content.cloneNode(true));
  preview.scrollTop = 0;
}

export function bindBookViews(context, openReview) {
  const list = context.list;
  if (!list.hasAttribute("data-book-list") || list.dataset.bookPreviewBound) return;
  list.dataset.bookPreviewBound = "true";
  const root = context.windowEl;
  const status = root.querySelector(".explorer-statusbar");
  status.firstElementChild.textContent = context.fileItems.length + " book(s)";
  status.lastElementChild.setAttribute("role", "status");
  const workspace = list.closest(".books-workspace");
  const handle = workspace.querySelector(".book-splitter");
  if (!handle) return;
  workspace.addEventListener("click", event => {
    const link = event.target.closest(".book-open-review");
    if (link) openReview(event, link);
  });

  const key = "michael95.previewWidth";
  let width = 32;
  try { width = Number(localStorage.getItem(key)) || width; } catch { /* Session only. */ }
  const resize = value => {
    width = Math.round(Math.max(25, Math.min(65, value)));
    workspace.style.setProperty("--preview-width", width + "%");
    handle.setAttribute("aria-valuenow", String(width));
    handle.setAttribute("aria-valuetext", width + "% preview width");
  };
  const save = () => {
    try { localStorage.setItem(key, String(width)); } catch { /* Session only. */ }
  };
  handle.setAttribute("aria-valuemin", "25");
  handle.setAttribute("aria-valuemax", "65");
  resize(width);
  handle.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const bounds = workspace.getBoundingClientRect();
    resize(100 * (bounds.right - event.clientX) / bounds.width);
  });
  handle.addEventListener("lostpointercapture", save);
  handle.addEventListener("keydown", event => {
    const next = { ArrowLeft: width + 2, ArrowRight: width - 2, Home: 65, End: 25 }[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    resize(next);
    save();
  });
}
