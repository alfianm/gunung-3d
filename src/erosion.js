// Erosi hidrolik berbasis droplet di grid wilayah massif.
// Hasilnya delta tinggi (meter) yang ditambahkan ke height() di JS dan dibaca persis sama di GLSL.

export const ER_REGION = { x0: -4600, z0: -10000, w: 11200, d: 6800 };

let ER = null;
export function erosionState() { return ER; }
export function setErosion(e) { ER = e; }
// format biner: header Float32 [x0, z0, c, nx, nz] lalu delta
export function packErosion(e) {
  const out = new Float32Array(5 + e.delta.length);
  out.set([e.x0, e.z0, e.c, e.nx, e.nz]); out.set(e.delta, 5);
  return out;
}
export function unpackErosion(buf) {
  const f = new Float32Array(buf);
  return { x0: f[0], z0: f[1], c: f[2], nx: f[3] | 0, nz: f[4] | 0, delta: f.subarray(5) };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function erosionSample(x, z) {
  if (!ER) return 0;
  const fx = (x - ER.x0) / ER.c, fz = (z - ER.z0) / ER.c;
  if (fx < 0 || fz < 0 || fx >= ER.nx - 1 || fz >= ER.nz - 1) return 0;
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, D = ER.delta, n = ER.nx;
  const k = j * n + i;
  return (D[k] * (1 - tx) + D[k + 1] * tx) * (1 - tz) + (D[k + n] * (1 - tx) + D[k + n + 1] * tx) * tz;
}

// baseHeight: fungsi tinggi TANPA erosi
export function runErosion(baseHeight, { nx = 1400, drops = 260000, seed = 7, p = {}, mask = null } = {}) {
  const { x0, z0, w, d } = ER_REGION;
  const c = w / (nx - 1);
  const nz = Math.round(d / c) + 1;
  const P = { inertia: 0.1, capacity: 2.2, minSlope: 0.02, deposit: 0.2, erode: 0.09, evap: 0.015, gravity: 4, life: 80, radius: 4, ...p };
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = baseHeight(x0 + i * c, z0 + j * c) / c;
  const H0 = H.slice();
  // kuas erosi
  const R = P.radius, bo = [], bw = [];
  let ws = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const dd = Math.hypot(dx, dy);
    if (dd <= R) { bo.push([dx, dy]); const ww = 1 - dd / R; bw.push(ww); ws += ww; }
  }
  for (let k = 0; k < bw.length; k++) bw[k] /= ws;
  const rnd = mulberry(seed);
  const hg = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * nx + i;
    const a = H[k], b = H[k + 1], cc = H[k + nx], dd = H[k + nx + 1];
    return [a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + dd * u * v, (b - a) * (1 - v) + (dd - cc) * v, (cc - a) * (1 - u) + (dd - b) * u];
  };
  for (let n = 0; n < drops; n++) {
    let x = 2 + rnd() * (nx - 5), y = 2 + rnd() * (nz - 5);
    if (mask && rnd() > mask(x0 + x * c, z0 + y * c)) continue;
    let dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let life = 0; life < P.life; life++) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
      const [h, gx, gy] = hg(x, y);
      dx = dx * P.inertia - gx * (1 - P.inertia);
      dy = dy * P.inertia - gy * (1 - P.inertia);
      const l = Math.hypot(dx, dy);
      if (l < 1e-9) break;
      dx /= l; dy /= l;
      x += dx; y += dy;
      if (x < 2 || y < 2 || x > nx - 3 || y > nz - 3) break;
      const dH = hg(x, y)[0] - h;
      const cap = Math.max(-dH, P.minSlope) * speed * water * P.capacity;
      const k = j * nx + i;
      if (sed > cap || dH > 0) {
        const amt = dH > 0 ? Math.min(dH, sed) : (sed - cap) * P.deposit;
        sed -= amt;
        H[k] += amt * (1 - u) * (1 - v); H[k + 1] += amt * u * (1 - v); H[k + nx] += amt * (1 - u) * v; H[k + nx + 1] += amt * u * v;
      } else {
        const amt = Math.min((cap - sed) * P.erode, -dH);
        for (let b = 0; b < bo.length; b++) {
          const ii = i + bo[b][0], jj = j + bo[b][1];
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const kk = jj * nx + ii;
          const take = amt * bw[b];
          H[kk] -= take;
        }
        sed += amt;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dH * P.gravity));
      water *= 1 - P.evap;
    }
  }
  // blur ringan pada delta untuk menghapus bintik endapan
  for (let k = 0; k < H.length; k++) H[k] -= H0[k];
  for (let pass = 0; pass < 1; pass++) {
    const T = H.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      H[k] = 0.4 * T[k] + 0.15 * (T[k - 1] + T[k + 1] + T[k - nx] + T[k + nx]);
    }
  }
  for (let k = 0; k < H.length; k++) H[k] += H0[k];
  // delta dalam meter, dipudarkan ke tepi wilayah
  const delta = new Float32Array(nx * nz);
  const edge = 60;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const e = Math.min(i, j, nx - 1 - i, nz - 1 - j) / edge;
    const f = Math.min(1, Math.max(0, e));
    const k = j * nx + i;
    const hb = H0[k] * c, zone = Math.min(1, Math.max(0, (hb - 300) / 700));
    delta[k] = (H[k] - H0[k]) * c * f * f * (3 - 2 * f) * (0.25 + 0.75 * zone * zone * (3 - 2 * zone));
  }
  ER = { x0, z0, c, nx, nz, delta };
  return ER;
}
