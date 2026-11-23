import * as THREE from 'three';
import { Reflector } from './mirror.js';
import { NOISE_GLSL, ATMOS_GLSL, HEIGHT_GLSL } from './glsl.js';
import { DOMAIN } from './world.js';

const WaterShader = {
  name: 'LakeShader',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWPos;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform sampler2D uMap;
    uniform vec4 uDomain;
    uniform float uTime;
    uniform float uPixAngle;
    uniform vec4 uRocks[16];
    uniform float uRockY[16];
    uniform int uRockN;
    varying vec4 vUv;
    varying vec3 vWPos;
    ${NOISE_GLSL}
    ${ATMOS_GLSL}
    ${HEIGHT_GLSL}
    #include <common>
    #include <logdepthbuf_pars_fragment>
    vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    // voronoi: x = jarak ke pusat terdekat, y = jarak ke tepi sel, z = id sel
    vec3 voronoi(vec2 p) {
      vec2 n = floor(p), f = fract(p);
      float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 r = g + hash22(n + g) - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; id = n + g; } else if (d < d2) d2 = d;
      }
      return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), hash22(id).x);
    }
    void main() {
      #include <logdepthbuf_fragment>
      vec3 wp = vWPos;
      vec3 toCam = cameraPosition - wp;
      float dist = length(toCam);
      vec3 V = toCam / dist;
      float pix = dist * uPixAngle;
      // riak halus: gradien noise memanjang, beberapa skala, memudar per jarak
      vec2 g = vec2(0.0);
      // tambal angin: sebagian permukaan tenang seperti cermin, sebagian beriak
      float wind = smoothstep(-0.1, 0.45, fbm3(vec3(wp.x * 0.004, 0.0, wp.z * 0.009), 3));
      float f = 0.035, A = 0.03 + 0.07 * wind;
      for (int i = 0; i < 6; i++) {
        float fade = 1.0 - smoothstep(0.15, 0.5, pix * f);
        vec3 p = vec3(wp.x * f, uTime * 0.15 * float(i + 1), wp.z * f * 1.8);
        vec4 n = noised3(p + float(i) * 4.1);
        g += n.yw * vec2(1.0, 1.8) * f * A * fade;
        f *= 2.3; A *= 0.6;
      }
      float contact = 0.0;
      for (int i = 0; i < 16; i++) {
        if (i >= uRockN) break;
        vec4 R = uRocks[i];
        float ry = uRockY[i];
        float yr = R.w / ry;
        if (R.w < 0.0 && R.w + ry > 0.0) {
          float d0 = R.z * sqrt(max(0.0, 1.0 - yr * yr));
          vec2 dv = wp.xz - R.xy;
          float gap = length(dv) - d0;
          if (gap > 0.0) {
            contact = max(contact, exp(-gap * 6.0));
          }
        }
      }
      vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
      float cosT = max(dot(N, V), 0.0);
      float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
      vec4 uv = vUv;
      uv.xy += N.xz * 0.5 * uv.w * 0.04;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      // dasar danau terlihat lewat air: kedalaman dari heightfield yang sama, refraksi sederhana
      vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
      float bed0 = gHeight(wp.xz, 8, 4);
      float depth = max(-bed0, 0.0);
      vec3 Rd = refract(-V, N, 1.0 / 1.333);
      float path = depth / max(-Rd.y, 0.05);
      vec2 bp = wp.xz + Rd.xz * path;
      float bed = gHeight(bp, 8, 4);
      depth = max(-bed, 0.0);
      path = depth / max(-Rd.y, 0.05);
      // batu besar yang terendam: dasar menjadi permukaan batu
      float rockHit = 0.0;
      for (int i = 0; i < 16; i++) {
        if (i >= uRockN) break;
        vec4 R = uRocks[i];
        float d = length(bp - R.xy) / (R.z * 0.8);
        if (d < 1.0) {
          float yt = R.w + uRockY[i] * sqrt(1.0 - d * d);
          if (yt > bed) { rockHit = max(rockHit, smoothstep(bed, bed + 0.25, yt)); bed = yt; }
        }
      }
      depth = max(-bed, 0.0);
      path = depth / max(-Rd.y, 0.05);
      // kerikil dan batu di dasar: voronoi dekat kamera, noise lebih jauh
      vec3 bq = vec3(bp.x, 0.0, bp.y);
      float st = fbm3(bq * 1.6, 3), cell = vnoise3(bq * 0.7);
      vec3 bedFar = mix(vec3(0.24, 0.22, 0.18), vec3(0.40, 0.37, 0.31), smoothstep(-0.3, 0.5, st));
      vec3 v1 = voronoi(bp * 7.0), v2 = voronoi(bp * 2.2 + 5.0);
      vec3 pc1 = mix(vec3(0.22, 0.21, 0.19), vec3(0.50, 0.47, 0.41), v1.z) * (0.75 + 0.25 * hash22(vec2(v1.z * 91.0)).x);
      vec3 pc2 = mix(vec3(0.25, 0.23, 0.20), vec3(0.44, 0.42, 0.38), v2.z);
      float big = smoothstep(0.35, 0.65, vnoise3(bq * 0.9 + 2.0) * 0.5 + 0.5);
      vec3 near = mix(pc1 * mix(0.55, 1.0, smoothstep(0.0, 0.1, v1.y)), pc2 * mix(0.8, 1.0, smoothstep(0.0, 0.05, v2.y)), big * 0.6);
      vec3 bedC = mix(near, bedFar, smoothstep(0.008, 0.025, pix));
      bedC *= 0.8 + 0.2 * smoothstep(-0.2, 0.4, cell);
      bedC = mix(bedC, vec3(0.10, 0.12, 0.06), smoothstep(0.25, 0.65, fbm3(bq * 0.35 + 9.0, 3)) * 0.5);
      bedC = mix(bedC, vec3(0.16, 0.17, 0.12), rockHit);
      vec3 ts = sunTrans(uAltBase);
      float sunVis = M.r;
      vec3 Esun = uSunI * ts * max(uSunDir.y, 0.0) * sunVis;
      vec3 Esky = uSunI * vec3(0.045, 0.065, 0.10);
      vec3 sigma = vec3(0.42, 0.075, 0.05);
      vec3 Tdown = exp(-sigma * depth);
      vec3 Tup = exp(-sigma * path);
      vec3 bedL = bedC / 3.14159 * (Esun + Esky) * Tdown * Tup;
      vec3 scat = vec3(0.004, 0.012, 0.013) * (Esun * 0.6 + Esky) * (1.0 - Tup);
      vec3 body = bedL + scat;
      vec3 col = mix(body, refl, fres);
      col *= 1.0 - 0.0 * contact;
      col = aerial(col, wp);
      #ifdef DEBUG_REFL
      col = texture2D(tDiffuse, gl_FragCoord.xy / vec2(textureSize(tDiffuse, 0))).rgb;
      #endif
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function makeWater(atmos, mapTex, w, h, pixAngle) {
  const geo = new THREE.PlaneGeometry(2100, 1600);
  const water = new Reflector(geo, {
    textureWidth: w, textureHeight: h, clipBias: 0.0, shader: WaterShader, multisample: 0,
  });
  Object.assign(water.material.uniforms, atmos, {
    uMap: { value: mapTex },
    uDomain: { value: new THREE.Vector4(DOMAIN.x0, DOMAIN.z0, DOMAIN.size, DOMAIN.size) },
    uTime: { value: 0 },
    uPixAngle: { value: pixAngle },
  });
  if (new URLSearchParams(location.search).has('dbgrefl')) { water.material.defines.DEBUG_REFL = 1; }
  water.material.uniforms.uRocks = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
  water.material.uniforms.uRockY = { value: new Array(16).fill(1) };
  water.material.uniforms.uRockN = { value: 0 };
  water.setRocks = (list) => {
    list.slice(0, 16).forEach((r, i) => { water.material.uniforms.uRocks.value[i].set(r.x, r.z, r.r, r.cy); water.material.uniforms.uRockY.value[i] = r.ry; });
    water.material.uniforms.uRockN.value = Math.min(16, list.length);
  };
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -520);
  const orig = water.onBeforeRender;
  const noclip = new URLSearchParams(location.search).has('noclip');
  water.onBeforeRender = (...a) => { atmos.uClip.value = noclip ? 0 : 1; orig(...a); atmos.uClip.value = 0; };
  return water;
}
