import * as THREE from 'three';
import { height, DOMAIN } from './world.js';
import { NOISE_GLSL, ATMOS_GLSL, HEIGHT_GLSL } from './glsl.js';

// Grid baji berpusat di kamera: sudut tetap, radius tumbuh eksponensial.
// Kerapatan segitiga kira-kira konstan di ruang layar, dari 0,5 m sampai cakrawala.
export function buildTerrainGeometry(cam, { yaw, span, nAng, bands }) {
  const full = span >= Math.PI * 2 - 1e-3;
  const cols = full ? nAng : nAng + 1;
  // bands: [[r0, r1, n], ...] geometrik di tiap pita
  const radii = [0.05];
  for (const [r0, r1, n] of bands) for (let k = 0; k < n; k++) radii.push(r0 * Math.pow(r1 / r0, k / n));
  radii.push(bands[bands.length - 1][1]);
  const rows = radii.length;
  const pos = new Float32Array(cols * rows * 3);
  let k = 0;
  for (let j = 0; j < rows; j++) {
    const r = radii[j];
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
uniform sampler2D uSunD;
uniform vec4 uSunDR;
${NOISE_GLSL}
${ATMOS_GLSL}
${HEIGHT_GLSL}
float tRough, tAO, tSun, tSpec;
vec3 tN;
`;

const TERRAIN_SURFACE = /* glsl */`
if (uClip > 0.5 && vWPos.y < 0.0) discard;
{
  vec3 wp = vWPos;
  float dist = length(wp - cameraPosition);
  float pix = dist * uPixAngle;
  vec4 M = texture2D(uMap, (wp.xz - uDomain.xy) / uDomain.zw);
  float h = wp.y;

  // normal dan kelengkungan per piksel dari heightfield yang sama dengan mesh
  float e = max(pix * 1.6, 0.4);
  int oE = int(clamp(log2(4200.0 / (2.5 * pix)) + 1.0, 3.0, 11.0));
  int oR = int(clamp(log2(2100.0 / (2.5 * pix)) / 1.09 + 1.0, 2.0, 7.0));
  vec2 q = wp.xz;
  float h0 = gHeight(q, oE, oR);
  float hx1 = gHeight(q + vec2(e, 0.0), oE, oR), hx0 = gHeight(q - vec2(e, 0.0), oE, oR);
  float hz1 = gHeight(q + vec2(0.0, e), oE, oR), hz0 = gHeight(q - vec2(0.0, e), oE, oR);
  vec3 Nh = normalize(vec3((hx0 - hx1) / (2.0 * e), 1.0, (hz0 - hz1) / (2.0 * e)));
  float curv = (hx1 + hx0 + hz1 + hz0 - 4.0 * h0) / e;      // > 0 cekung (alur), < 0 cembung (punggungan)
  float concave = smoothstep(0.0, 0.6, curv) ;
  float convex = smoothstep(0.0, 0.6, -curv);
  float bigCav = clamp((1.0 - M.g) * 2.5, 0.0, 1.0);
  // normal makro (skala 15 sampai 40 m) untuk penempatan salju yang koheren
  float em = max(15.0, pix * 3.0);
  int oM = int(clamp(log2(4200.0 / (2.5 * em)) + 1.0, 3.0, 8.0));
  float mx1 = gHeight(q + vec2(em, 0.0), oM, 4), mx0 = gHeight(q - vec2(em, 0.0), oM, 4);
  float mz1 = gHeight(q + vec2(0.0, em), oM, 4), mz0 = gHeight(q - vec2(0.0, em), oM, 4);
  float mc = gHeight(q, oM, 4);
  vec3 Nm = normalize(vec3((mx0 - mx1) / (2.0 * em), 1.0, (mz0 - mz1) / (2.0 * em)));
  float curvM = (mx1 + mx0 + mz1 + mz0 - 4.0 * mc) / em;
  float concM = smoothstep(0.0, 1.5, curvM), convM = smoothstep(0.0, 1.5, -curvM);

  float n1 = fbm3(wp * 0.0035, 4);
  float n2 = fbm3(wp * 0.03, 3);
  float n3 = vnoise3(wp * 0.25);
  float slopeY = Nh.y;

  // salju
  float snowLine = 1120.0 + 200.0 * n1 + 140.0 * Nm.z - 160.0 * bigCav;
  float aboveLine = smoothstep(snowLine - 50.0, snowLine + 50.0, h + 60.0 * n1);
  float hold = 0.74 - 0.20 * concM - 0.16 * bigCav * smoothstep(1250.0, 1500.0, h) + 0.08 * convM + 0.03 * n2 - 0.10 * smoothstep(1500.0, 2300.0, h);
  float snow = aboveLine * smoothstep(hold - 0.025, hold + 0.025, Nm.y);
  // tepi salju tergigit detail halus: salju menipis di tonjolan kecil
  snow *= smoothstep(-0.25, 0.1, Nh.y - Nm.y + 0.12 - 0.2 * convex);

  float alpine = smoothstep(650.0, 1000.0, h + 140.0 * n1);
  float rockSlope = 1.0 - smoothstep(0.62, 0.78, slopeY + 0.08 * n2);
  float rock = max(rockSlope, smoothstep(1150.0, 1450.0, h + 160.0 * n1));

  vec3 grass = mix(vec3(0.15, 0.20, 0.06), vec3(0.27, 0.26, 0.10), smoothstep(-0.3, 0.4, n2));
  vec3 alpC = mix(vec3(0.20, 0.21, 0.09), vec3(0.29, 0.26, 0.13), n1 * 0.5 + 0.5);
  vec3 forestFloor = vec3(0.045, 0.06, 0.032) * (0.8 + 0.4 * n2);
  vec3 veg = mix(grass, alpC, alpine);
  veg = mix(veg, forestFloor, smoothstep(0.08, 0.6, M.b));

  float strata = sin(h * 0.045 + n1 * 14.0 + fbm3(wp * 0.0015, 3) * 8.0) * 0.5 + 0.5;
  vec3 rockC = mix(vec3(0.20, 0.20, 0.205), vec3(0.31, 0.295, 0.275), smoothstep(-0.4, 0.5, fbm3(wp * 0.006, 3)));
  rockC *= 0.88 + 0.16 * strata;
  rockC *= 0.85 + 0.25 * smoothstep(-0.5, 0.5, n2) + 0.08 * n3;
  rockC *= 1.0 - 0.35 * concave + 0.15 * convex;
  // noda air vertikal searah garis jatuh lereng
  vec2 fall = normalize(Nm.xz + 1e-4);
  float across = dot(wp.xz, vec2(-fall.y, fall.x));
  float streak = vnoise3(vec3(across * 0.07, h * 0.0045, 3.0)) * 0.6 + vnoise3(vec3(across * 0.21, h * 0.012, 7.0)) * 0.4;
  rockC *= 0.86 + 0.24 * smoothstep(-0.5, 0.5, streak);
  vec3 scree = vec3(0.30, 0.29, 0.27) * (0.9 + 0.2 * n3);
  float lowMeadow = 1.0 - smoothstep(500.0, 800.0, h);
  float screeW = smoothstep(0.62, 0.72, slopeY) * (1.0 - smoothstep(0.84, 0.92, slopeY)) * alpine * (0.5 + 0.5 * concave);

  vec3 col = veg;
  col = mix(col, scree, screeW * 0.8 * (1.0 - lowMeadow));
  col = mix(col, rockC, rock);
  float bwN = fbm3(wp * 0.006, 3) + 0.5 * fbm3(wp * 0.03, 2);
  float bw = 0.6 + 4.5 * smoothstep(-0.15, 0.45, bwN);
  float beach = (1.0 - smoothstep(bw * 0.5, bw, h + 0.6 * n2)) * step(0.0, h) * smoothstep(0.55, 0.8, slopeY);
  vec3 gravel = mix(vec3(0.30, 0.285, 0.25), vec3(0.42, 0.40, 0.35), smoothstep(-0.3, 0.4, n3 + 0.4 * n2));
  col = mix(col, gravel, beach);
  float wet = 1.0 - smoothstep(0.1, 0.9, h + 0.3 * n3);
  col *= 1.0 - 0.45 * wet;
  if (h < 0.05) col = mix(vec3(0.29, 0.27, 0.21), vec3(0.17, 0.17, 0.15), n2 * 0.5 + 0.5);
  vec3 snowC = vec3(0.82, 0.84, 0.88) * (0.94 + 0.06 * n3);
  col = mix(col, snowC, snow);

  // detail mikro di bawah oktaf terkecil heightfield (sekitar 4 m)
  float bump = mix(mix(0.25, 1.0, rock), 0.18, snow);
  vec3 grad = vec3(0.0);
  float f = 1.0 / 6.0, A = 1.2;
  for (int i = 0; i < 4; i++) {
    float fade = 1.0 - smoothstep(0.18, 0.45, pix * f);
    if (fade <= 0.0) break;
    vec4 n = noised3(wp * f + float(i) * 7.3);
    grad += n.yzw * f * A * fade;
    f *= 2.9; A /= 3.1;
  }
  grad *= bump;
  // patahan: lipatan tajam dari noise ber-abs, di skala 30 m dan 9 m, hanya di batu
  {
    float fs = 1.0 / 30.0, As = 4.5;
    for (int i = 0; i < 3; i++) {
      float fade = (1.0 - smoothstep(0.2, 0.5, pix * fs)) * rock * (1.0 - snow);
      if (fade <= 0.0) break;
      vec3 an = (i == 1) ? vec3(1.0, 2.2, 1.0) : vec3(1.0, 0.45, 1.0);
      vec4 nn = noised3(wp * fs * an + 11.0 + float(i) * 5.0);
      grad += sign(nn.x) * nn.yzw * fs * As * fade;
      fs *= 3.1; As /= 3.0;
    }
  }
  tN = normalize(Nh - (grad - dot(grad, Nh) * Nh));
  tRough = mix(0.95, 0.55, snow);
  tSpec = mix(0.08, 0.35, snow) + 0.5 * wet;
  tAO = M.g * (1.0 - 0.25 * concave * (1.0 - snow)) * (1.0 - 0.6 * smoothstep(0.1, 0.7, M.b) * (1.0 - beach));
  tSun = M.r;
  vec2 sdu = (wp.xz - uSunDR.xy) / uSunDR.zw;
  if (all(greaterThan(sdu, vec2(0.002))) && all(lessThan(sdu, vec2(0.998)))) tSun = texture2D(uSunD, sdu).r;
  diffuseColor.rgb = col;
}
`;

export function makeTerrainMaterial(atmos, mapTex, pixAngle, sunD) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atmos, {
      uMap: { value: mapTex },
      uDomain: { value: new THREE.Vector4(DOMAIN.x0, DOMAIN.z0, DOMAIN.size, DOMAIN.size) },
      uPixAngle: { value: pixAngle },
      uSunD: { value: sunD.tex },
      uSunDR: { value: sunD.region },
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
