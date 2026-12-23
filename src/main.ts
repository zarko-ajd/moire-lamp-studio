import GUI, { type Controller } from "lil-gui";
import "./style.css";
import { MoireRenderer } from "./renderer";
import {
  PATTERN_TYPES, PRESETS, decodeDesign, defaultDesign, encodeDesign,
  type Design, type Layer,
} from "./state";
import { check } from "./printability";
import { download, isEmbedded, layerToSvg } from "./export/svg";

// ---------- state ----------
const fromHash = location.hash.length > 1 ? decodeDesign(location.hash.slice(1)) : null;
const design: Design = fromHash ?? defaultDesign();

let playing = true;
let t0 = performance.now();
let pausedAt = 0;
const time = () => (playing ? (performance.now() - t0) / 1000 : pausedAt);
const currentAngles = () => ({
  a: design.a.angle + design.a.spin * time(),
  b: design.b.angle + design.b.spin * time(),
});

// ---------- render loop ----------
const stage = document.getElementById("stage")!;
const renderer = new MoireRenderer(stage);
const loop = () => {
  renderer.render(design, currentAngles());
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// ---------- URL sync + printability ----------
const statusEl = document.getElementById("status")!;
let syncTimer = 0;
function onChange() {
  clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    history.replaceState(null, "", `#${encodeDesign(design)}`);
  }, 250);
  statusEl.replaceChildren(
    ...check(design).map((f) => {
      const div = document.createElement("div");
      div.className = f.level;
      div.textContent = f.text;
      return div;
    }),
  );
}

function flash(msg: string) {
  const div = document.createElement("div");
  div.className = "ok";
  div.textContent = msg;
  statusEl.prepend(div);
  setTimeout(() => div.remove(), 4000);
}

// ---------- controls ----------
const gui = new GUI({ title: "Moiré controls" });

const presetState = { preset: fromHash ? "(from link)" : "Classic linear" };
gui
  .add(presetState, "preset", ["(from link)", ...Object.keys(PRESETS)])
  .name("Preset")
  .onChange((name: string) => {
    if (!PRESETS[name]) return;
    // Copy into the existing objects: the GUI controllers are bound to them.
    const p = structuredClone(PRESETS[name]);
    Object.assign(design.a, p.a);
    Object.assign(design.b, p.b);
    Object.assign(design, { ...p, a: design.a, b: design.b });
    t0 = performance.now();
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    onChange();
  });

function layerFolder(key: "a" | "b", label: string) {
  const l: Layer = design[key];
  const folder = gui.addFolder(label);
  const ctrls: Controller[] = [];
  folder.add(l, "type", PATTERN_TYPES).name("Pattern").onChange(() => { refreshVisibility(); onChange(); });
  ctrls.push(folder.add(l, "pitch", 0.5, 20, 0.1).name("Pitch (mm)"));
  ctrls.push(folder.add(l, "width", 0.1, 20, 0.05).name("Ink width (mm)"));
  const count = folder.add(l, "count", -24, 360, 1).name("Rays / arms");
  folder.add(l, "angle", -180, 180, 0.1).name("Angle (°)").onChange(onChange);
  folder.add(l, "offsetX", -50, 50, 0.1).name("Offset X (mm)").onChange(onChange);
  folder.add(l, "offsetY", -50, 50, 0.1).name("Offset Y (mm)").onChange(onChange);
  folder.add(l, "spin", -20, 20, 0.05).name("Spin (°/s)").onChange(onChange);
  folder.add(l, "opacity", 0, 1, 0.01).name("Ink opacity").onChange(onChange);
  ctrls.forEach((c) => c.onChange(() => {
    if (l.width > l.pitch) { l.width = l.pitch; folder.controllersRecursive().forEach((x) => x.updateDisplay()); }
    onChange();
  }));
  count.onChange(onChange);

  function refreshVisibility() {
    count.show(l.type === "rays" || l.type === "spiral");
    count.name(l.type === "rays" ? "Rays" : "Arms (±)");
  }
  refreshVisibility();
  return folder;
}
layerFolder("a", "Layer A · outer shell");
layerFolder("b", "Layer B · inner shell");

const look = gui.addFolder("Light & view");
look.add(design, "view", { "A × B (lamp)": "combined", "Layer A only": "a", "Layer B only": "b" }).name("Show").onChange(onChange);
look.add(design, "viewSize", 20, 400, 1).name("Field of view (mm)").onChange(onChange);
look.addColor(design, "light").name("Light").onChange(onChange);
look.addColor(design, "background").name("Background").onChange(onChange);

const actions: Record<string, () => void> = {
  playPause() {
    if (playing) { pausedAt = time(); playing = false; }
    else { t0 = performance.now() - pausedAt * 1000; playing = true; }
    playBtn.name(playing ? "⏸ Pause spin" : "▶ Play spin");
    if (playing && design.a.spin === 0 && design.b.spin === 0) {
      flash("Both layers have Spin 0°/s. Set Spin in Layer A or B to see movement.");
    }
  },
  bakeSpin() {
    // Freeze the current animated angles into the design (so export = what you see).
    const angles = currentAngles();
    design.a.angle = ((angles.a + 180) % 360 + 360) % 360 - 180;
    design.b.angle = ((angles.b + 180) % 360 + 360) % 360 - 180;
    t0 = performance.now(); pausedAt = 0;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    onChange();
  },
  randomize() {
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
    const type = pick(PATTERN_TYPES);
    const pitch = +(2 + Math.random() * 6).toFixed(1);
    const width = +(pitch * (0.35 + Math.random() * 0.3)).toFixed(2);
    const count = type === "rays" ? 60 + Math.round(Math.random() * 120) : 1 + Math.round(Math.random() * 5);
    Object.assign(design.a, { type, pitch, width, count, angle: 0, offsetX: 0, offsetY: 0, spin: 0 });
    Object.assign(design.b, {
      type: Math.random() < 0.7 ? type : pick(PATTERN_TYPES),
      pitch: +(pitch * (0.95 + Math.random() * 0.1)).toFixed(2),
      width, count: type === "spiral" && Math.random() < 0.5 ? -count : count,
      angle: +(Math.random() * 8 - 4).toFixed(1),
      offsetX: +(Math.random() * 8 - 4).toFixed(1), offsetY: 0,
      spin: +(Math.random() * 2 - 1).toFixed(2),
    });
    t0 = performance.now();
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    onChange();
  },
  async copyLink() {
    history.replaceState(null, "", `#${encodeDesign(design)}`);
    try { await navigator.clipboard.writeText(location.href); flash("Link copied."); }
    catch { flash("Copy failed. Use the address bar."); }
  },
  async exportA() { const ang = currentAngles(); flash(await download("moire-layer-A.svg", layerToSvg(design, "a", design.viewSize, ang.a))); },
  async exportB() { const ang = currentAngles(); flash(await download("moire-layer-B.svg", layerToSvg(design, "b", design.viewSize, ang.b))); },
  async exportJson() { flash(await download("moire-design.json", JSON.stringify(design, null, 2), "application/json")); },
  snapshot() {
    if (isEmbedded) { flash("PNG snapshots need the app in its own tab (downloads are blocked here)."); return; }
    renderer.canvas.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = Object.assign(document.createElement("a"), { href: url, download: "moire.png" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  },
};

const act = gui.addFolder("Actions");
const playBtn = act.add(actions, "playPause").name("⏸ Pause spin");
act.add(actions, "bakeSpin").name("📌 Freeze current angles");
act.add(actions, "randomize").name("🎲 Randomize");
act.add(actions, "copyLink").name("🔗 Copy share link");
const exp = gui.addFolder("Export");
exp.add(actions, "exportA").name("Layer A → SVG (laser, mm)");
exp.add(actions, "exportB").name("Layer B → SVG (laser, mm)");
exp.add(actions, "exportJson").name("Design → JSON");
exp.add(actions, "snapshot").name("Snapshot → PNG");
exp.add({ note: "in progress" }, "note").name("STL / 3MF").disable();

onChange();
