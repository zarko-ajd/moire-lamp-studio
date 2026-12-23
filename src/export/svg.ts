import type { Design, Layer } from "../state";

// Vector export of one layer, in real millimetres, for laser cutting or plotting.
// Black = opaque ink (material that stays). The red hairline is the panel outline.
// Geometry is generated in the layer's own frame and placed with a transform that
// mirrors the shader: p = R(angle) · (q + offset), with SVG's y axis flipped.

const f = (n: number) => +n.toFixed(3);

function layerShapes(l: Layer, radius: number): string {
  const R = radius + Math.hypot(l.offsetX, l.offsetY) + l.pitch * 2;
  const parts: string[] = [];

  switch (l.type) {
    case "lines": {
      const k0 = Math.floor(-R / l.pitch), k1 = Math.ceil(R / l.pitch);
      for (let k = k0; k <= k1; k++) {
        parts.push(`<rect x="${f(k * l.pitch)}" y="${f(-R)}" width="${f(l.width)}" height="${f(2 * R)}"/>`);
      }
      break;
    }
    case "rings": {
      // Band r ∈ [k·p, k·p + w]  →  circle at the band centre with stroke = w.
      for (let k = 0; k * l.pitch <= R; k++) {
        parts.push(`<circle r="${f(k * l.pitch + l.width / 2)}" fill="none" stroke="#000" stroke-width="${f(l.width)}"/>`);
      }
      break;
    }
    case "rays": {
      const n = Math.max(1, Math.round(Math.abs(l.count)));
      const duty = Math.min(1, l.width / l.pitch);
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * 2 * Math.PI, t1 = ((k + duty) / n) * 2 * Math.PI;
        const steps = Math.max(2, Math.ceil((t1 - t0) / 0.05));
        let d = "M0 0";
        for (let i = 0; i <= steps; i++) {
          const t = t0 + ((t1 - t0) * i) / steps;
          d += ` L${f(R * Math.cos(t))} ${f(R * Math.sin(t))}`;
        }
        parts.push(`<path d="${d} Z"/>`);
      }
      break;
    }
    case "spiral": {
      const arms = Math.round(l.count);
      if (arms === 0) return layerShapes({ ...l, type: "rings" }, radius);
      // |arms| distinct strands; walk each one from r = R down to r = 0.
      const duty = Math.min(1, l.width / l.pitch);
      const a = Math.abs(arms), sign = Math.sign(arms);
      for (let j = 0; j < a; j++) {
        const inner: string[] = [], outer: string[] = [];
        const phiStart = (2 * Math.PI * (j - R / l.pitch)) / a;
        const phiEnd = (2 * Math.PI * (j + duty)) / a;
        const steps = Math.ceil((phiEnd - phiStart) / 0.03);
        for (let i = 0; i <= steps; i++) {
          const phi = phiStart + ((phiEnd - phiStart) * i) / steps;
          const rIn = Math.max(0, l.pitch * (j - (phi * a) / (2 * Math.PI)));
          const rOut = Math.max(0, l.pitch * (j + duty - (phi * a) / (2 * Math.PI)));
          const th = sign * phi;
          inner.push(`${f(rIn * Math.cos(th))} ${f(rIn * Math.sin(th))}`);
          outer.push(`${f(rOut * Math.cos(th))} ${f(rOut * Math.sin(th))}`);
        }
        parts.push(`<path d="M${inner.join(" L")} L${outer.reverse().join(" L")} Z"/>`);
      }
      break;
    }
    case "dots": {
      const k0 = Math.floor(-R / l.pitch), k1 = Math.ceil(R / l.pitch);
      for (let i = k0; i <= k1; i++)
        for (let j = k0; j <= k1; j++)
          parts.push(`<circle cx="${f((i + 0.5) * l.pitch)}" cy="${f((j + 0.5) * l.pitch)}" r="${f(l.width / 2)}"/>`);
      break;
    }
  }
  return parts.join("");
}

export function layerToSvg(d: Design, which: "a" | "b", sizeMm = d.viewSize, angleOverride?: number): string {
  const l = d[which];
  const c = sizeMm / 2;
  const angle = angleOverride ?? l.angle;
  const shapes = layerShapes(l, c * Math.SQRT2);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sizeMm}mm" height="${sizeMm}mm" viewBox="0 0 ${sizeMm} ${sizeMm}">
  <!-- Moiré Lamp Studio · layer ${which.toUpperCase()} · ${l.type} · pitch ${l.pitch} mm · width ${l.width} mm · angle ${f(angle)}° -->
  <defs><clipPath id="panel"><rect width="${sizeMm}" height="${sizeMm}"/></clipPath></defs>
  <g clip-path="url(#panel)" fill="#000">
    <g transform="translate(${c} ${c}) scale(1 -1) rotate(${f(angle)}) translate(${l.offsetX} ${l.offsetY})">${shapes}</g>
  </g>
  <rect width="${sizeMm}" height="${sizeMm}" fill="none" stroke="#f00" stroke-width="0.1"/>
</svg>`;
}

const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();

/** Saves a file. When embedded in an iframe where downloads are blocked, it copies
 *  the text to the clipboard instead. Returns a message for the status bar. */
export async function download(filename: string, text: string, mime = "image/svg+xml"): Promise<string> {
  if (embedded) {
    try {
      await navigator.clipboard.writeText(text);
      return `${filename}: copied to clipboard. Downloads are blocked in this frame; paste into a .${filename.split(".").pop()} file.`;
    } catch {
      return "Downloads and clipboard are both blocked here. Open the app in its own tab to export.";
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `Saved ${filename}.`;
}

export const isEmbedded = embedded;
