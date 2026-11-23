import { height } from '../src/world.js';
import { runErosion, ER_REGION } from '../src/erosion.js';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const t = Date.now();
const nx = +(process.argv[2] || 700), drops = +(process.argv[3] || 60000);
const er = runErosion(height, { nx, drops });
console.log('erosion', ((Date.now() - t) / 1000).toFixed(1) + 's', er.nx, er.nz);
let mn = 0, mx = 0, sa = 0; for (const v of er.delta) { mn = Math.min(mn, v); mx = Math.max(mx, v); sa += Math.abs(v); }
console.log('delta min', mn.toFixed(1), 'max', mx.toFixed(1), 'mean|d|', (sa / er.delta.length).toFixed(2));
// hillshade dari dasar + delta
const { nz, c, x0, z0, delta } = er;
const buf = Buffer.alloc(nx * nz);
const Hh = new Float32Array(nx * nz);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) Hh[j * nx + i] = height(x0 + i * c, z0 + j * c) + delta[j * nx + i];
for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
  const k = j * nx + i, gx = (Hh[k + 1] - Hh[k - 1]) / (2 * c), gz = (Hh[k + nx] - Hh[k - nx]) / (2 * c);
  const n = [-gx, 1, -gz], l = Math.hypot(...n);
  const L = [-0.6, 0.5, -0.3]; const ll = Math.hypot(...L);
  buf[k] = Math.max(0, Math.min(255, 255 * (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / l / ll));
}
writeFileSync(process.env.TMPDIR + 'ero.gray', buf);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${nx}x${nz}`, '-i', process.env.TMPDIR + 'ero.gray', process.argv[4] || 'ero.png']);
