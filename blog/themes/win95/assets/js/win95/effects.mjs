const soundKey = "michael95.sound";

export function soundSettings(raw) {
  let value;
  try { value = JSON.parse(raw); } catch { /* Fall back to muted. */ }
  const volume = value?.volume;
  return {
    muted: value?.muted !== false,
    volume: Number.isInteger(volume) && volume >= 0 && volume <= 100 ? volume : 30
  };
}

export function bindSound() {
  const trigger = document.getElementById("volume-button");
  const panel = document.getElementById("volume-panel");
  const mute = panel.querySelector('[type="checkbox"]');
  const level = panel.querySelector('[type="range"]');
  const test = panel.querySelector("[data-test-sound]");
  const message = panel.querySelector('[role="status"]');
  let audio;
  let settings = soundSettings(null);
  try { settings = soundSettings(localStorage.getItem(soundKey)); } catch { /* Session only. */ }

  // Original short, filtered noise bursts. Never initialise audio on page load.
  const play = async kind => {
    if (settings.muted || !settings.volume) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") await audio.resume();
      if (settings.muted || !settings.volume || audio.state !== "running") return;
      const error = kind === "error";
      const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.22), audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        const t = i / audio.sampleRate;
        samples[i] = (Math.random() * 2 - 1) * Math.min(1, t * 400) * Math.exp(-t * (error ? 25 : 40));
      }
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      source.buffer = buffer;
      filter.type = "bandpass";
      filter.frequency.value = error ? 850 : 1850;
      gain.gain.value = settings.volume / 180;
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start();
      if (error) {
        const second = audio.createBufferSource();
        second.buffer = buffer;
        second.connect(filter);
        second.start(audio.currentTime + 0.095);
      }
    } catch {
      message.textContent = "Audio unavailable.";
    }
  };
  const render = () => {
    const silent = settings.muted || !settings.volume;
    trigger.classList.toggle("is-muted", silent);
    trigger.title = silent ? "Volume (muted)" : "Volume: " + settings.volume + "%";
    trigger.setAttribute("aria-label", trigger.title);
    level.value = settings.volume;
    mute.checked = settings.muted;
    panel.querySelector("output").textContent = settings.volume + "%";
    test.disabled = silent;
  };
  const save = () => {
    settings = { muted: mute.checked, volume: level.valueAsNumber };
    render();
    message.textContent = "";
    try { localStorage.setItem(soundKey, JSON.stringify(settings)); }
    catch { message.textContent = "Saved for this page only."; }
  };
  const close = () => {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  };
  trigger.addEventListener("click", () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    mute.focus();
  });
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      trigger.focus();
    }
  });
  for (const name of ["pointerdown", "focusin"]) {
    document.addEventListener(name, event => {
      if (!panel.hidden && !trigger.contains(event.target) && !panel.contains(event.target)) close();
    });
  }
  level.addEventListener("input", save);
  mute.addEventListener("change", save);
  test.addEventListener("click", () => play("test"));
  window.addEventListener("storage", event => {
    if (event.key !== soundKey && event.key !== null) return;
    settings = soundSettings(event.newValue);
    render();
  });
  document.getElementById("shutdown").querySelector("form").addEventListener("submit", event => {
    if (event.submitter?.value === "ok") play("confirm");
  });
  render();
  return play;
}

export function windowMotion(compact) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current;
  const cancel = () => {
    current?.animation.cancel();
    current?.outline.remove();
    current = null;
  };
  reduced.addEventListener("change", cancel);
  window.addEventListener("resize", cancel);
  window.addEventListener("beforeprint", cancel);
  return (root, task, restoring) => {
    cancel();
    if (!root || !task || compact() || reduced.matches || document.documentElement.dataset.motion === "off"
      || document.querySelector(".is-reading") || !Element.prototype.animate) return;
    const title = root.querySelector(".window-titlebar")?.getBoundingClientRect();
    if (!title?.width || !task.width) return;
    const frame = rect => ({ left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    const frames = [frame(title), frame(task)];
    const outline = document.createElement("div");
    outline.className = "window-motion";
    document.body.append(outline);
    const animation = outline.animate(restoring ? frames.reverse() : frames, { duration: 150, easing: "steps(7, end)" });
    current = { outline, animation };
    animation.onfinish = animation.oncancel = () => {
      outline.remove();
      if (current?.outline === outline) current = null;
    };
  };
}
