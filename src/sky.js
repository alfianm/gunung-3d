import * as THREE from 'three';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';

export function atmosUniforms(sunDir) {
  return {
    uSunDir: { value: sunDir.clone() },
    uSunI: { value: 22.0 },
    uAltBase: { value: 1800.0 },
    uHaze: { value: 2.0e-5 },
    uHazeH: { value: 700.0 },
    uHazeBase: { value: 1750.0 },
    uMS: { value: 0.35 },
    uClip: { value: 0 },
  };
}

const vert = /* glsl */`
varying vec3 vDir;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const frag = /* glsl */`
varying vec3 vDir;
uniform float uSunDisc;
uniform float uGroundEnv;
${NOISE_GLSL}
${ATMOS_GLSL}
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec3 rd = normalize(vDir);
  vec3 ro = cameraPosition;
  vec3 col;
  if (uGroundEnv > 0.5 && rd.y < 0.0) {
    // tanah generik untuk cahaya lingkungan dari bawah
    vec3 ts = sunTrans(uAltBase + 200.0);
    vec3 alb = vec3(0.08, 0.10, 0.06);
    col = alb / 3.14159 * (uSunI * ts * max(uSunDir.y, 0.0) * 0.6 + vec3(0.25, 0.35, 0.6) * uSunI * 0.05);
  } else {
    vec3 r = rd;
    r.y = max(r.y, 0.002);
    r = normalize(r);
    vec3 tr;
    float tM = rayTop(ro, r);
    col = scatterRay(ro, r, tM, tr, 28);
    // pantulan hangat dari lereng gunung yang terkena matahari, hanya untuk cahaya lingkungan
    if (uGroundEnv > 0.5) {
      vec3 ts = sunTrans(uAltBase + 1500.0);
      float band = smoothstep(0.32, 0.02, rd.y);
      float facing = 0.5 + 0.5 * dot(normalize(vec2(rd.x, rd.z) + 1e-5), -normalize(uSunDir.xz));
      col = mix(col, uSunI * ts * 0.06 * (0.4 + 0.6 * facing), band * 0.55);
    }
    float mu = dot(r, uSunDir);
    float disc = smoothstep(0.999985, 0.999992, mu);
    col += uSunDisc * disc * uSunI * 4000.0 * tr;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSky(atmos, { sunDisc = 1, groundEnv = 0, radius = 60000 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmos, uSunDisc: { value: sunDisc }, uGroundEnv: { value: groundEnv } },
    vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return mesh;
}

// versi JS dari sunTrans, untuk warna DirectionalLight
export function sunTransJS(alt, sunDir, haze = 1.2e-5, hazeH = 700, hazeBase = 1750) {
  const z = Math.acos(Math.min(1, Math.max(-1, sunDir.y))) * 180 / Math.PI;
  const m = 1 / (Math.max(sunDir.y, 0) + 0.50572 * Math.pow(Math.max(96.07995 - z, 0.01), -1.6364));
  const BR = [5.802e-6, 13.558e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6];
  const hz = haze * 1.11 * hazeH * Math.exp(-Math.max(alt - hazeBase, 0) / hazeH);
  return BR.map((b, i) => Math.exp(-(b * 8000 * Math.exp(-alt / 8000) + 4.44e-6 * 1200 * Math.exp(-alt / 1200) + hz + BO[i] * 15000) * m));
}
