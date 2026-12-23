import type { Design, Layer } from "./state";

// First-pass fabrication rules: cheap checks that run in the browser for instant feedback.
export const RULES = {
  nozzle: 0.4,            // mm, typical FDM nozzle
  minFeatureFdm: 0.8,     // ≈ 2 perimeters
  minFeatureLaser: 0.3,   // mm, safe for most CO2 lasers in 3 mm acrylic / card
};

export interface Finding { level: "ok" | "warn"; text: string; }

function smallestFeatures(l: Layer, viewSize: number): { solid: number; gap: number } {
  if (l.type === "rays") {
    // Angular bands get thinner toward the centre; measure at 20 mm radius.
    const n = Math.max(1, Math.round(Math.abs(l.count)));
    const period = (2 * Math.PI * Math.min(20, viewSize / 2)) / n;
    const duty = Math.min(1, l.width / l.pitch);
    return { solid: period * duty, gap: period * (1 - duty) };
  }
  return { solid: l.width, gap: Math.max(0, l.pitch - l.width) };
}

export function check(d: Design): Finding[] {
  const out: Finding[] = [];
  (["a", "b"] as const).forEach((key) => {
    const l = d[key];
    const name = `Layer ${key.toUpperCase()}`;
    const { solid, gap } = smallestFeatures(l, d.viewSize);
    const min = Math.min(solid, gap);
    if (min < RULES.minFeatureLaser) {
      out.push({ level: "warn", text: `${name}: ${min.toFixed(2)} mm feature, too fine even for laser cutting.` });
    } else if (min < RULES.minFeatureFdm) {
      out.push({ level: "warn", text: `${name}: ${min.toFixed(2)} mm feature, fine for laser, too thin for FDM printing (min ${RULES.minFeatureFdm} mm).` });
    }
    if (l.type === "dots" && l.width >= l.pitch) {
      out.push({ level: "warn", text: `${name}: dots touch each other, so the panel falls apart when cut.` });
    }
  });
  const loose = (["a", "b"] as const).filter((k) => ["lines", "rings", "spiral", "dots"].includes(d[k].type));
  if (loose.length) {
    out.push({
      level: "ok",
      text: `Note: ${loose.map((k) => k.toUpperCase()).join(" & ")} would cut into loose pieces. Fine as ribs on a 3D shell; add bridges for laser cutting.`,
    });
  }
  if (!out.some((f) => f.level === "warn")) {
    out.unshift({ level: "ok", text: "Printable: every feature is at least 0.8 mm." });
  }
  return out;
}
