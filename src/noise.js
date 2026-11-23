// Noise CPU yang deterministik. Semua dunia dibangun dari fungsi di sini.

let SEED = 1337;
export function setSeed(s) { SEED = s | 0; }

function hashI(ix, iz, s) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1) ^ Math.imul(s, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hash01(ix, iz, s = 0) {
  return hashI(ix, iz, SEED + s) / 4294967296;
}

// Gradient noise 2D dengan turunan analitik. out = [value, dx, dz]
const N = [0, 0, 0];
export function noised(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1);
  const duz = 30 * fz * fz * (fz * (fz - 2) + 1);
  const sd = SEED + s;
  const a = hashI(ix, iz, sd) * 1.4629180792671596e-9;
  const b = hashI(ix + 1, iz, sd) * 1.4629180792671596e-9;
  const c = hashI(ix, iz + 1, sd) * 1.4629180792671596e-9;
  const d = hashI(ix + 1, iz + 1, sd) * 1.4629180792671596e-9;
  const gax = Math.cos(a), gaz = Math.sin(a);
  const gbx = Math.cos(b), gbz = Math.sin(b);
  const gcx = Math.cos(c), gcz = Math.sin(c);
  const gdx = Math.cos(d), gdz = Math.sin(d);
  const va = gax * fx + gaz * fz;
  const vb = gbx * (fx - 1) + gbz * fz;
  const vc = gcx * fx + gcz * (fz - 1);
  const vd = gdx * (fx - 1) + gdz * (fz - 1);
  const k = va - vb - vc + vd;
  N[0] = va + ux * (vb - va) + uz * (vc - va) + ux * uz * k;
  N[1] = gax + ux * (gbx - gax) + uz * (gcx - gax) + ux * uz * (gax - gbx - gcx + gdx) + dux * (uz * k + vb - va);
  N[2] = gaz + ux * (gbz - gaz) + uz * (gcz - gaz) + ux * uz * (gaz - gbz - gcz + gdz) + duz * (ux * k + vc - va);
  return N;
}

export function noise(x, z, s = 0) { return noised(x, z, s)[0]; }

export function fbm(x, z, oct = 5, s = 0) {
  let a = 0, b = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    a += b * noise(x * f, z * f, s + i * 17);
    n += b; b *= 0.5; f *= 2.03;
  }
  return a / n;
}
