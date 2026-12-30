const key = "michael95.readingSize";
const sizes = [80, 90, 100, 110, 125, 150, 175, 200];

export function textSize(value, action) {
  const index = sizes.indexOf(Number(value));
  if (index < 0 || action === "reset") return 100;
  const delta = action === "larger" ? 1 : action === "smaller" ? -1 : 0;
  return sizes[index + delta] ?? sizes[index];
}

export function readingProgress(top, height, visible) {
  const distance = height - visible;
  if (distance <= 0 || top >= distance - 0.5) return 100;
  return Math.max(0, Math.min(99, Math.round(100 * top / distance)));
}

// Capture the first visible block, including a fractional offset into long
// paragraphs and code listings. Its line wrapping may change during reflow.
function rememberPlace(content) {
  if (!content.scrollTop || !content.clientHeight) return () => {};
  if (content.scrollTop + content.clientHeight >= content.scrollHeight - 1) {
    return () => { content.scrollTop = content.scrollHeight; };
  }
  const top = content.getBoundingClientRect().top;
  const block = Array.from(content.querySelectorAll(".document-header, .document-body > *"))
    .find(node => node.getBoundingClientRect().bottom > top);
  if (!block) return () => {};
  const box = block.getBoundingClientRect();
  const offset = (top - box.top) / (box.height || 1);
  return () => {
    const next = block.getBoundingClientRect();
    content.scrollTop += next.top - content.getBoundingClientRect().top + next.height * offset;
  };
}

function setFocus(root, enabled) {
  const content = root.querySelector(".document-content");
  const restore = rememberPlace(content);
  root.classList.toggle("is-reading", enabled);
  const button = root.querySelector('[data-reading="focus"]');
  button.setAttribute("aria-pressed", String(enabled));
  button.textContent = enabled ? "Exit Focus" : "Focus";
  button.title = enabled ? "Exit Focus (Esc)" : "Distraction-free reading";
  restore();
  if (enabled) content.focus({ preventScroll: true });
}

export function exitFocus(root) {
  setFocus(root, false);
}

let size = 100;
try {
  size = textSize(localStorage.getItem(key));
} catch {
  // Keep the selected size in memory if storage is unavailable.
}

function updateSize(root) {
  const restore = rememberPlace(root.querySelector(".document-content"));
  root.style.setProperty("--reading-scale", size / 100);
  const reset = root.querySelector('[data-reading="reset"]');
  reset.textContent = size + "%";
  reset.setAttribute("aria-label", "Reset text size, currently " + size + "%");
  for (const action of ["smaller", "larger"]) {
    root.querySelector('[data-reading="' + action + '"]').disabled = textSize(size, action) === size;
  }
  restore();
}

export function bindReader(root) {
  const content = root.querySelector(".document-content");
  const meter = root.querySelector(".reading-meter progress");
  const label = root.querySelector("[data-percent]");
  const updateProgress = () => {
    if (!content.clientHeight) return;
    const percent = readingProgress(content.scrollTop, content.scrollHeight, content.clientHeight);
    if (meter.value === percent) return;
    meter.value = percent;
    label.textContent = percent + "%";
  };
  updateSize(root);
  content.addEventListener("scroll", updateProgress, { passive: true });
  const observer = new ResizeObserver(updateProgress);
  observer.observe(content);
  observer.observe(content.querySelector(".document-body"));
  observer.observe(content.querySelector(".document-header"));
  root.querySelector(".window-menu").addEventListener("click", event => {
    const action = event.target.closest("[data-reading]")?.dataset.reading;
    if (!action) return;
    if (action === "print") {
      window.print();
    } else if (action === "focus") {
      setFocus(root, !root.classList.contains("is-reading"));
    } else {
      size = textSize(size, action);
      document.querySelectorAll("[data-reader]").forEach(updateSize);
      try { localStorage.setItem(key, String(size)); } catch { /* Session only. */ }
    }
  });
}
