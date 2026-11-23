import * as THREE from 'three';
import { SHOTS } from './shots.js';
import { buildMaps, buildDetailSun, scatterTrees, ALT_BASE, height } from './world.js';
import { buildTerrainGeometry, makeTerrainMaterial } from './terrain.js';
import { atmosUniforms, makeSky, sunTransJS } from './sky.js';
import { makeWater } from './water.js';
import { makeTrees } from './trees.js';
import { makeRocks } from './rocks.js';
import { makeGrass } from './grass.js';
import { Accumulator, halton } from './post.js';
import { setErosion, unpackErosion } from './erosion.js';

const P = new URLSearchParams(location.search);
const shotName = P.get('shot') || 'S01';
const scn = window.__scene || null;
const shot = { ...SHOTS[scn ? scn.shot : shotName] };
if (scn && scn.from) Object.assign(shot, scn.from);
if (P.get('pos')) shot.pos = P.get('pos').split(',').map(Number);
if (P.get('target')) shot.target = P.get('target').split(',').map(Number);
const W = +P.get('w') || innerWidth, H = +P.get('h') || innerHeight;
const spp = +P.get('spp') || 1;
const offline = P.has('offline');
const q = P.get('q') || (offline ? 'high' : 'low');
const log = (...a) => console.log('[gunung]', ...a);
const t0 = performance.now();
const lap = (name) => log(name, ((performance.now() - t0) / 1000).toFixed(2) + 's');

const d2r = Math.PI / 180;
const sunDir = new THREE.Vector3(
  Math.sin(shot.sun.az * d2r) * Math.cos(shot.sun.el * d2r),
  Math.sin(shot.sun.el * d2r),
  -Math.cos(shot.sun.az * d2r) * Math.cos(shot.sun.el * d2r)).normalize();

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(shot.fov, W / H, 0.5, 150000);
camera.position.fromArray(shot.pos);
const target = new THREE.Vector3().fromArray(shot.target);
camera.lookAt(target);
camera.updateMatrixWorld();
const pixAngle = 2 * Math.tan(shot.fov * d2r / 2) / H;

const scene = new THREE.Scene();
const atmos = atmosUniforms(sunDir);
// delta erosi hidrolik (dipanggang oleh tools/bake-erosion.mjs)
const ero = unpackErosion(await (await fetch('./data/erosion.bin')).arrayBuffer());
setErosion(ero);
if (shot.agl !== undefined) {
  camera.position.y = Math.max(height(camera.position.x, camera.position.z), 0) + shot.agl;
  camera.lookAt(target);
  camera.updateMatrixWorld();
}
const eroTex = new THREE.DataTexture(ero.delta, ero.nx, ero.nz, THREE.RedFormat, THREE.FloatType);
eroTex.magFilter = THREE.NearestFilter; eroTex.minFilter = THREE.NearestFilter; eroTex.needsUpdate = true;
atmos.uEro = { value: eroTex };
atmos.uEroR = { value: new THREE.Vector4(ero.x0, ero.z0, ero.c, 0) };
if (P.has('exp')) atmos.uSunI.value = 22;

// peta dunia
const maps = buildMaps(q === 'high' ? 1536 : 768, sunDir);
lap('maps');
const mapTex = new THREE.DataTexture(maps.tex, maps.N, maps.N, THREE.RGBAFormat, THREE.UnsignedByteType);
mapTex.magFilter = THREE.LinearFilter; mapTex.minFilter = THREE.LinearFilter; mapTex.needsUpdate = true;

// langit dan cahaya lingkungan
scene.add(makeSky(atmos));
const envScene = new THREE.Scene();
envScene.add(makeSky(atmos, { sunDisc: 0, groundEnv: 1, radius: 50 }));
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(envScene, 0, 0.1, 500).texture;
lap('env');

// terrain
const fwd = new THREE.Vector3().subVectors(target, camera.position);
const yaw = Math.atan2(fwd.x, -fwd.z);
const hfov = 2 * Math.atan(Math.tan(shot.fov * d2r / 2) * W / H);
const lookDown = fwd.y / fwd.length() < -0.8;
let span = (lookDown || !offline) ? Math.PI * 2 : Math.min(Math.PI * 2, hfov * 1.15 + 0.12);
if (scn && scn.to) {
  const t2 = new THREE.Vector3().fromArray(scn.to.target || shot.target), p2 = new THREE.Vector3().fromArray(scn.to.pos || shot.pos);
  const f2 = t2.sub(p2);
  let dy = Math.atan2(f2.x, -f2.z) - Math.atan2(fwd.x, -fwd.z);
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  span = Math.min(Math.PI * 2, span + Math.abs(dy) + 0.15);
}
const res = { high: [1700, [600, 1350, 260]], med: [1200, [450, 800, 180]], low: [600, [250, 300, 100]] }[q] || [600, [250, 300, 100]];
const nAng = offline ? res[0] : 1800;
const rb = res[1];
const bands = lookDown ? [[50, 26000, rb[0] + rb[1] + rb[2]]] : [[0.6, 2500, rb[0]], [2500, 9500, rb[1]], [9500, 26000, rb[2]]];
const terrainGeo = buildTerrainGeometry({ x: camera.position.x, z: camera.position.z }, { yaw, span, nAng, bands });
lap('terrain geo');
// peta matahari detail untuk massif (offline saja)
const SDR = { x0: -4500, z0: -9800, w: 11000, d: 6500 };
let sunD;
if (q === 'high' || q === 'med') {
  const ds = buildDetailSun(maps, SDR, q === 'high' ? 2048 : 1024, sunDir);
  const t = new THREE.DataTexture(ds.tex, ds.nx, ds.nz, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  sunD = { tex: t, region: new THREE.Vector4(SDR.x0, SDR.z0, SDR.w, SDR.d) };
  lap('detail sun');
} else {
  sunD = { tex: mapTex, region: new THREE.Vector4(1e7, 1e7, 1, 1) };
}
const terrain = new THREE.Mesh(terrainGeo, makeTerrainMaterial(atmos, mapTex, pixAngle, sunD));
terrain.receiveShadow = true;
terrain.castShadow = true;
terrain.frustumCulled = false;
scene.add(terrain);

// matahari
const sc = sunTransJS(ALT_BASE + 500, sunDir);
const sun = new THREE.DirectionalLight(new THREE.Color(sc[0], sc[1], sc[2]), atmos.uSunI.value);
const focus = camera.position.clone().addScaledVector(fwd.clone().setY(0).normalize(), 700);
focus.y = 0;
sun.target.position.copy(focus);
sun.position.copy(focus).addScaledVector(sunDir, 6000);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -1100, right: 1100, top: 1100, bottom: -1100, near: 100, far: 14000 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
sun.shadow.radius = 2;
scene.add(sun, sun.target);

// danau
const water = makeWater(atmos, mapTex, W, H, pixAngle);
if (!P.has('nowater')) scene.add(water);

// pohon
const trees = scatterTrees(maps, { x: camera.position.x, z: camera.position.z }, { yaw, span: (lookDown || !offline) ? 7 : span, rMax: offline ? 10000 : 7000 });
lap('trees ' + trees.length);
if (!P.has('notrees')) scene.add(makeTrees(trees, atmos, mapTex, pixAngle));

if (shot.grass) {
  const end = scn && scn.to && scn.to.pos ? { x: scn.to.pos[0], z: scn.to.pos[2] } : null;
  scene.add(makeGrass({ x: camera.position.x, z: camera.position.z }, yaw, Math.min(span, hfov * 1.3), atmos, mapTex, end ? { end, count: 150000 } : {}));
}

if (shot.rocks && !P.has('norocks')) {
  const rk = makeRocks({ x: camera.position.x, z: camera.position.z }, atmos, mapTex, pixAngle);
  scene.add(rk.group);
  water.setRocks(rk.list);
}

const tiles = +P.get('tiles') || (q === 'high' ? 6 : q === 'med' ? 4 : 1);
const acc = new Accumulator(renderer, W, H, tiles, water, +P.get('refl') || 1);
acc.tmMat.uniforms.uExposure.value = +P.get('exposure') || 0.72;
acc.finalMat.uniforms.uSat.value = +P.get('sat') || 1.0;

// offline: baca 1 piksel setelah setiap ubin supaya antrean GPU tidak menumpuk (antrean panjang memicu konteks hilang)
const px1 = new Float32Array(4);
const nextFrame = () => {
  if (offline || scn) renderer.readRenderTargetPixels(acc.accB, 0, 0, 1, 1, px1);
  return new Promise((r) => requestAnimationFrame(r));
};
renderer.domElement.addEventListener('webglcontextlost', () => console.log('[gunung] konteks hilang di', window.__where, ((performance.now() - t0) / 1000).toFixed(1) + 's'));

async function renderStill() {
  renderer.shadowMap.needsUpdate = true;
  acc.clear();
  for (let s = 0; s < spp; s++) {
    const jx = spp > 1 ? halton(s + 1, 2) - 0.5 : 0, jy = spp > 1 ? halton(s + 1, 3) - 0.5 : 0;
    await acc.addSample(scene, camera, jx, jy, 1 / spp, nextFrame);
    if (s === 0) lap('first sample');
  }
  acc.finalMat.uniforms.tAcc.value = P.has('showrt') ? water.getRenderTarget().texture : acc.accA.texture;
  acc.present();
  lap('done');
  window.__stats = { trees: trees.length, tris: terrainGeo.index.count / 3, seconds: (performance.now() - t0) / 1000 };
  window.__done = true;
}

// mode video: kamera diinterpolasi dari 'from' ke 'to' dengan ease, setiap frame dikirim ke Node
async function renderVideo() {
  const N = scn.frames, fps = scn.fps || 30;
  const p0 = camera.position.clone(), t0v = target.clone(), fov0 = shot.fov;
  const p1 = scn.to && scn.to.pos ? new THREE.Vector3().fromArray(scn.to.pos) : p0.clone();
  if (scn.to && scn.to.pos && shot.agl !== undefined && scn.to.keepAgl) p1.y = Math.max(height(p1.x, p1.z), 0) + shot.agl;
  const t1v = scn.to && scn.to.target ? new THREE.Vector3().fromArray(scn.to.target) : t0v.clone();
  const fov1 = scn.to && scn.to.fov ? scn.to.fov : fov0;
  const ease = (t) => t * t * (3 - 2 * t) * 0.5 + t * 0.5;
  renderer.shadowMap.needsUpdate = true;
  const step = scn.every || 1;
  for (let k = scn.start || 0; k < N; k += step) {
    const t = ease(N > 1 ? k / (N - 1) : 0);
    camera.position.lerpVectors(p0, p1, t);
    camera.fov = fov0 + (fov1 - fov0) * t;
    camera.updateProjectionMatrix();
    camera.lookAt(new THREE.Vector3().lerpVectors(t0v, t1v, t));
    camera.updateMatrixWorld();
    water.material.uniforms.uTime.value = (scn.t0 || 0) + k / fps;
    acc.clear();
    for (let s2 = 0; s2 < spp; s2++) {
      const jx = spp > 1 ? halton(s2 + 1, 2) - 0.5 : 0, jy = spp > 1 ? halton(s2 + 1, 3) - 0.5 : 0;
      window.__where = `frame ${k} sampel ${s2}`;
      await acc.addSample(scene, camera, jx, jy, 1 / spp, nextFrame);
    }
    acc.finalMat.uniforms.tAcc.value = acc.accA.texture;
    acc.present();
    window.__where = `frame ${k} simpan`;
    console.log('[gunung] frame', k, ((performance.now() - t0) / 1000).toFixed(1) + 's');
    const ok = await window.__saveFrame(k, renderer.domElement.toDataURL('image/jpeg', 0.95));
    if (ok === false) break;
  }
  window.__done = true;
}

// mode interaktif: seret untuk melihat sekeliling, gulir untuk zoom, gambar menghalus saat diam
async function interactive() {
  const look = new THREE.Vector3().subVectors(target, camera.position).normalize();
  let yawI = Math.atan2(look.x, -look.z), pitch = Math.asin(look.y);
  let dirty = true, n = 0, drag = null;
  const maxN = +P.get('maxspp') || 48;
  const apply = () => {
    const d = new THREE.Vector3(Math.sin(yawI) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yawI) * Math.cos(pitch));
    camera.lookAt(camera.position.clone().add(d));
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointerup', () => { drag = null; });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = camera.fov / H * d2r;
    yawI -= (e.clientX - drag[0]) * k; pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - drag[1]) * k));
    drag = [e.clientX, e.clientY]; apply();
  });
  el.addEventListener('wheel', (e) => { camera.fov = Math.max(8, Math.min(70, camera.fov * Math.exp(e.deltaY * 0.001))); apply(); e.preventDefault(); }, { passive: false });
  const hint = document.getElementById('hint');
  renderer.shadowMap.needsUpdate = true;
  for (;;) {
    if (dirty) { n = 0; dirty = false; renderer.shadowMap.needsUpdate = true; }
    if (n < maxN) {
      const jx = n ? halton(n + 1, 2) - 0.5 : 0, jy = n ? halton(n + 1, 3) - 0.5 : 0;
      acc.tmMat.uniforms.uPrevW.value = n / (n + 1);
      await acc.addSample(scene, camera, jx, jy, 1 / (n + 1), nextFrame);
      acc.finalMat.uniforms.tAcc.value = acc.accA.texture;
      acc.present();
      n++;
      if (hint) hint.textContent = n < maxN ? `menghaluskan ${n}/${maxN}` : 'seret untuk melihat sekeliling, gulir untuk zoom';
    } else await nextFrame();
  }
}

(scn ? renderVideo() : offline ? renderStill() : interactive()).catch((e) => { console.error(e); window.__error = String(e && e.stack || e); });
