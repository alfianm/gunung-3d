// Bentuk dunia: fungsi tinggi, heightmap, peta bayangan matahari, AO, kepadatan hutan.
// Satuan meter. Permukaan danau di y = 0. Kamera S01 di dekat titik asal, menghadap -z (utara).

import { noised, noise, fbm, hash01 } from './noise.js';
import { erosionSample } from './erosion.js';

export const ALT_BASE = 1800; // ketinggian danau di atas permukaan laut
export const DOMAIN = { x0: -10000, z0: -19000, size: 20000 };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function erosion(x, z) {
  let a = 0, b = 1, dx = 0, dz = 0, px = x, pz = z;
  for (let i = 0; i < 11; i++) {
    const n = noised(px, pz, i * 31);
    dx += n[1]; dz += n[2];
    a += b * n[0] / (1 + dx * dx + dz * dz);
    b *= i < 4 ? 0.5 : 0.42;
    const nx = 1.6 * px - 1.2 * pz, nz = 1.2 * px + 1.6 * pz;
    px = nx; pz = nz;
  }
  return a;
}

function ridged(x, z) {
  let a = 0, b = 0.5, f = 1, w = 1;
  for (let i = 0; i < 7; i++) {
    let n = 1 - Math.abs(noise(x * f, z * f, 100 + i) * 1.4);
    n *= n; n *= w;
    w = Math.min(1, Math.max(0, n * 1.6));
    a += n * b; b *= 0.5; f *= 2.13;
  }
  return a;
}

function seg(x, z, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  return [Math.hypot(x - ax - vx * t, z - az - vz * t), t];
}
const ridge = (x, z, ax, az, bx, bz, w, h) => { const [d] = seg(x, z, ax, az, bx, bz); return h * Math.exp(-((d / w) ** 2)); };
const horn = (x, z, cx, cz, r, h) => h * Math.exp(-((Math.hypot(x - cx, z - cz) / r) ** 1.25));
const smax = (a, b, k) => { const hh = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + hh * hh * k * 0.25; };

export function uplift(x, z) {
  const f = [
    ridge(x, z, -2300, 400, -3200, -5600, 1500, 1250),
    ridge(x, z, 2500, 200, 3400, -5200, 1400, 1350),
    ridge(x, z, -4200, -6900, 5200, -6200, 1500, 1900),
    horn(x, z, 900, -6450, 1900, 3050),
    horn(x, z, -2000, -7100, 1500, 2350),
    horn(x, z, 3900, -6000, 1400, 2250),
    ridge(x, z, -9000, -11500, 9000, -12500, 2500, 2300),
    1500 * smooth(4500, 9000, Math.abs(x)),
  ];
  let s4 = 0;
  for (const v of f) s4 += v * v * v * v;
  return 60 + Math.sqrt(Math.sqrt(s4));
}

export function lakeDist(x, z) {
  const lx = x / 760, lz = (z + 520) / 560;
  return Math.sqrt(lx * lx + lz * lz) + 0.1 * fbm(x / 320, z / 320, 3, 900) + 0.07 * fbm(x / 110, z / 110, 3, 901);
}

export function height(x, z) { return heightBase(x, z) + erosionSample(x, z); }

export function heightBase(x, z) {
  const ux = x + 900 * fbm(x / 5000, z / 5000, 3, 21), uz = z + 900 * fbm(x / 5000 + 7.7, z / 5000, 3, 22);
  const u = uplift(ux, uz);
  const wx = x + 600 * noise(x / 6000, z / 6000, 7), wz = z + 600 * noise(x / 6000 + 3.1, z / 6000, 8);
  const e = erosion(wx / 4200, wz / 4200);
  const apex = Math.exp(-((Math.hypot(ux - 900, uz + 6450) / 900) ** 2));
  let h = u * (0.78 + 0.32 * e * (1 - 0.7 * apex) + 0.12 * apex) + 160 * e;
  const r = ridged(wx / 2100 + e * 0.6, wz / 2100);
  h += u * 0.3 * (r - 0.4) * smooth(600, 1800, u);
  // arête: lipatan tajam di garis nol noise, hanya di zona tinggi
  const crz = 1 - Math.abs(noise(wx / 750, wz / 750, 60));
  h += smooth(1300, 2300, u) * 130 * (crz * crz * crz - 0.35);
  // teras dan tebing batuan berlapis di zona tinggi
  const tilt = 160 * noise(x / 1400, z / 1400, 41);
  const hw = h + tilt, kT = hw / 95, fT = kT - Math.floor(kT);
  const terr = (Math.floor(kT) + smooth(0.15, 0.85, fT)) * 95;
  const tm = smooth(1100, 1800, u) * Math.max(0, 0.12 + 0.35 * noise(x / 1500, z / 1500, 42));
  h += (terr - hw) * tm;
  // daratan tidak boleh tenggelam di bawah muka danau
  h = h > 200 ? h + 2.5 : 10 * Math.log1p(Math.exp(h / 10)) + 2.5;
  // dasar danau dan tepiannya
  const dl = lakeDist(x, z);
  if (dl < 1.6) {
    const lakeH = -0.4 - 32 * Math.pow(1 - Math.min(dl, 1), 1.5);
    h = lakeH + (h - lakeH) * smooth(0.9, 1.6, dl);
  }
  return h;
}

// ---------- heightmap dan peta turunan ----------

export function buildMaps(N, sunDir) {
  const { x0, z0, size } = DOMAIN;
  const cell = size / (N - 1);
  const H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = height(x0 + i * cell, z0 + j * cell);

  const at = (i, j) => H[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  const sample = (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  };
  const normalY = (i, j) => {
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell);
    return 1 / Math.sqrt(1 + gx * gx + gz * gz);
  };

  // peta matahari lunak: march di heightmap ke arah matahari
  const sl = Math.hypot(sunDir.x, sunDir.z);
  const sx = sunDir.x / sl, sz = sunDir.z / sl, tanE = sunDir.y / sl;
  const sun = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + i * cell, z = z0 + j * cell, h0 = H[j * N + i] + 1.5;
    let res = 1, t = cell * 0.7;
    while (t < 12000) {
      const px = x + sx * t, pz = z + sz * t;
      if (px < x0 || px > x0 + size || pz < z0 || pz > z0 + size) break;
      const d = h0 + t * tanE - sample(px, pz);
      res = Math.min(res, 10 * d / t);
      if (res < -0.2) break;
      t += Math.max(cell * 0.5, t * 0.02);
    }
    sun[j * N + i] = smooth(-0.15, 1, res);
  }

  // AO dari selisih tinggi terhadap rata-rata sekitar (dua radius), lewat summed-area table
  const S = new Float64Array((N + 1) * (N + 1));
  for (let j = 0; j < N; j++) { let row = 0; for (let i = 0; i < N; i++) { row += H[j * N + i]; S[(j + 1) * (N + 1) + i + 1] = S[j * (N + 1) + i + 1] + row; } }
  const boxAvg = (i, j, r) => {
    const a = Math.max(0, i - r), b = Math.min(N, i + r + 1), c = Math.max(0, j - r), d = Math.min(N, j + r + 1);
    return (S[d * (N + 1) + b] - S[c * (N + 1) + b] - S[d * (N + 1) + a] + S[c * (N + 1) + a]) / ((b - a) * (d - c));
  };
  const r1 = Math.max(1, Math.round(80 / cell)), r2 = Math.max(2, Math.round(400 / cell));
  const ao = new Float32Array(N * N);
  const forest = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = H[j * N + i];
    const c1 = boxAvg(i, j, r1) - h, c2 = boxAvg(i, j, r2) - h;
    ao[j * N + i] = Math.min(1, Math.max(0.25, 1 - c1 / 90 - c2 / 500));
    forest[j * N + i] = forestDensity(x0 + i * cell, z0 + j * cell, h, normalY(i, j));
  }

  // tekstur RGBA8: R matahari, G AO, B hutan, A tinggi ternormalisasi (untuk kedalaman air)
  const tex = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    tex[k * 4] = Math.round(sun[k] * 255);
    tex[k * 4 + 1] = Math.round(ao[k] * 255);
    tex[k * 4 + 2] = Math.round(forest[k] * 255);
    tex[k * 4 + 3] = Math.round(Math.min(1, Math.max(0, (H[k] + 40) / 80)) * 255);
  }
  return { N, cell, H, sample, sun, ao, forest, tex, normalY: (x, z) => normalY(Math.round((x - x0) / cell), Math.round((z - z0) / cell)) };
}

// Peta matahari resolusi tinggi untuk satu wilayah (massif), march di heightmap detail + heightmap global untuk jarak jauh.
export function buildDetailSun(maps, region, nx, sunDir) {
  const { x0, z0, w, d } = region;
  const nz = Math.round(nx * d / w);
  const cx = w / (nx - 1), cz = d / (nz - 1);
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = height(x0 + i * cx, z0 + j * cz);
  const at = (i, j) => H[j * nx + i];
  const sampleD = (x, z) => {
    const fx = (x - x0) / cx, fz = (z - z0) / cz;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return maps.sample(x, z);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  };
  const sl = Math.hypot(sunDir.x, sunDir.z);
  const sx = sunDir.x / sl, sz = sunDir.z / sl, tanE = sunDir.y / sl;
  const out = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * cx, z = z0 + j * cz, h0 = H[j * nx + i] + 0.8;
    let res = 1, t = cx * 0.7;
    while (t < 12000) {
      const d2 = h0 + t * tanE - sampleD(x + sx * t, z + sz * t);
      res = Math.min(res, 14 * d2 / t);
      if (res < -0.2) break;
      t += Math.max(cx * 0.5, t * 0.015);
    }
    const v = smooth(-0.1, 1, res);
    out[(j * nx + i) * 4] = Math.round(v * 255);
    out[(j * nx + i) * 4 + 3] = 255;
  }
  return { tex: out, nx, nz };
}

export function treeline(x, z) { return 640 + 200 * fbm(x / 1500, z / 1500, 3, 500); }

export function forestDensity(x, z, h, ny) {
  if (h < 1.2) return 0;
  const tl = treeline(x, z);
  let d = smooth(tl + 50, tl - 140, h) * smooth(0.64, 0.84, ny) * smooth(1.0, 4.0, h - 3.0 * Math.max(0, fbm(x / 170, z / 170, 3, 902) + 0.15) + 1.5 * noise(x / 40, z / 40, 43));
  const cl = fbm(x / 650, z / 650, 4, 600);
  d *= smooth(-0.28, 0.02, cl);
  return d;
}

// ---------- sebaran pohon ----------
// Mengembalikan daftar instance {x,y,z,s,rot,variant,tint,lod}. Hanya di dalam baji pandang kamera bila diberikan.
export function scatterTrees(maps, cam, opts) {
  const { yaw, span, rMax = 10000 } = opts;
  const out = [];
  const bands = [[0, 300, 4.2], [300, 900, 5.5], [900, 2200, 8], [2200, 5000, 12], [5000, rMax, 17]];
  const { x0, z0, size } = DOMAIN;
  for (const [r0, r1, sp] of bands) {
    const gx0 = Math.floor((cam.x - r1) / sp), gx1 = Math.ceil((cam.x + r1) / sp);
    const gz0 = Math.floor((cam.z - r1) / sp), gz1 = Math.ceil((cam.z + r1) / sp);
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
      const x = (gx + hash01(gx, gz, 11)) * sp, z = (gz + hash01(gx, gz, 12)) * sp;
      const dx = x - cam.x, dz = z - cam.z, r = Math.hypot(dx, dz);
      if (r < r0 || r >= r1 || r < 12) continue;
      if (x < x0 || x > x0 + size || z < z0 || z > z0 + size) continue;
      if (span < 6.2) {
        let a = Math.atan2(dx, -dz) - yaw;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(a) > span / 2) continue;
      }
      const hm = maps.sample(x, z);
      const d = forestDensity(x, z, hm, maps.normalY(x, z));
      if (hash01(gx, gz, 13) > d * 1.08 * (0.75 + 0.5 * smooth(-0.3, 0.3, fbm(x / 90, z / 90, 2, 77)))) continue;
      const y = r < 2500 ? height(x, z) : hm;
      if (y < 0.6) continue;
      const tl = treeline(x, z);
      const nearTL = smooth(tl - 250, tl, y);
      const big = sp > 10 ? 1.25 : 1;
      const shore = smooth(9, 2, y);
      const s = (10 + 24 * Math.pow(hash01(gx, gz, 14), 1.3)) * (1 - 0.45 * nearTL) * big * (1 + 0.2 * shore);
      out.push({ x, y: y - 0.4, z, s, r, rot: hash01(gx, gz, 15) * 6.283, variant: Math.floor(hash01(gx, gz, 16) * 4), tint: hash01(gx, gz, 17) });
    }
  }
  return out;
}
