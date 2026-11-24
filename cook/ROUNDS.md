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

## Round 02

Time: 15:12 to 15:20 (jam dinding) | total elapsed 0.9h
Usage: not readable
Focus: S01 material dan detail gunung (skor terendah putaran 1), lalu cahaya.

Changes:
- Fungsi tinggi diporting ke GLSL (selisih maks 3 mm terhadap JS, diukur tools/test/hcheck.html). Normal dan kelengkungan per piksel dari heightfield, LOD oktaf per ukuran piksel.
- Salju berdasarkan kemiringan + kelengkungan (couloir dan cekungan menahan salju, punggungan cembung bersih). Batu gelap di tebing.
- Mesh: pita 2,5 sampai 9,5 km dengan 1600 baris (spasi 2 sampai 8 m), sudut pandang dipersempit.
- Matahari az 265, el 6,5. Horn digeser ke sepertiga kanan. Batu latar depan, danau dangkal di tepi, dasar danau terlihat lewat air dengan penyerapan per kanal.
- Render per ubin 4x4 (konteks WebGL hilang karena watchdog GPU), kamera cermin dengan offset frustum dicerminkan.

Stills: `cook/stills/r02/`

Scores, eyeballed: critic median, no calibration (2 critics: opus, sonnet)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 66 | 48 | 45 | 39 | 41 | n/a | +14 +18 +6 +15 +17 |

Raw critic scores: A 52/38/35/28/30, B 80/58/55/50/52
Own score (logged, never decides): 60/45/45/45/50

Measured (command and result):
- tools/stats.py r02/S01.png: saturasi per baris 0.47 0.51 0.72 0.63, kecerahan 0.72 0.53 0.32 0.35
- render: 29.4 s untuk 16 sub-frame 1920x1080 dalam 16 ubin

Top gaps from critics:
1. Cahaya dan white balance: terbaca blue hour, langit kobalt datar tanpa awan, tidak ada kehangatan di bawah garis salju.
2. Batu latar depan: blob halus tanpa retakan, lumut kerak, garis basah, atau kontak dengan air.
3. Hutan dan garis pantai: massa biru tua, tepi atas lurus, tidak ada pantai kerikil, tidak ada siluet tajuk.
4. Air: bagian tengah datar gelap. Puncak terlalu mepet ke tepi atas.

Progress note sent: 15:22
Stop check: bar no | floor no | stills approved no | final checked no -> next round
Next focus: cahaya dan warna (awan tinggi yang terkena cahaya, white balance hangat, matahari lebih rendah), framing lebih lebar, pantai kerikil, batu bersudut, hutan.

## Round 03

Time: 15:20 to 15:24 (jam dinding) | total elapsed 0.95h
Usage: not readable
Focus: S01 cahaya dan warna (golden hour), karena dua kritikus menempatkannya sebagai celah pertama di putaran 2.

Changes:
- Hamburan ganda di atmosfer dikoreksi (sekitar 12 kali terlalu kuat, menenggelamkan permukaan gelap). Awan cirrus dan altocumulus di 5,6 km. White balance hangat (1.06, 1, 0.88). Matahari el 5,5.
- Teras batuan halus di zona tinggi (JS dan GLSL, selisih 3 mm). Pantai kerikil, AO kanopi hutan, variasi warna pohon (larch, pohon mati). Batu dengan creased normals. FOV 44.

Stills: `cook/stills/r03/`

Scores, eyeballed: critic median, no calibration (2 critics: opus, sonnet)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 70 | 55 | 57 | 42 | 47 | n/a | +4 +7 +12 +3 +6 |

Raw critic scores: A 68/60/58/45/48, B 72/50/55/38/45
Own score (logged, never decides): 68/60/60/50/55

Measured (command and result):
- tools/stats.py r03/S01.png: saturasi per baris 0.41 0.22 0.28 0.30, kecerahan 0.47 0.30 0.13 0.24 (pita hutan 0.13, hitam terlalu pekat)
- render: 31.3 s untuk 16 sub-frame 1920x1080

Top gaps from critics:
1. Batu latar depan: blob halus, tidak ada bagian terendam yang memudar, tidak ada garis basah atau kontak dengan air, dasar danau tidak terlihat.
2. Garis pantai lurus rata dengan strip abu-abu seragam.
3. Langit kobalt jenuh tanpa gradasi hangat di cakrawala, awan putih abu-abu tanpa sisi terang jingga.
4. Batu puncak seperti lilin meleleh dan cokelat seperti batu pasir. Pita hutan terlalu hitam, kabut jarak kurang.

Progress note sent: 15:26
Stop check: bar no | floor no | stills approved no | final checked no -> next round
Next focus: material (batu bersudut + bagian terendam di shader air + kerikil voronoi + cincin kontak), garis pantai tidak beraturan, langit lebih pucat dan hangat di cakrawala, awan terang jingga, angkat hitam, batu puncak lebih abu dan bertekstur patahan.

## Round 04

Time: 15:24 to 15:29 (jam dinding) | total elapsed 1.0h
Usage: not readable
Focus: S01 material (batu latar depan, air), karena terendah di putaran 3.

Changes:
- Batu granit: 15 bidang potong, creased normals, bintik mika dan kuarsa, retakan tipis jarang, lumut kerak bertepi tegas, pita basah dengan kekasaran rendah.
- Shader air: batu terendam sebagai dasar dangkal, kerikil voronoi di dekat kamera.
- Garis pantai lebih bergelombang (JS dan GLSL), pantai kerikil hanya di sebagian tepi. Aerosol Mie sebagai uniform (1.1e-5). Patahan anisotropik di normal batu puncak. Exposure 0.72, angkat bayangan 1.7.

Stills: `cook/stills/r04/`

Scores, eyeballed: critic median, no calibration (3 critics: opus, sonnet, haiku; ditambah karena selisih >10)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 60 | 52 | 55 | 40 | 38 | n/a | -10 -3 -2 -2 -9 (median 3 kritikus, tidak sebanding langsung dengan median 2) |

Raw critic scores: A 60/42/45/32/38, B 82/62/66/48/50, C 58/52/55/40/36
Own score (logged, never decides): 68/58/60/52/55

Measured (command and result):
- tools/stats.py r04/S01.png: saturasi per baris 0.41 0.25 0.33 0.29, kecerahan 0.54 0.36 0.17 0.30
- render: 33.4 s untuk 16 sub-frame, peta 11 s

Top gaps from critics:
1. Batu puncak (titik fokus): kulit keriput / noise meleleh, tidak ada arête tajam, pita tebing, atau bayangan jatuh; salju tersebar seperti bintik.
2. Langit: biru jenuh sampai ke punggungan; awan rata 2D tanpa sisi bawah gelap dan tepi terang.
3. Hutan hitam seragam dengan tepi lurus; batu latar depan masih seperti plastik; pantulan hutan berubah jadi toska keruh.

Progress note sent: 15:31
Stop check: bar no | floor no | stills approved no | final checked no -> next round
Next focus: struktur puncak (arête, oktaf halus diredam, peta matahari detail 5 m, salju dari normal makro), toska air dikurangi, awan bervolume, langit lebih pucat, hutan diangkat.

## Round 05

Time: 15:29 to 15:38 (jam dinding) | total elapsed 1.2h
Usage: not readable
Focus: S01 material puncak (celah pertama semua kritikus di putaran 4).

Changes:
- Arête (lipatan abs-noise 750 m) dan oktaf erosi halus diredam (persistensi 0,42 setelah oktaf 4), JS dan GLSL (selisih 3,5 mm).
- Peta matahari detail massif 2048x1210 (5,4 m per texel). Salju dari normal makro 15 sampai 40 m + kelengkungan makro. Noda vertikal searah garis jatuh.
- Air: hamburan 3x lebih rendah, tambal angin. Aerosol 1,8e-5, awan dengan bayangan diri semu. Batu lebih bersudut. render.mjs: goto menunggu commit (timeout 30 s saat build peta).

Stills: `cook/stills/r05/`

Scores, eyeballed: critic median, no calibration (3 critics: opus, sonnet, haiku)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 70 | 58 | 56 | 40 | 44 | n/a | +10 +6 +1 0 +6 |

Raw critic scores: A 70/52/56/40/44, B 80/62/66/52/55, C 70/58/55/34/42
Own score (logged, never decides): 70/60/60/52/58

Measured (command and result):
- tools/stats.py r05/S01.png: saturasi per baris 0.40 0.26 0.34 0.30, kecerahan 0.54 0.35 0.18 0.29
- render: 56 s untuk 16 sub-frame (termasuk peta detail 2 s)

Top gaps from critics:
1. Puncak: tekstur noise seragam seperti foil kusut / lilin meleleh; salju bercak bertepi keras.
2. Langit kobalt jenuh tanpa gradasi hangat, awan putih tanpa sisi bawah hangat; terminator matahari lemah.
3. Garis pantai lurus dengan strip pucat, hutan seperti karpet noise hampir hitam; batu latar depan terlihat low-poly.

Progress note sent: 15:40
Stop check: bar no | floor no | stills approved no | final checked no -> next round
Next focus: batasi oktaf normal puncak (bidang besar, bukan foil), hamparan salju lebih besar bertepi lembut, awan lebih redup dan hangat, langit lebih pucat, pantai pucat dihapus, angkat bayangan lebih kuat, batu dengan displacement kaya.

## Round 06

Time: 15:38 to 15:46 (jam dinding) | total elapsed 1.3h
Usage: not readable
Focus: S01 material puncak (foil/lilin).

Changes:
- Batas panjang gelombang normal tumbuh dengan jarak (9 piksel di atas 3 km), noise patahan dihapus (menimbulkan pola sisik).
- Erosi hidrolik droplet (400 ribu droplet, grid 8 m, kuas radius 4) dipanggang ke data/erosion.bin oleh tools/bake-erosion.mjs; dibaca JS dan GLSL dengan bilinear identik (selisih 3,5 mm di 108 titik).
- Aerosol 2,6e-5, awan lebih redup dan hangat, pantai pucat dihapus, angkat bayangan 2,4, distorsi pantulan setengahnya, batu dengan displacement ridged.
- Mode interaktif progresif di index.html (tanpa ?offline).

Stills: `cook/stills/r06/`

Scores, eyeballed: critic median, no calibration (3 critics)

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 66 | 52 | 55 | 38 | 40 | n/a | -4 -6 -1 -2 -4 |

Raw critic scores: A 66/48/54/38/40, B 80/62/66/42/45, C 58/52/55/33/38
Own score (logged, never decides): 72/60/60/58/60 (lebih tinggi dari kritikus; bukan penentu)

Measured (command and result):
- tools/stats.py r06/S01.png: saturasi per baris 0.42 0.34 0.45 0.36, kecerahan 0.59 0.42 0.23 0.34
- erosi: delta -174,5 sampai +65,3 m, 10,3 s di Node

Top gaps from critics:
1. Puncak: sirip vertikal paralel berukuran sama, salju seperti taburan garam; butuh bidang tebing besar, salju yang mengumpul.
2. Langit biru siang tidak cocok dengan alpenglow; awan coretan tanpa tepi terang.
3. Pantulan: pita toska di bawah garis pantai tanpa pantulan hutan; pantai lurus; batu masih blob.

Decisions:
- 15:47 Putaran 6 tidak menaikkan skor. Bukan dikembalikan ke putaran 5, karena struktur erosi adalah dasar yang benar; arah berikutnya: salju lebih banyak dan erosi multi-skala.

Progress note sent: 15:48
Stop check: bar no | floor no | stills approved no | final checked no -> next round
Next focus: puncak bersalju (garis salju turun, normal salju dihaluskan), erosi dua skala, matahari az 215, awan dikurangi, hamburan air lebih rendah.

## Round 07

Time: 15:47 to 15:52 (jam dinding) | total elapsed 1.4h
Focus: S01 puncak bersalju + langit.
Changes: erosi dua skala (kasar 20 m + halus 8 m), garis salju 980 m, salju di lereng lebih curam di ketinggian, normal salju condong ke normal makro, matahari az 222 el 5, awan dikurangi jadi satu coretan, hamburan air setengahnya. Mode interaktif diuji: 8 sampel pertama 12,1 s (termasuk build), 8 berikutnya 7,8 s di 1280x720 (measured, tools/test/interactive.mjs).
Stills: `cook/stills/r07/`

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 70 | 56 | 58 | 40 | 45 | n/a | +4 +4 +3 +2 +5 |

Raw: A 70/56/58/42/48, B 80/58/62/40/42, C 58/52/55/40/45. Own: 74/62/62/58/60.
Measured: stats.py saturasi 0.45 0.36 0.50 0.33, kecerahan 0.62 0.49 0.22 0.38.
Top gaps: (1) salju dan batu sama krem, bayangan salju tidak biru, salju terbaca pasir; (2) alur vertikal seragam tanpa pita tebing; (3) langit biru rata, garis pantai lurus, hutan datar, batu blob dengan halo di air.
Stop check: bar no | floor no | approved no -> next round
Next focus: pisahkan salju (putih terang, bayangan biru) dari batu (gelap), WB netral, bounce hangat dikurangi, pita tebing, halo batu dihapus.

## Round 08 dan 09

Time: 15:52 to 16:02 (jam dinding) | total elapsed 1.6h
Changes r08: salju putih terang vs batu gelap (albedo batu 0.11 sampai 0.22, salju 0.90), WB hampir netral (1.02, 1, 0.97), bounce hangat 0.12, pita tebing lebih kuat, halo batu terendam dikecilkan, erosi halus 90 ribu droplet.
Changes r09: matahari az 245 el 4.5 (cahaya samping), bintik salju dihapus, erosi halus 50 ribu droplet erode 0.05, pertajam relief batu (Nh + (Nh - Nm) * 0.9), blur delta 1 pass, kabut lembah 3.4e-5 / 1100 m, pantulan x0.82, variasi ukuran dan kepadatan pohon.
Stills: `cook/stills/r08/`, `cook/stills/r09/`

| Shot | Comp | Light | Color | Materials | Detail | Motion | round |
|---|---|---|---|---|---|---|---|
| S01 | 68 | 52 | 55 | 38 | 40 | n/a | r08 (A 68/52/55/38/44, B 78/62/66/42/40, C 62/44/55/33/36) |
| S01 | 70 | 54 | 57 | 38 | 40 | n/a | r09 (A 70/54/57/38/44, B 82/55/58/42/40, C 60/38/45/35/40) |

Measured: r09 stats.py saturasi 0.47 0.38 0.54 0.43, kecerahan 0.59 0.44 0.23 0.35.
Top gaps: (1) puncak seperti tanah liat dengan alur seragam, tanpa strata; (2) langit biru rata, kontradiksi WB (hangat = salju krem, netral = blue hour); (3) dasar danau berpola ubin voronoi, pantai lurus, hutan datar.
Decisions:
- 16:03 Kontradiksi WB diselesaikan secara fisik: hamburan ganda kini diwarnai transmitansi matahari (cakrawala hangat ke segala arah), WB tetap netral, matahari el 3.5.
Stop check: bar no | floor no (1.6h/8h) | approved no -> next round

## Round 10

Time: 16:02 to 16:12 (jam dinding) | total elapsed 1.7h
Changes: hamburan ganda diwarnai transmitansi matahari (cakrawala hangat), matahari el 3.5, strata halus, erosi dengan masker noise (tidak seragam), dasar danau tanpa ubin voronoi. Render tinggi: 6x6 ubin dan mesh 1700 kolom (konteks GPU hilang dan gambar hitam saat memori bebas Mac sekitar 300 MB); render.mjs kini memperingatkan gambar hitam.
Stills: `cook/stills/r10/`

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 70 | 52 | 56 | 40 | 42 | n/a | 0 -2 -1 +2 +2 |

Raw: A 70/52/56/40/45, B 80/62/68/45/40, C 62/48/55/38/42. Own: 74/62/62/58/60.
Measured: stats.py saturasi 0.44 0.32 0.46 0.41, kecerahan 0.57 0.38 0.19 0.32; render 4 s untuk 16 sub-frame setelah build 82 s (build peta melambat karena tekanan memori).
Top gaps: puncak seperti lilin/tanah liat dengan sirip seragam dan salju bergumpal; langit tanpa pita hangat; hutan datar tanpa siluet pohon di tepi; garis pantai lurus; batu blob; dasar danau "berfaset".
Decisions:
- 16:13 S01 datar 4 putaran (r07 sampai r10 sekitar 70/55/57/40/42). Fokus bergeser ke elemen yang ada di semua shot (siluet hutan dan garis pantai), lalu S02 sampai S04 dan harness video, karena deliverable video butuh adegan baru tiap 6 sampai 7 detik. S01 akan dipoles lagi setelah semua shot ada.
Stop check: bar no | floor no (1.7h/8h) | approved no -> next round
Best so far: round 10 (`cook/stills/r10/`), commit 1825dca

## Round 11 (breadth: S02 sampai S04 + harness video)

Time: 16:13 to 16:56 (jam dinding) | total elapsed 2.5h
Changes: S02 (punggung bukit kiri, 30 derajat), S03 (padang alpen di atas batas pohon, lokasi dicari otomatis dengan uji garis pandang), S04 (telefoto 14 derajat), rumput instanced (90 ribu rumpun dalam 70 m), tidak ada pohon dalam 12 m dari kamera, opsi agl kamera. Variasi kecerahan antarpohon. Harness video tools/video.mjs (build sekali per adegan, interpolasi kamera, JPEG per frame, resume, deteksi frame hitam lalu ulang halaman) dan 9 adegan di tools/scenes.json (sekitar 60 s).
Stills: `cook/stills/r11/` (S01 sampai S04, all.jpg) | Contact sheet video uji: `cook/stills/dbg/contact.jpg`
Measured: frame video uji 640x360 4 spp: 4 sampai 6 s per frame setelah build 18 sampai 27 s per adegan. Still tinggi 1080p: 70 sampai 120 s termasuk build.
Not checked this round: kritikus untuk S02 sampai S04 (belum dijalankan).
Decisions:
- 16:57 Gate: still S01 sampai S04 dikirim ke user untuk persetujuan sebelum render final. Sambil menunggu, lanjut memoles S01 dan adegan rumput.
- 17:05 Uji A/B buta batu latar depan: kritikus opus memilih tanpa batu (+3), sonnet memilih dengan batu (+3). Batu dipertahankan (komposisi 70-72 vs 60-61). Keduanya menyebut goresan berputar di pantulan: oktaf riak 28 m dibuang, riak dibuat memanjang horizontal, distorsi 0.012.

## Round 12

Time: 16:57 to 17:12 (jam dinding) | total elapsed 2.7h
Changes: uji A/B batu (dipertahankan), riak air tanpa oktaf 28 m, riak memanjang horizontal, distorsi pantulan 0.012. Framing adegan 08_rumput diperbaiki.
Stills: `cook/stills/r12/`, A/B: `cook/stills/r12b/`

| Shot | Comp | Light | Color | Materials | Detail | Motion | vs last round |
|---|---|---|---|---|---|---|---|
| S01 | 70 | 52 | 56 | 40 | 44 | n/a | 0 0 0 0 +2 |

Raw: A 70/52/56/40/44, B 80/62/66/52/55, C 58/42/55/35/40.
Measured: stats.py saturasi 0.44 0.32 0.47 0.41, kecerahan 0.57 0.38 0.19 0.32.
Top gaps (konsisten 6 putaran): puncak seperti tanah liat dengan sirip seragam; tidak ada cahaya hangat di luar puncak (terbaca senja); hutan datar dan pantai lurus; batu latar depan.
Gate: still S01 sampai S04 dikirim 16:57, belum ada jawaban user. Render final belum dimulai.
Stop check: bar no | floor no (2.7h/8h) | approved no | final no -> lanjut setelah jawaban user atau perintah lanjut
Best so far: round 12, commit terakhir.

## Gate: disetujui

- 19:50 User membalas "setuju" atas still S01 sampai S04 (r11/all.jpg, r12/S01.png). Render final dimulai: `node tools/video.mjs --spp 16 --q high` (1920x1080, 9 adegan, 1800 frame), log di cook/video/render.log.

### Kritikus S02 sampai S04 (still r11, pertama kali)

| Shot | Comp | Light | Color | Materials | Detail |
|---|---|---|---|---|---|
| S02 | 45 | 55 | 50 | 30 | 30 |
| S03 | 35 | 40 | 40 | 25 | 22 |
| S04 | 50 | 55 | 50 | 30 | 35 |

Raw (A opus, B sonnet, C opus): S02 40/55/50/30/25, 55/62/55/35/38, 45/55/50/28/30. S03 30/35/35/25/20, 38/40/40/35/32, 35/40/40/25/22. S04 50/55/50/28/30, 62/60/52/42/45, 50/55/50/30/35.
Top gaps (ketiga kritikus sepakat): salju bergumpal seperti totol macan dari noise berambang, batu tercoreng tanpa strata dan rekahan (akar masalah di semua shot); S03 latar depan rumput hampir hitam tanpa batu dan hutan tengah; S02 bukan panorama berlapis; langit biru rata tanpa gradasi hangat di horizon; pola dither di dinding kiri.

### Render final: perbaikan pipeline

- 19:53 Render pertama (16 spp, 6x6 ubin) kehilangan konteks GPU di setiap frame kedua. Log diagnostik: konteks hilang saat toDataURL, karena antrean GPU menumpuk (requestAnimationFrame di headless tidak menunggu GPU). Perbaikan: baca 1 piksel dari RT setelah setiap ubin untuk sinkronisasi. Sesudahnya stabil.
- Koreksi angka lama: "render 4 s untuk 16 sub-frame" di putaran sebelumnya hanya mengukur pengiriman perintah. Waktu nyata setelah sinkronisasi: sekitar 85 s per frame 1080p high 16 spp (6x6 ubin), 90 s dengan 2x2 ubin (jadi bukan terikat verteks).
- Diukur: 4 spp, 2x2 ubin, pantulan setengah resolusi = 14,5 s per frame (frame 1 sampai 4 adegan 01_danau). Perbandingan visual dengan still r12 S01 (16 spp): perbedaan tidak terlihat pada crop air dan hutan (scratchpad cmp_crop.jpg).
- Keputusan 20:25: render final dengan `--spp 4 --q high --extra "tiles=2&refl=0.5"`. Perkiraan 1800 x 14,5 s + build 9 x 1 menit = sekitar 7,5 jam.

## Ship

Time: render final 20:18 sampai 03:44, encode 03:50 sampai 04:00 | total elapsed sekitar 13,5 jam jam dinding
- Waktu render per adegan (diukur, detik): 01_danau 3125, 02_puncak 1276, 03_punggung 2570, 04_padang 2645 (dibuang), 05_tepi 2979, 06_lembah 2733, 07_sisi 1303, 08_rumput 2805, 09_akhir 2643, 04_padang ulang 1990. Total terpakai 21.424 s.
- 22:58 Cacat ditemukan saat cek frame: di 04_padang rumput menipis karena kamera bergeser 57 m dari pusat sebaran rumput. Perbaikan: rumput disebar di sepanjang lintasan kamera (150 ribu rumpun), adegan dirender ulang. Frame lama di cook/video_bad/.
- Tidak ada frame hitam (semua JPEG di atas 100 KB), tidak ada konteks GPU hilang setelah sinkronisasi per ubin.
- Encode pertama (concat demuxer) menghasilkan 1786 frame dan yuvj420p; diganti urutan symlink + konversi ke rentang tv. Hasil final: `cook/final/gunung-3d.mp4`, 1920x1080, 30 fps, 1785 frame (= 210 + 7 x 195 + 210), 59,5 s, yuv420p, 107 MB. Kecerahan rata-rata frame pertama MP4 vs JPEG sumber: (58.5, 66.6, 86.3) vs (59.7, 67.1, 89.8). Contact sheet: `cook/final/contact.jpg`.
Stop check: bar no (median kritikus 22 sampai 70, target 99,9) | floor yes (22:28) | approved yes | final yes, file diperiksa.
Yang masih di bawah bar: material salju dan batu di semua shot, latar depan rumput gelap, langit rata, S02 bukan panorama berlapis.
