import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise, hash01 } from './noise.js';
import { height } from './world.js';
import { WORLDPOS_VERT, patchSunAndFog } from './terrain.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';
import { DOMAIN } from './world.js';

// Batu besar prosedural: icosphere yang dideformasi noise, dipipihkan, sisi patahan dipotong.
function boulderGeo(seed, detail = 5) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const cuts = [];
  for (let k = 0; k < 9; k++) {
    const n = new THREE.Vector3(hash01(seed, k, 1) - 0.5, hash01(seed, k, 2) - 0.25, hash01(seed, k, 3) - 0.5).normalize();
    cuts.push([n, 0.45 + 0.35 * hash01(seed, k, 4)]);
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s = seed * 3.7;
    let r = 1 + 0.28 * fbm(v.x * 1.3 + s, v.z * 1.3 + v.y * 0.7, 4, seed) + 0.06 * noise(v.x * 6 + s, v.y * 6 + v.z * 6, seed + 5);
    v.multiplyScalar(r);
    for (const [n, d] of cuts) { const t = v.dot(n); if (t > d) v.addScaledVector(n, -(t - d) * 0.95); }
    // retakan
    const cr = Math.abs(noise(v.x * 3 + s, v.y * 3 - v.z * 2, seed + 9));
    if (cr < 0.05) v.multiplyScalar(1 - (0.05 - cr) * 0.6);
    v.y *= 0.62;
    if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return toCreasedNormals(g, 0.6);
}

export function makeRocks(cam, atmos, mapTex) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.FrontSide });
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
        float tSun, tAO; vec3 tN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uClip > 0.5 && vWPos.y < 0.0) discard;
        {
          vec3 wp = vWPos;
          vec3 Ng = normalize(vWNorm);
          vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
          tSun = M.r;
          float n1 = fbm3(wp * 0.9, 4), n2 = fbm3(wp * 4.0, 3), n3 = vnoise3(wp * 18.0);
          vec3 c = mix(vec3(0.24, 0.225, 0.20), vec3(0.40, 0.37, 0.32), smoothstep(-0.4, 0.5, n1));
          c *= 0.85 + 0.2 * n2 + 0.08 * n3;
          // lumut dan lumut kerak di permukaan yang menghadap ke atas
          float moss = smoothstep(0.55, 0.85, Ng.y + 0.25 * n1) * smoothstep(-0.1, 0.3, fbm3(wp * 1.7, 3));
          c = mix(c, vec3(0.13, 0.15, 0.06) * (0.8 + 0.4 * n2), moss * 0.75);
          float lichen = smoothstep(0.35, 0.6, fbm3(wp * 3.1 + 4.0, 3));
          c = mix(c, vec3(0.42, 0.41, 0.34), lichen * 0.35 * (1.0 - moss));
          // garis basah dekat muka air
          float wet = 1.0 - smoothstep(0.0, 0.25 + 0.1 * n2, wp.y);
          c *= 1.0 - 0.45 * wet;
          diffuseColor.rgb = c;
          vec3 grad = vec3(0.0);
          float f = 2.0, A = 0.11;
          for (int i = 0; i < 5; i++) { grad += noised3(wp * f + float(i) * 3.1).yzw * f * A; f *= 2.6; A /= 2.8; }
          tN = normalize(Ng - (grad - dot(grad, Ng) * Ng));
          tAO = 0.55 + 0.45 * smoothstep(-0.2, 0.6, Ng.y);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.9;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= 0.15 * tAO;');
    patchSunAndFog(shader, 'tSun');
  };
  const group = new THREE.Group();
  const geos = [0, 1, 2, 3, 4].map((s) => boulderGeo(s + 11));
  // susunan latar depan kiri bawah, ditambah kerikil yang menyembul
  const layout = [
    [-4.2, -9.5, 2.6, 0], [-7.8, -12.5, 3.4, 1], [-2.1, -14.5, 1.3, 2], [-10.5, -18, 2.2, 3],
    [-5.6, -6.8, 1.1, 4], [-1.0, -8.2, 0.55, 2], [-3.0, -7.4, 0.45, 1], [-8.5, -8.6, 0.8, 0],
    [3.5, -16, 0.7, 3], [-12.8, -13.5, 1.6, 4], [-6.6, -15.8, 0.9, 1],
  ];
  for (const [dx, dz, s, gi] of layout) {
    const x = cam.x + dx, z = cam.z + dz;
    const m = new THREE.Mesh(geos[gi], mat);
    const bed = height(x, z);
    m.position.set(x, bed + s * 0.62 * 0.25 + Math.max(0, -bed) * 0.0, z);
    // pastikan batu besar menyembul dari air
    m.position.y = Math.max(m.position.y, -s * 0.25);
    m.scale.set(s * (1 + 0.3 * hash01(gi, dx * 10, 7)), s * (0.9 + 0.5 * hash01(gi, dz * 10, 8)), s);
    m.rotation.y = hash01(dx * 7, dz * 7, 9) * 6.28;
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
