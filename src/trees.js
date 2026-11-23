import * as THREE from 'three';
import { hash01 } from './noise.js';
import { WORLDPOS_VERT, patchSunAndFog } from './terrain.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';
import { DOMAIN } from './world.js';

// Cemara prosedural setinggi 1 satuan (diskalakan per instance).
// Lapisan "rok" cabang dengan tepi bergerigi yang melengkung turun, warna verteks gelap di dalam.
function conifer(seed, { layers, spikes, slim, droop, lod }) {
  const P = [], C = [], Nn = [], I = [];
  const push = (x, y, z, shade, nx, ny, nz) => { P.push(x, y, z); C.push(shade, shade, shade); Nn.push(nx, ny, nz); return P.length / 3 - 1; };
  const rnd = (k) => hash01(seed, k, 77);
  // batang
  const tr = 0.012, tseg = lod ? 4 : 6;
  for (let i = 0; i < tseg; i++) {
    const a0 = i / tseg * 6.283, a1 = (i + 1) / tseg * 6.283;
    const v0 = push(Math.cos(a0) * tr, 0, Math.sin(a0) * tr, 0.18, Math.cos(a0), 0, Math.sin(a0));
    const v1 = push(Math.cos(a1) * tr, 0, Math.sin(a1) * tr, 0.18, Math.cos(a1), 0, Math.sin(a1));
    const v2 = push(Math.cos(a1) * tr * 0.6, 0.35, Math.sin(a1) * tr * 0.6, 0.22, Math.cos(a1), 0, Math.sin(a1));
    const v3 = push(Math.cos(a0) * tr * 0.6, 0.35, Math.sin(a0) * tr * 0.6, 0.22, Math.cos(a0), 0, Math.sin(a0));
    I.push(v0, v2, v1, v0, v3, v2);
  }
  const base = 0.08 + 0.06 * rnd(1);
  for (let l = 0; l < layers; l++) {
    const t = l / layers;
    const y0 = base + (1 - base) * Math.pow(t, 0.92);
    const y1 = base + (1 - base) * Math.pow((l + 1.6) / layers, 0.92);
    const R = slim * Math.pow(1 - t, 0.95) * (0.85 + 0.3 * rnd(10 + l)) + 0.015;
    const top = push(0, Math.min(1, y1), 0, 0.55, 0, 1, 0);
    const ring = [];
    const off = rnd(30 + l) * 6.283;
    for (let s = 0; s < spikes; s++) {
      const a = off + s / spikes * 6.283;
      const tip = s % 2 === 0;
      const rr = R * (tip ? 1 : 0.62) * (0.8 + 0.4 * rnd(100 + l * 31 + s));
      const yy = y0 - (tip ? droop * R : droop * R * 0.4);
      const ca = Math.cos(a), sa = Math.sin(a);
      const shade = (tip ? 1.0 : 0.55) * (0.5 + 0.5 * y0);
      ring.push(push(ca * rr, yy, sa * rr, shade, ca * 0.75, 0.66, sa * 0.75));
    }
    // sisi bawah (gelap) supaya rok punya ketebalan
    const under = push(0, y0 + 0.02, 0, 0.12, 0, -1, 0);
    for (let s = 0; s < spikes; s++) {
      const a = ring[s], b = ring[(s + 1) % spikes];
      I.push(top, b, a);
      I.push(under, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  g.setIndex(I);
  return g;
}

const SPECIES = [
  { layers: 15, spikes: 12, slim: 0.25, droop: 0.55 },
  { layers: 12, spikes: 10, slim: 0.30, droop: 0.45 },
  { layers: 18, spikes: 12, slim: 0.19, droop: 0.65 },
  { layers: 10, spikes: 9, slim: 0.33, droop: 0.35 },
];
const SPECIES_FAR = SPECIES.map((s) => ({ layers: Math.max(4, Math.round(s.layers / 3)), spikes: 6, slim: s.slim * 1.05, droop: s.droop * 0.6, lod: 1 }));

export function makeTrees(list, atmos, mapTex, pixAngle) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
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
        {
          vec4 M = texture2D(uMap, (vWPos.xz - uDomain.xy) / uDomain.zw);
          tSun = M.r;
          float n = vnoise3(vWPos * 1.7);
          float perTree = vnoise3(vWPos * vec3(0.11, 0.0, 0.11) + 3.0);
          diffuseColor.rgb *= (0.85 + 0.3 * n) * (0.7 + 0.6 * smoothstep(-0.6, 0.6, perTree));
        }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 0.1;');
    patchSunAndFog(shader, 'tSun');
  };
  const near = SPECIES.map((s, i) => conifer(i + 1, s));
  const far = SPECIES_FAR.map((s, i) => conifer(i + 1, s));
  const buckets = new Map();
  for (const t of list) {
    const key = (t.r < 900 ? 'n' : 'f') + t.variant;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(t);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  for (const [key, arr] of buckets) {
    const geo = (key[0] === 'n' ? near : far)[+key[1]];
    const mesh = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((t, i) => {
      e.set((hash01(i, 3, 5) - 0.5) * 0.06, t.rot, (hash01(i, 4, 5) - 0.5) * 0.06);
      q.setFromEuler(e);
      const w = 0.85 + 0.35 * hash01(i, 6, 5);
      m4.compose(v.set(t.x, t.y, t.z), q, sc.set(t.s * w, t.s, t.s * w));
      mesh.setMatrixAt(i, m4);
      const k = t.tint;
      const sp = hash01(i, 9, 5);
      if (sp < 0.07) col.setRGB(0.11 + 0.03 * k, 0.12 + 0.03 * k, 0.04);
      else if (sp < 0.10) col.setRGB(0.12, 0.115, 0.10);
      else col.setRGB(0.06 + 0.045 * k, 0.12 + 0.05 * k, 0.05 + 0.012 * (1 - k));
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = key[0] === 'n';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}
