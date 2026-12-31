// Keep a bounded history of paths and geometry only, never article text.
const key = "michael95.readingPositions";

export function readingPositions(storage) {
  let entries = new Map();
  let memoryOnly = false;
  const read = () => {
    if (memoryOnly) return;
    try {
      const parsed = JSON.parse(storage().getItem(key) || "[]");
      if (Array.isArray(parsed)) entries = new Map(parsed.slice(-50));
    } catch { /* Keep the session copy when storage is unavailable. */ }
  };
  return {
    get(path) {
      read();
      const point = entries.get(path);
      if (!Number.isFinite(point?.ratio) || point.ratio <= 0 || point.ratio > 1) return null;
      return point;
    },
    save(path, point) {
      read();
      entries.delete(path);
      if (point) entries.set(path, point);
      if (entries.size > 50) entries.delete(entries.keys().next().value);
      try {
        if (!memoryOnly) storage().setItem(key, JSON.stringify([...entries]));
      } catch {
        memoryOnly = true;
      }
    }
  };
}

const blocks = content => content.querySelectorAll(".document-header, .document-body > *");

export function capturePosition(content) {
  const distance = content.scrollHeight - content.clientHeight;
  if (!content.clientHeight || distance <= 0 || content.scrollTop <= 0) return null;
  if (content.scrollTop >= distance - 1) return { ratio: 1 };
  const ratio = content.scrollTop / distance;
  const top = content.getBoundingClientRect().top;
  const nodes = blocks(content);
  for (let index = 0; index < nodes.length; index++) {
    const box = nodes[index].getBoundingClientRect();
    if (box.height && box.bottom > top) {
      return { ratio, index, offset: (top - box.top) / box.height };
    }
  }
  return { ratio };
}

export function restorePosition(content, point) {
  const block = Number.isInteger(point.index) && blocks(content)[point.index];
  const box = block && block.getBoundingClientRect();
  if (box?.height && Number.isFinite(point.offset)) {
    content.scrollTop += box.top - content.getBoundingClientRect().top + box.height * point.offset;
  } else {
    content.scrollTop = point.ratio * (content.scrollHeight - content.clientHeight);
  }
}
