import * as THREE from 'three';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';

export function atmosUniforms(sunDir) {
  return {
    uSunDir: { value: sunDir.clone() },
    uSunI: { value: 22.0 },
    uAltBase: { value: 1800.0 },
    uHaze: { value: 3.4e-5 },
    uHazeH: { value: 1100.0 },
    uHazeBase: { value: 1750.0 },
    uMS: { value: 0.16 },
    uMie: { value: 2.6e-5 },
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
uniform float uClouds;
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
      col = mix(col, uSunI * ts * 0.06 * (0.4 + 0.6 * facing), band * 0.12);
    }
    float mu = dot(r, uSunDir);
    float disc = smoothstep(0.999985, 0.999992, mu);
    col += uSunDisc * disc * uSunI * 4000.0 * tr;
    // awan tinggi: cirrus memanjang searah angin + altocumulus tipis, diterangi matahari rendah
    if (uClouds > 0.0) {
      float hC = 5600.0;
      float tC = (hC - ro.y) / max(r.y, 1e-3);
      if (tC < 140000.0) {
        vec2 pc = ro.xz + r.xz * tC;
        vec2 wd = normalize(vec2(0.85, -0.52));
        vec2 qc = vec2(dot(pc, wd), dot(pc, vec2(-wd.y, wd.x)));
        float streak = fbm3(vec3(qc.x / 14000.0, qc.y / 2600.0, 0.3), 6);
        float puff = fbm3(vec3(pc / 1700.0, 2.0), 5);
        float big = fbm3(vec3(pc / 30000.0, 5.0), 3);
        float cov = smoothstep(0.18, 0.6, streak + 0.3 * puff + 0.45 * big - 0.22) * uClouds;
        cov *= smoothstep(0.0, 0.25, puff * 0.5 + 0.5 - 0.25 + 0.3 * streak);
        float alpha = (1.0 - exp(-cov * 1.6)) * smoothstep(140000.0, 40000.0, tC);
        vec3 tsC = sunTrans(uAltBase + 1800.0);
        float ph = 0.08 + 0.9 * phaseM(mu, 0.55);
        float thick = smoothstep(0.2, 0.9, cov);
        // volume semu: bandingkan kerapatan ke arah matahari; tepi yang menghadap matahari lebih terang
        vec2 sdir = normalize(uSunDir.xz) * 900.0;
        vec2 ps = pc + sdir;
        vec2 qs = vec2(dot(ps, wd), dot(ps, vec2(-wd.y, wd.x)));
        float covS = smoothstep(0.06, 0.5, fbm3(vec3(qs.x / 14000.0, qs.y / 2600.0, 0.3), 6) + 0.35 * fbm3(vec3(ps / 1700.0, 2.0), 5) + 0.45 * big - 0.16);
        float selfSh = exp(-covS * 1.8);
        float edge = smoothstep(0.5, 0.0, cov) * 0.6;
        vec3 Lc = 0.6 * uSunI * tsC * ph * (0.45 + 0.9 * selfSh + edge) * (1.0 - 0.35 * thick) + uSunI * vec3(0.006, 0.009, 0.016) * (1.0 - 0.4 * thick);
        vec3 trC;
        vec3 insC = scatterRay(ro, r, tC, trC, 10);
        col = mix(col, insC + trC * Lc, alpha);
      }
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSky(atmos, { sunDisc = 1, groundEnv = 0, radius = 60000 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmos, uSunDisc: { value: sunDisc }, uGroundEnv: { value: groundEnv }, uClouds: { value: 1.0 } },
    vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return mesh;
}

// versi JS dari sunTrans, untuk warna DirectionalLight
export function sunTransJS(alt, sunDir, haze = 3.4e-5, hazeH = 1100, hazeBase = 1750) {
  const z = Math.acos(Math.min(1, Math.max(-1, sunDir.y))) * 180 / Math.PI;
  const m = 1 / (Math.max(sunDir.y, 0) + 0.50572 * Math.pow(Math.max(96.07995 - z, 0.01), -1.6364));
  const BR = [5.802e-6, 13.558e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6], BME = 2.6e-5 * 1.11;
  const hz = haze * 1.11 * hazeH * Math.exp(-Math.max(alt - hazeBase, 0) / hazeH);
  return BR.map((b, i) => Math.exp(-(b * 8000 * Math.exp(-alt / 8000) + BME * 1200 * Math.exp(-alt / 1200) + hz + BO[i] * 15000) * m));
}
