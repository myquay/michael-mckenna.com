export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const constrainWindowBounds = ({
  bounds = {},
  defaults = {},
  minimums = {},
  viewport,
  sizeMargin = 0
}) => {
  const minWidth = minimums.width || 280;
  const minHeight = minimums.height || 180;
  const width = Math.round(clamp(
    bounds.width || defaults.width || 640,
    minWidth,
    Math.max(minWidth, viewport.width - sizeMargin)
  ));
  const height = Math.round(clamp(
    bounds.height || defaults.height || 420,
    minHeight,
    Math.max(minHeight, viewport.height - sizeMargin)
  ));
  const x = Math.round(clamp(bounds.x || defaults.x || 0, 0, Math.max(0, viewport.width - width)));
  const y = Math.round(clamp(bounds.y || defaults.y || 0, 0, Math.max(0, viewport.height - height)));

  return { x, y, width, height };
};

// The Name track fills the remaining space, including the 31px icon.
export function resizeExplorerColumns(column, { nameWidth, typeWidth, dateWidth }, delta) {
  if (column === "type") {
    const shift = clamp(delta, 72 - typeWidth, dateWidth - 92);
    return { typeWidth: Math.round(typeWidth + shift), dateWidth: Math.round(dateWidth - shift) };
  }

  const shift = clamp(delta, 180 - nameWidth, typeWidth ? typeWidth - 72 : dateWidth - 92);
  return typeWidth
    ? { typeWidth: Math.round(typeWidth - shift) }
    : { dateWidth: Math.round(dateWidth - shift) };
}

const titleStep = 26;

// Prefer the saved position, then step away from overlapping title bars.
export function placeWindow(bounds, windows, viewport) {
  const occupied = windows.filter(item => item.state === "normal");
  const collision = ({ x, y }) => occupied.find(item =>
    Math.abs(item.x - x) < titleStep && Math.abs(item.y - y) < titleStep);
  const anchor = collision(bounds);
  if (!anchor) return bounds;

  const right = Math.max(0, viewport.width - bounds.width);
  const bottom = Math.max(0, viewport.height - bounds.height);
  for (let offset = titleStep; offset <= Math.max(right, bottom); offset += titleStep) {
    const next = { ...bounds, x: Math.min(right, anchor.x + offset), y: Math.min(bottom, anchor.y + offset) };
    if (!collision(next)) return next;
  }
  for (let y = 0; y <= bottom; y += titleStep) {
    for (let x = 0; x <= right; x += titleStep) {
      if (!collision({ x, y })) return { ...bounds, x, y };
    }
  }
  return bounds;
}

// Windows are supplied back to front so the active title bar stays on top.
export function arrangeWindows(windows, viewport, mode) {
  const count = windows.length;
  if (!count) return null;
  const minWidth = Math.max(...windows.map(item => item.minWidth || 280));
  const minHeight = Math.max(...windows.map(item => item.minHeight || 180));
  const { width, height } = viewport;
  if (mode === "cascade") {
    const steps = Math.min(count - 1, Math.floor(Math.min(width - minWidth, height - minHeight) / titleStep));
    if (steps < 0) return null;
    const cascadeWidth = clamp(Math.round(width * 0.8), minWidth, width - steps * titleStep);
    const cascadeHeight = clamp(Math.round(height * 0.8), minHeight, height - steps * titleStep);
    return windows.map((item, index) => {
      const offset = (index % (steps + 1)) * titleStep;
      return { x: offset, y: offset, width: cascadeWidth, height: cascadeHeight };
    });
  }

  // Split into rows for horizontal tiling or columns for vertical tiling.
  // Distribute any extra windows across the first bands, leaving no gaps.
  const horizontal = mode === "horizontal";
  const length = horizontal ? height : width;
  const breadth = horizontal ? width : height;
  const bands = Math.min(count, Math.floor(length / (horizontal ? minHeight : minWidth)));
  if (!bands || Math.ceil(count / bands) * (horizontal ? minWidth : minHeight) > breadth) return null;

  const result = [];
  for (let i = 0; i < bands; i++) {
    const start = Math.floor(i * length / bands);
    const size = Math.floor((i + 1) * length / bands) - start;
    const cells = Math.floor(count / bands) + Number(i < count % bands);
    for (let j = 0; j < cells; j++) {
      const cross = Math.floor(j * breadth / cells);
      const span = Math.floor((j + 1) * breadth / cells) - cross;
      result.push(horizontal
        ? { x: cross, y: start, width: span, height: size }
        : { x: start, y: cross, width: size, height: span });
    }
  }
  return result;
}

// The closest free spot is either the requested point or alongside an occupied
// edge. Keep free placement when there is room, including between grid cells.
export function placeShortcut({ x, y, width, height }, occupied, viewport) {
  const right = Math.max(0, viewport.width - width - 6);
  const bottom = Math.max(0, viewport.height - height - 6);
  const target = { x: clamp(Math.round(x), 0, right), y: clamp(Math.round(y), 0, bottom) };
  const free = (left, top) => occupied.every(box =>
    left + width <= box.x || left >= box.x + box.width ||
    top + height <= box.y || top >= box.y + box.height);
  if (free(target.x, target.y)) return target;

  const xs = [target.x, 0, right];
  const ys = [target.y, 0, bottom];
  for (const box of occupied) {
    xs.push(box.x - width, box.x + box.width);
    ys.push(box.y - height, box.y + box.height);
  }
  let best = target;
  let distance = Infinity;
  for (const left of xs) {
    if (left < 0 || left > right) continue;
    for (const top of ys) {
      if (top < 0 || top > bottom || !free(left, top)) continue;
      const delta = Math.hypot(left - target.x, top - target.y);
      if (delta < distance) {
        best = { x: left, y: top };
        distance = delta;
      }
    }
  }
  return best;
}
