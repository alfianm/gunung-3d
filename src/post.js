import * as THREE from 'three';

// Akumulasi sub-frame: setiap sub-frame dirender HDR dengan jitter sub-piksel,
// di-tonemap, lalu dijumlahkan berbobot. Hasil akhir dikodekan ke sRGB.

const quadVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const tileVert = /* glsl */`varying vec2 vUv; uniform vec4 uTile; void main(){ vUv = uv; vec2 p = uTile.xy + uv * uTile.zw; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const tonemapFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tHDR;
uniform sampler2D tPrev;
uniform vec4 uTile;
uniform float uExposure;
uniform float uWeight;
uniform float uPrevW;
vec3 aces(vec3 x) {
  const mat3 ACESIn = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 ACESOut = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = ACESIn * x;
  vec3 a = x * (x + 0.0245786) - 0.000090537;
  vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
  return clamp(ACESOut * (a / b), 0.0, 1.0);
}
void main() {
  vec3 c = texture2D(tHDR, vUv).rgb * uExposure;
  gl_FragColor = vec4(texture2D(tPrev, uTile.xy + vUv * uTile.zw).rgb * uPrevW + aces(c) * uWeight, 1.0);
}`;

const finalFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tAcc;
uniform float uSat;
uniform float uVignette;
uniform float uLift;
uniform vec3 uWB;
float lin2srgb(float c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * pow(c, 1.0 / 2.4) - 0.055; }
void main() {
  vec3 c = texture2D(tAcc, vUv).rgb;
  float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= 1.0 + uLift * exp(-l0 * 20.0);
  c *= uWB;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uSat), 0.0);
  vec2 d = vUv - 0.5;
  c *= 1.0 - uVignette * dot(d, d) * 1.6;
  gl_FragColor = vec4(lin2srgb(c.r), lin2srgb(c.g), lin2srgb(c.b), 1.0);
}`;

export class Accumulator {
  constructor(renderer, w, h, tiles = 1, reflector = null, reflScale = 1) {
    this.r = renderer; this.w = w; this.h = h; this.tiles = tiles; this.reflector = reflector;
    this.tw = Math.ceil(w / tiles); this.th = Math.ceil(h / tiles);
    const opt = { type: THREE.HalfFloatType, depthBuffer: true, colorSpace: THREE.LinearSRGBColorSpace };
    this.hdr = new THREE.WebGLRenderTarget(this.tw, this.th, { ...opt, samples: 0 });
    if (reflector) reflector.getRenderTarget().setSize(Math.ceil(this.tw * reflScale), Math.ceil(this.th * reflScale));
    this.accA = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
    this.accB = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);
    this.tmMat = new THREE.ShaderMaterial({
      uniforms: { tHDR: { value: this.hdr.texture }, tPrev: { value: null }, uTile: { value: new THREE.Vector4(0, 0, 1, 1) }, uExposure: { value: 1 }, uWeight: { value: 1 }, uPrevW: { value: 1 } },
      vertexShader: tileVert, fragmentShader: tonemapFrag, depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      uniforms: { tAcc: { value: null }, uSat: { value: 1.0 }, uVignette: { value: 0.25 }, uLift: { value: 2.4 }, uWB: { value: new THREE.Vector3(1.02, 1.0, 0.97) } },
      vertexShader: quadVert, fragmentShader: finalFrag, depthTest: false, depthWrite: false,
    });
    this.tmScene = new THREE.Scene(); this.tmScene.add(new THREE.Mesh(geo, this.tmMat));
    this.finalScene = new THREE.Scene(); this.finalScene.add(new THREE.Mesh(geo, this.finalMat));
  }
  clear() {
    this.r.setClearColor(0x000000, 0);
    for (const t of [this.accA, this.accB]) { this.r.setRenderTarget(t); this.r.clear(true, false, false); }
  }
  // jx, jy jitter sub-piksel dalam piksel; weight = 1/N. Satu sampel = semua ubin, lalu swap.
  async addSample(scene, camera, jx, jy, weight, between) {
    const { w, h, tw, th, tiles } = this;
    this.tmMat.uniforms.uWeight.value = weight;
    this.tmMat.uniforms.tPrev.value = this.accA.texture;
    for (let ty = 0; ty < tiles; ty++) for (let tx = 0; tx < tiles; tx++) {
      const x0 = tx * tw, y0 = ty * th;
      // setViewOffset: y dari atas
      camera.setViewOffset(w, h, x0 + jx, y0 + jy, tw, th);
      this.r.setRenderTarget(this.hdr);
      this.r.clear();
      this.r.render(scene, camera);
      camera.clearViewOffset();
      // uTile dalam UV (y dari bawah)
      this.tmMat.uniforms.uTile.value.set(x0 / w, 1 - (y0 + th) / h, tw / w, th / h);
      this.r.setRenderTarget(this.accB);
      this.r.autoClear = false;
      this.r.render(this.tmScene, this.cam);
      this.r.autoClear = true;
      if (between) await between();
    }
    [this.accA, this.accB] = [this.accB, this.accA];
  }
  present() {
    if (!this.finalMat.uniforms.tAcc.value || this.finalMat.uniforms.tAcc.value === this.accB.texture) this.finalMat.uniforms.tAcc.value = this.accA.texture;
    this.r.setRenderTarget(null);
    this.r.render(this.finalScene, this.cam);
  }
}

// barisan Halton untuk jitter
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
