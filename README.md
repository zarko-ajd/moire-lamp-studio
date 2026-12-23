# Moiré Lamp Studio

Design moiré-pattern lamps in the browser and export the layers as files you can laser-cut or fabricate.

**Live demo: https://www.sutra.club/moire**

![Moiré Lamp Studio screenshot](docs/screenshot.png)

## What it does

A moiré lamp has two patterned shells, one inside the other, with a light in the middle. Where the patterns overlap they make large, slowly shifting bands of light. This tool lets you design both layers and see the result in real time before you make anything.

## Features

- **Live pattern controls**: two layers (outer and inner shell), each with five pattern types: lines, rings, rays, spiral and dots. Pitch, line width and offsets are set in millimetres. You can also set angle, ink opacity, light colour and field of view.
- **Spin animation**: rotate either layer to preview how a turning shell moves the pattern. "Freeze current angles" saves what you see.
- **Presets and randomize** to get started quickly.
- **Printability check**: warns about features thinner than 0.8 mm (FDM printing) or 0.3 mm (laser cutting), and about patterns that would fall apart into loose pieces.
- **SVG export for laser cutting**: one file per layer at true size in mm. Black is material, and the red hairline marks the panel outline.
- **Design JSON**: export the full design as JSON.
- **PNG snapshot** of the current view.
- **Share links**: the whole design is stored in the URL.
- **3D-printable export (STL/3MF): in progress.**

## Tech stack

- TypeScript
- Vite
- Three.js with a custom GLSL fragment shader for the live preview
- lil-gui for the controls

Everything runs in the browser. There is no server and no API key.

## Run locally

Requires Node.js 18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

## Build

```bash
npm run build      # type-checks and writes the static site to dist/
npm run preview    # serves dist/ locally
```

`dist/` is a plain static site with relative paths. You can upload it to any web host, at the domain root or in a sub-folder.

## Project structure

```
index.html            app shell
src/main.ts           controls, actions, URL sync
src/state.ts          design model, presets, URL encoding
src/shader.ts         GLSL moiré renderer
src/renderer.ts       Three.js setup
src/printability.ts   fabrication checks
src/export/svg.ts     laser-ready SVG export
```

## How the moiré works

Light passing through both layers is the product of their transmissions. Two line gratings with pitch *p* rotated by a small angle θ make fringes with period *p / (2·sin(θ/2))*. At 3 mm and 4° that's about 43 mm, so a tiny rotation of one shell gives large bands of light. Offset rings make hyperbolic fringes, and spirals of opposite handedness make rosettes.
