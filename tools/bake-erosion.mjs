// Panggang delta erosi hidrolik ke data/erosion.bin (dibuat oleh kode ini, bukan aset luar).
import { heightBase } from '../src/world.js';
import { runErosion, packErosion } from '../src/erosion.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const t = Date.now();
const er = runErosion(heightBase, { nx: 1400, drops: 400000 });
mkdirSync(new URL('../data', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/erosion.bin', import.meta.url), Buffer.from(packErosion(er).buffer));
let mn = 0, mx = 0; for (const v of er.delta) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
console.log('baked', er.nx, 'x', er.nz, 'cell', er.c.toFixed(2), 'm, delta', mn.toFixed(1), mx.toFixed(1), ((Date.now() - t) / 1000).toFixed(1) + 's');
