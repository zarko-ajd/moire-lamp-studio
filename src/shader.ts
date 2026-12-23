// Full-screen fragment shader. Each layer is an opaque "ink" mask; light passing
// through two stacked masks is the product of their transmissions. That product
// is where the moiré comes from, exactly like two physical shells around a bulb.

export const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const layerUniforms = (n: string) => `
  uniform int   u${n}Type;
  uniform float u${n}Pitch;
  uniform float u${n}Width;
  uniform float u${n}Angle;   // radians
  uniform vec2  u${n}Offset;
  uniform float u${n}Count;
  uniform float u${n}Opacity;
`;

export const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform vec2  uResolution;
  uniform float uViewSize;   // mm across the shorter side
  uniform vec3  uLight;
  uniform vec3  uBackground;
  uniform int   uView;       // 0 combined, 1 A, 2 B
  ${layerUniforms("A")}
  ${layerUniforms("B")}

  const float TAU = 6.28318530718;

  // Anti-aliased band: 1 inside [0, duty) of each period, 0 outside.
  // aa = how much v changes across one pixel, computed analytically so the
  // atan wrap-around doesn't leave a seam (screen-space derivatives would).
  float band(float v, float duty, float aa) {
    float f = fract(v);
    aa = max(aa, 1e-4);
    // Signed distance (in period units) to the nearest band edge; positive = inside.
    // The f - 1.0 term covers the approach to the next band so there's no seam.
    float e = max(min(f, duty - f), f - 1.0);
    return smoothstep(-0.5 * aa, 0.5 * aa, e);
  }

  float ink(int type, vec2 p, float px, float pitch, float width, float angle, vec2 offset, float count) {
    // The shell rotates around the lamp axis (origin) and carries its offset with it,
    // so an off-centre pattern orbits as it spins: p = R(angle)·(q + offset).
    float c = cos(-angle), s = sin(-angle);
    vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y) - offset;
    float duty = clamp(width / pitch, 0.0, 1.0);

    if (type == 0) {                        // lines
      return band(q.x / pitch, duty, px / pitch);
    } else if (type == 1) {                 // rings
      return band(length(q) / pitch, duty, px / pitch);
    } else if (type == 2) {                 // rays
      float n = max(1.0, floor(abs(count) + 0.5));
      float r = max(length(q), px);
      return band(atan(q.y, q.x) / TAU * n, duty, px * n / (TAU * r));
    } else if (type == 3) {                 // spiral (count = arms, sign = handedness)
      float arms = floor(count + 0.5);
      float r = max(length(q), px);
      float g = length(vec2(1.0 / pitch, arms / (TAU * r)));
      return band(length(q) / pitch + atan(q.y, q.x) / TAU * arms, duty, px * g);
    } else {                                // dots on a square grid
      vec2 cell = (fract(q / pitch) - 0.5) * pitch;
      float d = length(cell) - width * 0.5;
      return 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);
    }
  }

  void main() {
    float minSide = min(uResolution.x, uResolution.y);
    vec2 p = (vUv - 0.5) * uResolution / minSide * uViewSize;   // mm, origin at centre
    float px = uViewSize / minSide;                              // mm per pixel

    float a = ink(uAType, p, px, uAPitch, uAWidth, uAAngle, uAOffset, uACount) * uAOpacity;
    float b = ink(uBType, p, px, uBPitch, uBWidth, uBAngle, uBOffset, uBCount) * uBOpacity;

    float tA = 1.0 - a;
    float tB = 1.0 - b;
    float t = uView == 1 ? tA : (uView == 2 ? tB : tA * tB);

    // Gentle radial falloff, like a bulb behind the shells.
    float glow = 1.0 - smoothstep(0.0, uViewSize * 0.9, length(p));
    vec3 col = mix(uBackground, uLight, t * (0.35 + 0.65 * glow));
    gl_FragColor = vec4(col, 1.0);
  }
`;
