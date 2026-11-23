# Cook ledger: gunung-3d

Copy this to `cook/ROUNDS.md` at the start of a run. Keep the header current. Add one round entry per round, newest at the bottom. Label every number as measured or eyeballed.

Started: 2026-11-23 14:28 WIB
Time: floor 8h | cap none
Bar: composition 99.9 | light 99.9 | color 99.9 | materials 99.9 | detail 99.9 | motion 9/10
Calibration offset: none yet
Usage: 5h window, about 20% per hour, never 100%
Gate: stills approved no | final render not started
Best so far: none yet

## Decisions

Made without asking, one line each.
- 14:28 Mulai tanpa referensi, karena tidak ada gambar terlampir dan user menjawab "ya lanjut" (semua default). Target ditulis di SHOTS.md.
- 14:28 Project di ~/Projects/gunung-3d, karena default intake nomor 2.
- 14:40 Render memakai Google Chrome sistem dengan --use-angle=metal, karena Chromium headless bawaan tidak punya WebGL2 tanpa flag itu. Chrome sistem terbukti memberi ANGLE Metal M1 dan EXT_color_buffer_float.

## User feedback inbox

Exact words. Close an item only when a still or clip proves it.
- (kosong)

---

## Round 01

Time: 14:28 to 15:10 | total elapsed 0.7h
Usage: not readable
Focus: S01 semua dimensi, karena ini build pertama (harness + scene dasar).

Changes:
- Harness: tools/render.mjs (Chrome headless ANGLE Metal, akumulasi 16 sub-frame ping-pong Float32), tools/mapdump.mjs, tools/stats.py.
- Dunia: lembah dengan danau, dua punggung bukit berhutan, dinding massif dan horn 3144 m (p-norm uplift + erosion fbm + ridged).
- Atmosfer fisik (Rayleigh, Mie, ozon, kabut lembah) dipakai bersama oleh langit dan perspektif udara. Env PMREM dari langit.
- Danau: reflector tanpa oblique clipping (memotong far plane dengan log depth) + discard di bawah air.
- Bug besar yang diperbaiki: winding terrain terbalik, smax menggelembungkan dasar lembah, normal cermin dari sumbu Z mesh, blending Float32 tidak didukung.

Stills: `cook/stills/r01/` | Side by side: tidak ada (tanpa referensi)

Scores, eyeballed: critic median, no calibration (2 critics: opus, sonnet)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 52 | 30 | 39 | 24 | 24 | n/a | first |

Raw critic scores: A 42/22/30/18/20, B 62/38/48/30/28 (selisih >10, tapi keduanya sepakat urutan kelemahan)
Own score (logged, never decides): 45/35/45/35/35

Measured (command and result):
- tools/stats.py r01/S01.png: saturasi per baris 0.41 0.33 0.74 0.52, kecerahan 0.78 0.63 0.30 0.39 (setengah bawah gelap dan jenuh biru)
- render: 23.2 s untuk 16 sub-frame di 1920x1080, 7.8 juta segitiga terrain, 137.770 pohon

Not checked this round:
- S02 sampai S04 belum dibangun (depth over breadth).

Top gaps from critics:
1. S01 muka gunung: tercoreng vertikal (baris mesh terlalu jarang di lereng curam pada jarak 6 km) dan noda biru dari noise normal. Perlu normal per piksel dari heightfield yang sama, alur couloir, salju di cekungan, batu gelap di tebing.
2. S01 cahaya: terbaca siang hari. Perlu matahari rendah dari samping, sisi terang jingga, bayangan biru, puncak menyala.
3. S01 hutan dan pantai: massa biru tua tanpa siluet, garis pohon dan pantai lurus. Latar depan kosong, puncak tepat di tengah.

Progress note sent: 15:12
Stop check: bar no | floor no (0.7h/8h) | stills approved no | final checked no -> next round
Next focus: material dan detail gunung (normal per piksel dari heightfield GLSL, mesh lebih rapat di 2,5 sampai 9,5 km), cahaya golden hour, geser horn ke sepertiga kanan.
