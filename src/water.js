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
    varying vec4 vUv;
    varying vec3 vWPos;
    ${NOISE_GLSL}
    ${ATMOS_GLSL}
    ${HEIGHT_GLSL}
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec3 wp = vWPos;
      vec3 toCam = cameraPosition - wp;
      float dist = length(toCam);
      vec3 V = toCam / dist;
      float pix = dist * uPixAngle;
      // riak halus: gradien noise memanjang, beberapa skala, memudar per jarak
      vec2 g = vec2(0.0);
      float f = 0.035, A = 0.06;
      for (int i = 0; i < 6; i++) {
        float fade = 1.0 - smoothstep(0.15, 0.5, pix * f);
        vec3 p = vec3(wp.x * f, uTime * 0.15 * float(i + 1), wp.z * f * 1.8);
        vec4 n = noised3(p + float(i) * 4.1);
        g += n.yw * vec2(1.0, 1.8) * f * A * fade;
        f *= 2.3; A *= 0.6;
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
      // kerikil dan batu di dasar
      vec3 bq = vec3(bp.x, 0.0, bp.y);
      float st = fbm3(bq * 1.6, 3), st2 = vnoise3(bq * 6.0), cell = vnoise3(bq * 0.7);
      vec3 bedC = mix(vec3(0.24, 0.22, 0.18), vec3(0.42, 0.39, 0.33), smoothstep(-0.3, 0.5, st + 0.3 * st2));
      bedC *= 0.75 + 0.25 * smoothstep(-0.2, 0.4, cell);
      bedC = mix(bedC, vec3(0.10, 0.12, 0.06), smoothstep(0.2, 0.6, fbm3(bq * 0.35 + 9.0, 3)) * 0.6);
      vec3 ts = sunTrans(uAltBase);
      float sunVis = M.r;
      vec3 Esun = uSunI * ts * max(uSunDir.y, 0.0) * sunVis;
      vec3 Esky = uSunI * vec3(0.045, 0.065, 0.10);
      vec3 sigma = vec3(0.42, 0.075, 0.05);
      vec3 Tdown = exp(-sigma * depth);
      vec3 Tup = exp(-sigma * path);
      vec3 bedL = bedC / 3.14159 * (Esun + Esky) * Tdown * Tup;
      vec3 scat = vec3(0.012, 0.034, 0.036) * (Esun * 0.6 + Esky) * (1.0 - Tup);
      vec3 body = bedL + scat;
      vec3 col = mix(body, refl, fres);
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
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -520);
  const orig = water.onBeforeRender;
  const noclip = new URLSearchParams(location.search).has('noclip');
  water.onBeforeRender = (...a) => { atmos.uClip.value = noclip ? 0 : 1; orig(...a); atmos.uClip.value = 0; };
  return water;
}
