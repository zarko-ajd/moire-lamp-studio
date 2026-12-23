// Design state: the single source of truth. Everything is in millimetres / degrees,
// so the same object drives the shader, the SVG export and (later) the 3D mesh export.

export const PATTERN_TYPES = ["lines", "rings", "rays", "spiral", "dots"] as const;
export type PatternType = (typeof PATTERN_TYPES)[number];

export interface Layer {
  type: PatternType;
  pitch: number;   // mm, distance between repeats
  width: number;   // mm, width of the opaque "ink" (rays: duty = width / pitch)
  angle: number;   // deg
  offsetX: number; // mm
  offsetY: number; // mm
  count: number;   // rays: number of rays; spiral: number of arms (sign = handedness)
  spin: number;    // deg/s, animates the angle (simulates rotating a shell)
  opacity: number; // 0..1, how much light the ink blocks
}

export interface Design {
  a: Layer;
  b: Layer;
  viewSize: number; // mm shown across the shorter side of the screen
  light: string;    // hex colour of the lamp
  background: string;
  view: "combined" | "a" | "b";
}

const layer = (p: Partial<Layer>): Layer => ({
  type: "lines", pitch: 4, width: 2, angle: 0, offsetX: 0, offsetY: 0,
  count: 3, spin: 0, opacity: 1, ...p,
});

export const PRESETS: Record<string, Design> = {
  "Classic linear": {
    a: layer({ type: "lines", pitch: 3, width: 1.5 }),
    b: layer({ type: "lines", pitch: 3, width: 1.5, angle: 4, spin: 2 }),
    viewSize: 160, light: "#ffcf8a", background: "#0b0b0d", view: "combined",
  },
  "Ring ripple": {
    a: layer({ type: "rings", pitch: 4, width: 2 }),
    b: layer({ type: "rings", pitch: 4, width: 2, offsetX: 6, spin: 30 }),
    viewSize: 200, light: "#ffe2b8", background: "#0b0b0d", view: "combined",
  },
  "Radial bloom": {
    a: layer({ type: "rays", pitch: 2, width: 1, count: 120 }),
    b: layer({ type: "rays", pitch: 2, width: 1, count: 120, offsetX: 5, spin: 3 }),
    viewSize: 200, light: "#ffd6a0", background: "#0b0b0d", view: "combined",
  },
  "Spiral vortex": {
    a: layer({ type: "spiral", pitch: 5, width: 2.5, count: 4 }),
    b: layer({ type: "spiral", pitch: 5, width: 2.5, count: -4, spin: 3 }),
    viewSize: 200, light: "#ffcf8a", background: "#0b0b0d", view: "combined",
  },
  "Dot field": {
    a: layer({ type: "dots", pitch: 4, width: 2.6 }),
    b: layer({ type: "dots", pitch: 4, width: 2.6, angle: 5, spin: 2 }),
    viewSize: 140, light: "#fff1d6", background: "#0b0b0d", view: "combined",
  },
};

export const defaultDesign = (): Design => structuredClone(PRESETS["Classic linear"]);

// ---- URL sharing: the whole design lives in the hash, so a link *is* the design.

export function encodeDesign(d: Design): string {
  const json = JSON.stringify(d);
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeDesign(s: string): Design | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const parsed = JSON.parse(decodeURIComponent(escape(atob(b64))));
    return sanitize(parsed);
  } catch {
    return null;
  }
}

// Accept partial / older / hand-edited designs without crashing.
function sanitize(raw: unknown): Design | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Design>;
  const base = defaultDesign();
  const fixLayer = (l: unknown, fallback: Layer): Layer => {
    const merged = { ...fallback, ...(l && typeof l === "object" ? l : {}) } as Layer;
    if (!PATTERN_TYPES.includes(merged.type)) merged.type = fallback.type;
    for (const k of ["pitch", "width", "angle", "offsetX", "offsetY", "count", "spin", "opacity"] as const) {
      if (typeof merged[k] !== "number" || !Number.isFinite(merged[k])) merged[k] = fallback[k];
    }
    merged.pitch = Math.max(0.2, merged.pitch);
    merged.width = Math.min(Math.max(0.05, merged.width), merged.pitch);
    return merged;
  };
  return {
    a: fixLayer(r.a, base.a),
    b: fixLayer(r.b, base.b),
    viewSize: typeof r.viewSize === "number" ? Math.min(Math.max(r.viewSize, 20), 600) : base.viewSize,
    light: typeof r.light === "string" ? r.light : base.light,
    background: typeof r.background === "string" ? r.background : base.background,
    view: r.view === "a" || r.view === "b" ? r.view : "combined",
  };
}

export const PATTERN_INDEX: Record<PatternType, number> = {
  lines: 0, rings: 1, rays: 2, spiral: 3, dots: 4,
};
