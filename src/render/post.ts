/** Final pass: converts linear light to sRGB, then dithers it down to a reduced palette for the retro look. */
import * as THREE from 'three';
import type { Style } from '../registry.ts';

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAGMENT = `uniform sampler2D tex; uniform float levels; uniform float amount; varying vec2 vUv;
  float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  void main(){ vec3 c = clamp(texture2D(tex, vUv).rgb, 0.0, 1.0);
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    c = floor(c * levels + 0.5 + (bayer4(gl_FragCoord.xy) - 0.47) * amount) / levels;
    gl_FragColor = vec4(c, 1.0); }`;

export class PostPass {
  /** Draw the scene into this, then call `render`. */
  readonly target: THREE.WebGLRenderTarget;
  readonly #camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly #quad: THREE.Mesh;

  constructor(width: number, height: number, style: Style) {
    this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
    const material = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: this.target.texture },
        levels: { value: style.levels },
        amount: { value: style.dither },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.#quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.#quad.frustumCulled = false;
  }

  render(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(null);
    renderer.render(this.#quad, this.#camera);
  }
}
