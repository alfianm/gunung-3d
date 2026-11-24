# Gunung 3D

Pemandangan gunung alpen yang dibuat seluruhnya dengan kode di three.js 0.170 (WebGL2): danau, hutan cemara, padang rumput, batu, dan puncak bersalju saat golden hour. Tidak ada aset eksternal sama sekali. Semua mesh, tekstur, dan shader dibuat secara prosedural.

## Menjalankan

```bash
npm install
npx http-server -p 8080 .   # atau server statis apa pun
```

Buka `http://localhost:8080/index.html?shot=S01`. Seret untuk melihat sekeliling dan gulir untuk zoom. Gambar akan makin halus selama kamera diam. Pilihan shot: `S01` (danau), `S02` (punggung bukit), `S03` (padang rumput), `S04` (telefoto puncak).

Parameter URL yang berguna: `exposure=0.72`, `maxspp=48`, `q=low|med|high`, `nowater`, `notrees`, `norocks`.

## Render offline

Kualitas akhir berasal dari render offline lewat Chrome headless (ANGLE Metal), dengan akumulasi sub-frame dan jitter Halton.

```bash
node tools/render.mjs --round 12 --shots S01,S02,S03,S04 --spp 16 --q high
node tools/video.mjs --spp 4 --q high --extra "tiles=2&refl=0.5"
```

Frame video tersimpan di `cook/video/<adegan>/`, dan render bisa dilanjutkan dari frame terakhir kalau terputus. Urutan adegan dan gerak kamera ada di `tools/scenes.json`. Gabungkan menjadi MP4 dengan `sh tools/encode.sh` (hasil di `cook/final/gunung-3d.mp4`).

## Isi

| File | Isi |
|---|---|
| `src/world.js` | Heightfield: uplift, erosi fbm, punggung tajam, danau, peta matahari dan AO, sebaran pohon |
| `src/erosion.js`, `tools/bake-erosion.mjs` | Erosi hidrolik droplet dua skala, di-bake ke `data/erosion.bin` |
| `src/glsl.js` | Noise, atmosfer fisik (Rayleigh, Mie, ozon, kabut lembah), port heightfield ke GLSL |
| `src/terrain.js` | Grid terrain berpusat di kamera, normal per piksel, material batu dan salju |
| `src/sky.js` | Langit dan awan dengan atmosfer yang sama dengan perspektif udara |
| `src/water.js`, `src/mirror.js` | Danau: pantulan, riak, refraksi dasar, batu terendam |
| `src/trees.js`, `src/grass.js`, `src/rocks.js` | Cemara instanced dua LOD, rumpun rumput, batu granit prosedural |
| `src/post.js` | Akumulasi sub-frame per ubin, ACES, sRGB |
| `cook/` | Log pengerjaan: brief, daftar shot, catatan setiap putaran, still |

## Angka jujur

Diukur di Apple M1 dengan RAM 8 GB:
- Frame 1920x1080, 16 sub-sampel, 6x6 ubin, kualitas high: sekitar 85 detik per frame, ditambah sekitar 40 sampai 50 detik membangun dunia sekali per halaman.
- Frame video 1920x1080, 4 sub-sampel, 2x2 ubin, pantulan setengah resolusi: 6,5 detik per frame (telefoto tanpa danau) sampai 15 detik per frame (adegan danau).
- Video final: 9 adegan, 1785 frame, 59,5 detik, 1080p 30fps H.264, 107 MB. Total waktu render 21.424 detik (sekitar 6 jam) termasuk render ulang satu adegan.
- Demo interaktif 1280x720: 8 sampel pertama dalam 12,1 detik.

Penilaian kualitas oleh tiga kritikus AI tanpa konteks (median, skala 0 sampai 100, 100 = tidak bisa dibedakan dari foto lanskap profesional):

| Shot | Komposisi | Cahaya | Warna | Material | Detail |
|---|---|---|---|---|---|
| S01 | 70 | 52 | 56 | 40 | 44 |
| S02 | 45 | 55 | 50 | 30 | 30 |
| S03 | 35 | 40 | 40 | 25 | 22 |
| S04 | 50 | 55 | 50 | 30 | 35 |

Target brief adalah 99,9, jadi semua dimensi masih jauh di bawahnya. Kelemahan utama yang disebut semua kritikus: salju yang bergumpal, batu tanpa lapisan dan retakan, latar depan rumput S03 yang terlalu gelap, dan langit tanpa gradasi hangat di horizon.

## Prompt asli

> buatkan pemandangan gunung 3D pakai three.js yang mirip gambar ini, minimal 8 jam

Gambar yang dimaksud tidak terlampir, jadi target tampilan ditulis di `cook/SHOTS.md`.

## Kredit

Dibuat dengan three.js (MIT) dan Playwright (Apache 2.0) untuk render offline. Kode ditulis oleh Claude Opus 5.5 lewat Claude Code dengan skill cook.
