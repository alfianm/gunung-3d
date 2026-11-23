import * as THREE from 'three';
import { hash01, fbm } from './noise.js';
import { height } from './world.js';
import { WORLDPOS_VERT, patchSunAndFog } from './terrain.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';
import { DOMAIN } from './world.js';

// Satu rumpun rumput: beberapa helai segitiga melengkung, warna gelap di pangkal dan terang di ujung.
function tuftGeo(blades = 9) {
  const P = [], C = [], I = [];
  for (let b = 0; b < blades; b++) {
    const a = hash01(b, 1, 31) * 6.283, r = 0.06 * hash01(b, 2, 31);
    const h = 0.55 + 0.6 * hash01(b, 3, 31), w = 0.018 + 0.012 * hash01(b, 4, 31);
    const lean = 0.15 + 0.35 * hash01(b, 5, 31), la = hash01(b, 6, 31) * 6.283;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    const px = -Math.sin(la), pz = Math.cos(la);
    const base = P.length / 3;
    const segs = 3;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, ww = w * (1 - t * 0.9);
      const ox = bx + Math.cos(la) * lean * h * t * t, oz = bz + Math.sin(la) * lean * h * t * t, oy = h * t;
      P.push(ox - px * ww, oy, oz - pz * ww, ox + px * ww, oy, oz + pz * ww);
      const sh = 0.35 + 0.65 * t;
      C.push(sh, sh, sh, sh, sh, sh);
    }
    for (let k = 0; k < segs; k++) { const v = base + k * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  // normal condong ke atas supaya helai tipis tidak gelap saat dilihat dari samping
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) { n.setXYZ(i, n.getX(i) * 0.4, 0.9, n.getZ(i) * 0.4); }
  return g;
}

// end: posisi akhir kamera untuk adegan yang bergerak; rumput disebar di sepanjang lintasan
export function makeGrass(cam, yaw, span, atmos, mapTex, { radius = 70, count = 90000, end = null } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmos, {
      uMap: { value: mapTex },
      uDomain: { value: new THREE.Vector4(DOMAIN.x0, DOMAIN.z0, DOMAIN.size, DOMAIN.size) },
    });
    WORLDPOS_VERT(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWNorm;
        uniform sampler2D uMap; uniform vec4 uDomain;
        ${NOISE_GLSL}
        ${ATMOS_GLSL}
        float tSun;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uClip > 0.5 && vWPos.y < 0.0) discard;
        tSun = texture2D(uMap, (vWPos.xz - uDomain.xy) / uDomain.zw).r;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 0.2;');
    patchSunAndFog(shader, 'tSun');
  };
  const geo = tuftGeo();
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const col = new THREE.Color();
  let n = 0;
  for (let i = 0; n < count && i < count * 4; i++) {
    // jarak berdistribusi kuadrat: rapat di dekat kamera
    const u = hash01(i, 7, 41), a = yaw + (hash01(i, 8, 41) - 0.5) * span;
    const r = 0.8 + radius * u * u;
    const tp = end ? hash01(i, 15, 41) : 0;
    const bx = cam.x + (end ? (end.x - cam.x) * tp : 0), bz = cam.z + (end ? (end.z - cam.z) * tp : 0);
    const x = bx + Math.sin(a) * r, z = bz - Math.cos(a) * r;
    const patch = fbm(x / 9, z / 9, 3, 88);
    if (hash01(i, 9, 41) > 0.55 + patch) continue;
    const y = height(x, z);
    if (y < 0.5) continue;
    e.set((hash01(i, 10, 41) - 0.5) * 0.3, hash01(i, 11, 41) * 6.283, (hash01(i, 12, 41) - 0.5) * 0.3);
    q.setFromEuler(e);
    const sc = (0.25 + 0.35 * hash01(i, 13, 41)) * (0.8 + 0.6 * (patch + 0.3));
    m4.compose(v.set(x, y - 0.02, z), q, s.set(sc * 1.3, sc, sc * 1.3));
    mesh.setMatrixAt(n, m4);
    const k = hash01(i, 14, 41), dry = Math.max(0, Math.min(1, 0.5 + 1.5 * fbm(x / 23, z / 23, 2, 89)));
    col.setRGB(0.20 + 0.20 * dry + 0.05 * k, 0.27 + 0.08 * dry + 0.06 * k, 0.07 + 0.03 * k);
    mesh.setColorAt(n, col);
    n++;
  }
  mesh.count = n;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
