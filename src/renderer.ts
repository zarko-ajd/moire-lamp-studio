import * as THREE from "three";
import { fragmentShader, vertexShader } from "./shader";
import { PATTERN_INDEX, type Design, type Layer } from "./state";

// Three.js is more than a single quad needs today; it's here because the 3D lamp
// preview (two cylindrical shells + a light) will share this renderer.

export class MoireRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    const layerUniforms = (n: string) => ({
      [`u${n}Type`]: { value: 0 },
      [`u${n}Pitch`]: { value: 4 },
      [`u${n}Width`]: { value: 2 },
      [`u${n}Angle`]: { value: 0 },
      [`u${n}Offset`]: { value: new THREE.Vector2() },
      [`u${n}Count`]: { value: 3 },
      [`u${n}Opacity`]: { value: 1 },
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uResolution: { value: new THREE.Vector2(1, 1) },
        uViewSize: { value: 160 },
        uLight: { value: new THREE.Color() },
        uBackground: { value: new THREE.Color() },
        uView: { value: 0 },
        ...layerUniforms("A"),
        ...layerUniforms("B"),
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));

    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  get canvas() { return this.renderer.domElement; }

  private resize() {
    const el = this.renderer.domElement.parentElement!;
    const w = el.clientWidth, h = el.clientHeight;
    this.renderer.setSize(w, h, false);
    const pr = this.renderer.getPixelRatio();
    (this.material.uniforms.uResolution.value as THREE.Vector2).set(w * pr, h * pr);
  }

  private setLayer(n: "A" | "B", l: Layer, angleDeg: number) {
    const u = this.material.uniforms;
    u[`u${n}Type`].value = PATTERN_INDEX[l.type];
    u[`u${n}Pitch`].value = l.pitch;
    u[`u${n}Width`].value = Math.min(l.width, l.pitch);
    u[`u${n}Angle`].value = THREE.MathUtils.degToRad(angleDeg);
    (u[`u${n}Offset`].value as THREE.Vector2).set(l.offsetX, l.offsetY);
    u[`u${n}Count`].value = l.count;
    u[`u${n}Opacity`].value = l.opacity;
  }

  /** angles: current animated angles (deg) for A and B */
  render(d: Design, angles: { a: number; b: number }) {
    const u = this.material.uniforms;
    u.uViewSize.value = d.viewSize;
    (u.uLight.value as THREE.Color).set(d.light);
    (u.uBackground.value as THREE.Color).set(d.background);
    u.uView.value = d.view === "a" ? 1 : d.view === "b" ? 2 : 0;
    this.setLayer("A", d.a, angles.a);
    this.setLayer("B", d.b, angles.b);
    this.renderer.render(this.scene, this.camera);
  }
}
