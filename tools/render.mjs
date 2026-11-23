// Render still offline lewat Chrome headless (ANGLE Metal).
// node tools/render.mjs --round 1 --shots S01,S02 [--spp 16] [--w 1920 --h 1080] [--q high] [--extra "exposure=1.1"]
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.concat([[v.slice(2), arr[i + 1]]]) : a), []));
const root = resolve(new URL('..', import.meta.url).pathname);
const round = String(args.round || 0).padStart(2, '0');
const shots = (args.shots || 'S01').split(',');
const w = +(args.w || 1920), h = +(args.h || 1080), spp = +(args.spp || 16), q = args.q || 'high';
const outDir = args.out || join(root, 'cook/stills', 'r' + round);
await mkdir(outDir, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) throw new Error('outside');
    const body = await readFile(p.endsWith('/') ? p + 'index.html' : p);
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--disable-renderer-backgrounding'],
});
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('console', (m) => { const t = m.text(); if (t.startsWith('[gunung]') || m.type() === 'error' || m.type() === 'warning') console.log(shot, t.slice(0, 400)); });
  page.on('pageerror', (e) => console.log(shot, 'PAGEERROR', e.message));
  const extra = args.extra ? '&' + args.extra : '';
  const url = `http://127.0.0.1:${port}/index.html?shot=${shot}&w=${w}&h=${h}&spp=${spp}&q=${q}&offline=1${extra}`;
  const t = Date.now();
  await page.goto(url, { waitUntil: 'commit', timeout: 0 });
  await page.waitForFunction(() => window.__done || window.__error, null, { timeout: 0, polling: 500 });
  const err = await page.evaluate(() => window.__error);
  if (err) { console.log(shot, 'ERROR', err); await page.close(); continue; }
  const data = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  const mean = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(document.querySelector('canvas'), 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; });
  if (mean < 2) console.log(shot, 'WARNING gambar hitam (rata-rata', mean.toFixed(2), ') kemungkinan konteks GPU hilang');
  const file = join(outDir, `${shot}.png`);
  await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
  const stats = await page.evaluate(() => window.__stats);
  console.log(shot, 'saved', file, `${((Date.now() - t) / 1000).toFixed(1)}s`, JSON.stringify(stats));
  await page.close();
}
await browser.close();
server.close();
