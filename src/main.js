import * as THREE from 'three';
import { SHOTS } from './shots.js';
import { buildMaps, buildDetailSun, scatterTrees, ALT_BASE } from './world.js';
import { buildTerrainGeometry, makeTerrainMaterial } from './terrain.js';
import { atmosUniforms, makeSky, sunTransJS } from './sky.js';
import { makeWater } from './water.js';
import { makeTrees } from './trees.js';
import { makeRocks } from './rocks.js';
import { Accumulator, halton } from './post.js';
import { setErosion, unpackErosion } from './erosion.js';

const P = new URLSearchParams(location.search);
const shotName = P.get('shot') || 'S01';
const shot = { ...SHOTS[shotName] };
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
const span = lookDown ? Math.PI * 2 : Math.min(Math.PI * 2, hfov * 1.15 + 0.12);
const res = { high: [2000, [700, 1600, 300]], med: [1200, [450, 800, 180]], low: [600, [250, 300, 100]] }[q] || [600, [250, 300, 100]];
const nAng = res[0];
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
const trees = scatterTrees(maps, { x: camera.position.x, z: camera.position.z }, { yaw, span: lookDown ? 7 : span });
lap('trees ' + trees.length);
if (!P.has('notrees')) scene.add(makeTrees(trees, atmos, mapTex, pixAngle));

if (shot.rocks) {
  const rk = makeRocks({ x: camera.position.x, z: camera.position.z }, atmos, mapTex, pixAngle);
  scene.add(rk.group);
  water.setRocks(rk.list);
}

const tiles = +P.get('tiles') || (q === 'high' ? 4 : q === 'med' ? 2 : 1);
const acc = new Accumulator(renderer, W, H, tiles, water);
acc.tmMat.uniforms.uExposure.value = +P.get('exposure') || 0.72;
acc.finalMat.uniforms.uSat.value = +P.get('sat') || 1.0;

const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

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

renderStill().catch((e) => { console.error(e); window.__error = String(e && e.stack || e); });
