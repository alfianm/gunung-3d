import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise, hash01 } from './noise.js';
import { height } from './world.js';
import { WORLDPOS_VERT, patchSunAndFog } from './terrain.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';
import { DOMAIN } from './world.js';

// Batu besar prosedural: icosphere yang dideformasi noise, dipipihkan, sisi patahan dipotong.
function boulderGeo(seed, detail = 5) {
  const g = new THREE.IcosahedronGeometry(1, 6);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const cuts = [];
  for (let k = 0; k < 11; k++) {
    const n = new THREE.Vector3(hash01(seed, k, 1) - 0.5, (hash01(seed, k, 2) - 0.15) * 1.2, hash01(seed, k, 3) - 0.5).normalize();
    cuts.push([n, 0.36 + 0.3 * hash01(seed, k, 4)]);
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s = seed * 3.7;
    let r = 1 + 0.16 * fbm(v.x * 1.3 + s, v.z * 1.3 + v.y * 0.7, 4, seed) + 0.03 * noise(v.x * 7 + s, v.y * 7 + v.z * 7, seed + 5);
    const rg = 1 - Math.abs(noise(v.x * 3.3 + s, v.y * 3.1 + v.z * 2.7, seed + 6));
    r += 0.05 * rg * rg - 0.025 + 0.015 * noise(v.x * 16 + s, v.z * 16 - v.y * 9, seed + 7);
    v.multiplyScalar(r);
    for (const [n, d] of cuts) { const t = v.dot(n); if (t > d) v.addScaledVector(n, -(t - d) * 0.7); }
    // retakan
    const cr = Math.abs(noise(v.x * 3 + s, v.y * 3 - v.z * 2, seed + 9));
    if (cr < 0.05) v.multiplyScalar(1 - (0.05 - cr) * 0.6);
    v.y *= 0.78;
    if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return toCreasedNormals(g, 0.5);
}

export function makeRocks(cam, atmos, mapTex, pixAngle) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.FrontSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmos, {
      uMap: { value: mapTex },
      uDomain: { value: new THREE.Vector4(DOMAIN.x0, DOMAIN.z0, DOMAIN.size, DOMAIN.size) },
      uPixAngle: { value: pixAngle },
    });
    WORLDPOS_VERT(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWNorm;
        uniform sampler2D uMap; uniform vec4 uDomain;
        ${NOISE_GLSL}
        ${ATMOS_GLSL}
        float tSun, tAO, tRoughR; vec3 tN;
        uniform float uPixAngle;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uClip > 0.5 && vWPos.y < 0.0) discard;
        {
          vec3 wp = vWPos;
          vec3 Ng = normalize(vWNorm);
          float pix = length(wp - cameraPosition) * uPixAngle;
          vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
          tSun = M.r;
          float n1 = fbm3(wp * 0.7, 4), n2 = fbm3(wp * 3.0, 3);
          // granit: abu-abu dengan bintik mika gelap dan kuarsa terang
          vec3 c = mix(vec3(0.27, 0.265, 0.26), vec3(0.37, 0.355, 0.33), smoothstep(-0.4, 0.5, n1));
          c *= 0.9 + 0.12 * n2;
          float spk = 1.0 - smoothstep(0.01, 0.025, pix);
          float s1 = hash13(floor(wp * 45.0)), s2 = hash13(floor(wp * 60.0) + 7.0);
          c *= mix(1.0, 0.75, step(0.9, s1) * spk);
          c = mix(c, vec3(0.55, 0.54, 0.51), step(0.93, s2) * spk * 0.45);
          // retakan
          float cr = abs(vnoise3(wp * vec3(1.1, 1.9, 1.1) + 3.0));
          float crack = (1.0 - smoothstep(0.0, 0.012 + pix * 0.8, cr)) * smoothstep(0.15, 0.35, vnoise3(wp * 0.6 + 8.0));
          c *= 1.0 - 0.0 * crack;
          // lumut di permukaan atas, lumut kerak bertepi tegas
          float moss = smoothstep(0.6, 0.88, Ng.y + 0.25 * n1) * smoothstep(0.0, 0.35, fbm3(wp * 1.7, 3));
          c = mix(c, vec3(0.11, 0.13, 0.05) * (0.8 + 0.4 * n2), moss * 0.7);
          float lA = fbm3(wp * 2.6 + 4.0, 4), lB = fbm3(wp * 3.3 + 9.0, 4);
          c = mix(c, vec3(0.50, 0.51, 0.44), smoothstep(0.30, 0.34, lA) * 0.55 * (1.0 - moss));
          c = mix(c, vec3(0.50, 0.44, 0.20), smoothstep(0.36, 0.40, lB) * 0.45 * (1.0 - moss));
          // pita basah di atas muka air
          float wet = 1.0 - smoothstep(0.02, 0.14 + 0.08 * n2, wp.y);
          c *= 1.0 - 0.5 * wet;
          // ganggang gelap di bagian bawah yang sering terendam
          c = mix(c, vec3(0.09, 0.10, 0.07), (1.0 - smoothstep(0.0, 0.35, wp.y)) * 0.45);
          c *= 0.88 + 0.2 * smoothstep(-0.3, 0.9, Ng.y);
          tRoughR = mix(0.88, 0.32, wet);
          diffuseColor.rgb = c;
          vec3 grad = vec3(0.0);
          float f = 2.0, A = 0.06;
          for (int i = 0; i < 5; i++) { float fade = 1.0 - smoothstep(0.2, 0.5, pix * f); grad += noised3(wp * f + float(i) * 3.1).yzw * f * A * fade; f *= 2.6; A /= 2.6; }
          grad += normalize(vec3(1.0, 0.5, 0.7)) * crack * 0.0;
          tN = normalize(Ng - (grad - dot(grad, Ng) * Ng));
          tAO = (0.6 + 0.4 * smoothstep(-0.3, 0.8, Ng.y));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRoughR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= mix(0.15, 1.0, 1.0 - tRoughR) * tAO;');
    patchSunAndFog(shader, 'tSun');
  };
  const group = new THREE.Group();
  const list = [];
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
    list.push({ x, z, r: 0.5 * (m.scale.x + m.scale.z), cy: m.position.y, ry: m.scale.y * 0.78 });
  }
  return { group, list };
}
