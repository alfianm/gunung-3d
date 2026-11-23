// Render adegan video dari tools/scenes.json ke cook/video/<nama>/fNNNN.jpg, lalu gabungkan.
// node tools/video.mjs [--scenes a,b] [--spp 16] [--q high] [--every 1] [--w 1920 --h 1080] [--out cook/video] [--extra "tiles=2"]
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.concat([[v.slice(2), arr[i + 1]]]) : a), []));
const root = resolve(new URL('..', import.meta.url).pathname);
const all = JSON.parse(readFileSync(join(root, 'tools/scenes.json'), 'utf8'));
const pick = args.scenes ? args.scenes.split(',') : all.map((s) => s.name);
const w = +(args.w || 1920), h = +(args.h || 1080), spp = +(args.spp || 16), q = args.q || 'high', every = +(args.every || 1);
const outRoot = resolve(args.out || join(root, 'cook/video'));
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer(async (req, res) => {
  try { const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); const b = await readFile(p); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--disable-renderer-backgrounding'] });
async function runScene(sc, dir, frames) {
  let start = 0;
  while (existsSync(join(dir, `f${String(start).padStart(4, '0')}.jpg`))) start += every;
  if (start >= frames) return 'lengkap';
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || t.startsWith('[gunung]')) console.log(sc.name, t.slice(0, 200)); });
  page.on('pageerror', (e) => console.log(sc.name, 'PAGEERROR', e.message));
  let failed = false, last = Date.now();
  await page.exposeFunction('__saveFrame', async (k, data) => {
    // frame hitam (konteks GPU hilang) berukuran sangat kecil: jangan disimpan, ulangi halaman
    if (data.length < 30000) { failed = true; return false; }
    await writeFile(join(dir, `f${String(k).padStart(4, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    const now = Date.now();
    if (k % 30 === 0 || every > 1) console.log(sc.name, 'frame', k, '/', frames, `${((now - last) / 1000).toFixed(1)}s`);
    last = now;
    return true;
  });
  await page.addInitScript((s) => { window.__scene = s; }, { ...sc, frames, every, start });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?w=${w}&h=${h}&spp=${spp}&q=${q}&offline=1${args.extra ? '&' + args.extra : ''}`, { waitUntil: 'commit', timeout: 0 });
  await page.waitForFunction(() => window.__done || window.__error, null, { timeout: 0, polling: 1000 });
  await page.close();
  return failed ? 'gagal' : 'ok';
}

for (const name of pick) {
  const sc = all.find((s) => s.name === name);
  const dir = join(outRoot, name);
  await mkdir(dir, { recursive: true });
  const frames = Math.round(sc.seconds * (sc.fps || 30));
  const t0 = Date.now();
  for (let tries = 0; tries < 8; tries++) {
    const r = await runScene(sc, dir, frames);
    if (r !== 'gagal') break;
    console.log(name, 'konteks GPU hilang, mengulang dari frame terakhir yang tersimpan');
  }
  console.log(name, 'selesai', ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
await browser.close(); server.close();
