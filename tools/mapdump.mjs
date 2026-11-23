// Dump peta top-down: hillshade + air + hutan + bayangan matahari, dengan posisi kamera S01.
// node tools/mapdump.mjs out.png [N] [az] [el]
import { buildMaps, DOMAIN } from '../src/world.js';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [out = "map.png", N0 = "512", az = "222", el = "12"] = process.argv.slice(2);
const N = +N0, d = Math.PI / 180;
const sun = { x: Math.sin(az * d) * Math.cos(el * d), y: Math.sin(el * d), z: -Math.cos(az * d) * Math.cos(el * d) };
const m = buildMaps(N, sun);
const buf = Buffer.alloc(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, h = m.H[k];
  const hx = m.H[j * N + Math.min(N - 1, i + 1)] - h, hz = m.H[Math.min(N - 1, j + 1) * N + i] - h;
  const shade = Math.max(0, Math.min(1, 0.6 + (-hx - hz) / (m.cell * 1.2)));
  let r = 0.35 + h / 4000, g = r, b = r;
  if (h < 0) { r = 0.1; g = 0.3; b = 0.5; }
  const f = m.forest[k]; r = r * (1 - f * 0.6); b = b * (1 - f * 0.6);
  if (h > 1150) { r = g = b = 0.95; }
  const s = 0.35 + 0.65 * m.sun[k];
  buf[k * 3] = Math.min(255, r * shade * s * 255); buf[k * 3 + 1] = Math.min(255, g * shade * s * 255); buf[k * 3 + 2] = Math.min(255, b * shade * s * 255);
}
// tanda kamera di titik asal
const ci = Math.round((0 - DOMAIN.x0) / m.cell), cj = Math.round((0 - DOMAIN.z0) / m.cell);
for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const k = (cj + dj) * N + ci + di; buf[k * 3] = 255; buf[k * 3 + 1] = 0; buf[k * 3 + 2] = 0; }
writeFileSync(process.env.TMPDIR + '_map.rgb', buf);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N}`, '-i', process.env.TMPDIR + '_map.rgb', out]);
let mx = -1e9, mxi = 0; for (let k = 0; k < N * N; k++) if (m.H[k] > mx) { mx = m.H[k]; mxi = k; }
console.log('max height', mx.toFixed(0), 'at x', (DOMAIN.x0 + (mxi % N) * m.cell).toFixed(0), 'z', (DOMAIN.z0 + Math.floor(mxi / N) * m.cell).toFixed(0));
