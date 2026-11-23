import * as THREE from 'three';
import { height, DOMAIN } from './world.js';
import { NOISE_GLSL, ATMOS_GLSL } from './glsl.js';

// Grid baji berpusat di kamera: sudut tetap, radius tumbuh eksponensial.
// Kerapatan segitiga kira-kira konstan di ruang layar, dari 0,5 m sampai cakrawala.
export function buildTerrainGeometry(cam, { yaw, span, nAng, nRad, rMin = 0.6, rMax = 26000 }) {
  const full = span >= Math.PI * 2 - 1e-3;
  const cols = full ? nAng : nAng + 1;
  const rows = nRad + 1;
  const pos = new Float32Array(cols * rows * 3);
  let k = 0;
  for (let j = 0; j < rows; j++) {
    const r = j === 0 ? 0.05 : rMin * Math.pow(rMax / rMin, (j - 1) / (nRad - 1));
    for (let i = 0; i < cols; i++) {
      const a = yaw - span / 2 + span * i / nAng;
      const x = cam.x + Math.sin(a) * r, z = cam.z - Math.cos(a) * r;
      pos[k++] = x; pos[k++] = height(x, z); pos[k++] = z;
    }
  }
  const quadsX = full ? cols : cols - 1;
  const idx = new Uint32Array(quadsX * (rows - 1) * 6);
  k = 0;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < quadsX; i++) {
    const i1 = (i + 1) % cols;
    const a = j * cols + i, b = j * cols + i1, c = (j + 1) * cols + i, d = (j + 1) * cols + i1;
    idx[k++] = a; idx[k++] = b; idx[k++] = c;
    idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export const WORLDPOS_VERT = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;')
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      {
        vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWPos = (modelMatrix * wp4).xyz;
        vec3 on = objectNormal;
        #ifdef USE_INSTANCING
          on = mat3(instanceMatrix) * on;
        #endif
        vWNorm = normalize(mat3(modelMatrix) * on);
      }`);
};

export function patchSunAndFog(shader, sunVisExpr) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ${sunVisExpr};`))
    .replace('#include <fog_fragment>', 'gl_FragColor.rgb = aerial(gl_FragColor.rgb, vWPos);');
}

const TERRAIN_FRAG_PARS = /* glsl */`
varying vec3 vWPos;
varying vec3 vWNorm;
uniform sampler2D uMap;
uniform vec4 uDomain;
uniform float uPixAngle;
${NOISE_GLSL}
${ATMOS_GLSL}
float tRough, tAO, tSun, tSpec;
vec3 tN;
`;

const TERRAIN_SURFACE = /* glsl */`
if (uClip > 0.5 && vWPos.y < 0.0) discard;
{
  vec3 wp = vWPos;
  float dist = length(wp - cameraPosition);
  float pix = dist * uPixAngle;
  vec3 Ng = normalize(vWNorm);
  vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
  float h = wp.y;
  float n1 = fbm3(wp * 0.0035, 4);
  float n2 = fbm3(wp * 0.03, 3);
  float n3 = vnoise3(wp * 0.25);

  float snowLine = 1150.0 + 230.0 * n1 + 160.0 * Ng.z;
  float snowSlope = smoothstep(0.62, 0.80, Ng.y + 0.16 * n2 + 0.06 * n3);
  float snow = smoothstep(snowLine - 90.0, snowLine + 90.0, h + 110.0 * n2) * snowSlope;
  float alpine = smoothstep(650.0, 1000.0, h + 140.0 * n1);
  float rockSlope = 1.0 - smoothstep(0.60, 0.80, Ng.y + 0.1 * n2);
  float rock = max(rockSlope, smoothstep(1250.0, 1600.0, h + 160.0 * n1) * (1.0 - snow));

  vec3 grass = mix(vec3(0.15, 0.21, 0.07), vec3(0.27, 0.27, 0.11), smoothstep(-0.3, 0.4, n2));
  vec3 alpC = mix(vec3(0.23, 0.22, 0.12), vec3(0.31, 0.27, 0.17), n1 * 0.5 + 0.5);
  vec3 forestFloor = vec3(0.042, 0.062, 0.034) * (0.8 + 0.4 * n2);
  vec3 veg = mix(grass, alpC, alpine);
  veg = mix(veg, forestFloor, smoothstep(0.08, 0.6, M.b));

  float strata = sin(h * 0.045 + n1 * 14.0 + fbm3(wp * 0.0015, 3) * 8.0) * 0.5 + 0.5;
  vec3 rockC = mix(vec3(0.26, 0.255, 0.25), vec3(0.37, 0.33, 0.28), smoothstep(-0.4, 0.5, fbm3(wp * 0.008, 3)));
  rockC *= 0.88 + 0.14 * strata;
  rockC *= 0.85 + 0.3 * smoothstep(-0.5, 0.5, n2) + 0.08 * n3;
  vec3 scree = vec3(0.33, 0.315, 0.29) * (0.9 + 0.2 * n3);
  float screeW = smoothstep(0.55, 0.68, Ng.y) * (1.0 - smoothstep(0.8, 0.9, Ng.y)) * alpine;

  vec3 col = veg;
  col = mix(col, scree, screeW * 0.75);
  col = mix(col, rockC, rock);
  float wet = 1.0 - smoothstep(0.1, 1.8, h + 0.5 * n3);
  col *= 1.0 - 0.4 * wet;
  if (h < 0.05) col = mix(vec3(0.29, 0.27, 0.21), vec3(0.17, 0.17, 0.15), n2 * 0.5 + 0.5);
  col = mix(col, vec3(0.80, 0.82, 0.86) * (0.92 + 0.08 * n3), snow);

  // normal detail: jumlah gradien noise, setiap oktaf memudar sesuai ukuran piksel
  float bump = mix(mix(0.3, 1.0, rock), 0.22, snow);
  vec3 grad = vec3(0.0);
  float f = 1.0 / 220.0, A = 40.0;
  for (int i = 0; i < 7; i++) {
    float fade = 1.0 - smoothstep(0.18, 0.45, pix * f);
    if (fade <= 0.0) break;
    vec4 n = noised3(wp * f + float(i) * 7.3);
    grad += n.yzw * f * A * fade;
    f *= 2.9; A /= 3.1;
  }
  grad *= bump;
  tN = normalize(Ng - (grad - dot(grad, Ng) * Ng));
  tRough = mix(0.95, 0.55, snow);
  tSpec = mix(0.08, 0.35, snow) + 0.5 * wet;
  tAO = M.g;
  tSun = M.r;
  diffuseColor.rgb = col;
}
`;

export function makeTerrainMaterial(atmos, mapTex, pixAngle) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmos, {
      uMap: { value: mapTex },
      uDomain: { value: new THREE.Vector4(DOMAIN.x0, DOMAIN.z0, DOMAIN.size, DOMAIN.size) },
      uPixAngle: { value: pixAngle },
    });
    WORLDPOS_VERT(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + TERRAIN_FRAG_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + TERRAIN_SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO * tSpec;');
    patchSunAndFog(shader, 'tSun');
    const dbg = new URLSearchParams(location.search).get('dbg');
    if (dbg) shader.fragmentShader = shader.fragmentShader.replace('gl_FragColor.rgb = aerial(gl_FragColor.rgb, vWPos);',
      { alb: 'gl_FragColor.rgb = diffuseColor.rgb * 3.0;', nolight: '', spec: 'gl_FragColor.rgb = reflectedLight.indirectSpecular;', dif: 'gl_FragColor.rgb = reflectedLight.indirectDiffuse;', dirl: 'gl_FragColor.rgb = reflectedLight.directDiffuse + reflectedLight.directSpecular;', nrm: 'gl_FragColor.rgb = tN * 0.5 + 0.5;', sun: 'gl_FragColor.rgb = vec3(tSun);', ndl: 'gl_FragColor.rgb = vec3(max(dot(tN, uSunDir), 0.0));' }[dbg] || '');
  };
  return mat;
}
