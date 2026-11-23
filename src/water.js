import * as THREE from 'three';
import { Reflector } from './mirror.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';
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
      // warna badan air: biru kehijauan glasial, lebih terang di dangkal
      vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
      float bed = M.a * 80.0 - 40.0;
      float depth = max(-bed, 0.0);
      vec3 ts = sunTrans(uAltBase);
      vec3 E = uSunI * ts * max(uSunDir.y, 0.0) + uSunI * vec3(0.06, 0.09, 0.14);
      vec3 deep = vec3(0.004, 0.028, 0.034) * E;
      vec3 shallow = vec3(0.05, 0.12, 0.10) * E;
      vec3 body = mix(shallow, deep, 1.0 - exp(-depth / 4.0));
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
