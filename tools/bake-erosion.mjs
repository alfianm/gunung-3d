// Panggang delta erosi hidrolik ke data/erosion.bin (dibuat oleh kode ini, bukan aset luar).
import { heightBase } from '../src/world.js';
import { fbm } from '../src/noise.js';
import { runErosion, packErosion, setErosion, erosionSample } from '../src/erosion.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const t = Date.now();
// pass kasar: grid 20 m, kuas besar -> couloir besar dan jarang
const coarse = runErosion(heightBase, { nx: 560, drops: 60000, seed: 3, p: { radius: 3, erode: 0.045, capacity: 2.2 }, mask: (x, z) => Math.min(1, Math.max(0, 0.55 + 1.4 * fbm(x / 2600, z / 2600, 3, 56))) });
const cDelta = coarse;
setErosion(cDelta);
const withCoarse = (x, z) => heightBase(x, z) + erosionSample(x, z);
// pass halus di atas hasil kasar, lebih sedikit droplet -> alur kecil tidak seragam
const fine = runErosion(withCoarse, { nx: 1400, drops: 90000, seed: 7, p: { radius: 3, erode: 0.05 }, mask: (x, z) => Math.min(1, Math.max(0, 0.5 + 1.6 * fbm(x / 1300, z / 1300, 3, 55))) });
// gabungkan: delta total = kasar (diinterpolasi ke grid halus) + halus
setErosion(cDelta);
for (let j = 0; j < fine.nz; j++) for (let i = 0; i < fine.nx; i++) fine.delta[j * fine.nx + i] += erosionSample(fine.x0 + i * fine.c, fine.z0 + j * fine.c);
const er = fine;
mkdirSync(new URL('../data', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/erosion.bin', import.meta.url), Buffer.from(packErosion(er).buffer));
let mn = 0, mx = 0; for (const v of er.delta) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
console.log('baked', er.nx, 'x', er.nz, 'cell', er.c.toFixed(2), 'm, delta', mn.toFixed(1), mx.toFixed(1), ((Date.now() - t) / 1000).toFixed(1) + 's');
