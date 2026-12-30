export const displayKey = "michael95.display";

function palette(name, desktop, title, face, light, shadow) {
  return { name, desktop, title, face, light, shadow };
}

export const schemes = {
  classic: palette("Windows Standard", "#008080", "#000080", "#c0c0c0", "#dfdfdf", "#808080"),
  slate: palette("Slate", "#405568", "#203c60", "#b6c4d0", "#dce5ec", "#667686"),
  spruce: palette("Spruce", "#245243", "#154738", "#b9cbbf", "#dbe9df", "#657b6d"),
  plum: palette("Plum", "#604265", "#512650", "#d0bbce", "#ecdeeb", "#80677e"),
  rose: palette("Rose", "#874859", "#73283b", "#dfc4c6", "#f5e2e3", "#916c72"),
  desert: palette("Desert", "#815a36", "#69401b", "#d9c9a9", "#f0e7d5", "#8a7959")
};

export function displaySettings(value) {
  const scheme = typeof value?.scheme === "string" && Object.hasOwn(schemes, value.scheme)
    ? value.scheme : "classic";
  const desktop = typeof value?.desktop === "string" && /^#[0-9a-f]{6}$/i.test(value.desktop)
    ? value.desktop.toLowerCase() : schemes[scheme].desktop;
  return { scheme, desktop, motion: value?.motion !== false };
}

export function readDisplay(raw) {
  try {
    return displaySettings(JSON.parse(raw));
  } catch {
    return displaySettings();
  }
}

export function shortcutColour(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "#000" : "#fff";
}

export function paintDisplay(element, { scheme, desktop, motion = true }) {
  element.dataset.motion = motion ? "on" : "off";
  const { title, face, light, shadow } = schemes[scheme];
  element.style.setProperty("--color-desktop", desktop);
  element.style.setProperty("--shortcut-text", shortcutColour(desktop));
  element.style.setProperty("--color-active-title", title);
  element.style.setProperty("--color-highlight", title);
  element.style.setProperty("--color-button-face", face);
  element.style.setProperty("--color-button-light", light);
  element.style.setProperty("--color-button-shadow", shadow);
}
