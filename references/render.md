# Menjalankan alat lokal

Gunakan Node.js modern (diuji dengan v26), Playwright beserta Chromium, FFmpeg dan FFprobe di PATH. Contoh di bawah dijalankan dari akar skill dengan folder hasil baru di proyek kerja. Pada instalasi Codex gunakan jalur absolut untuk skrip dan aset, simpan hasil di proyek episode. Gunakan tanda kutip untuk jalur yang memiliki spasi.

`NOCTURNE_BANK` menunjuk Bank Style. Alat memakai Playwright dari proyek atau cache lokal yang diuji. Opsi `NOCTURNE_PLAYWRIGHT` menerima lokasi paket playwright-core, `PLAYWRIGHT_BROWSERS_PATH` folder browser, `NOCTURNE_BROWSER` jalur executable Chromium. Windows memakai ANGLE d3d11. Baca nama GPU di laporan hasil untuk memeriksa perangkat yang sungguh dipakai. Gunakan sumber HTML studio lokal tepercaya. Renderer mengubah salinan di memori dan memblokir permintaan jaringan dari halaman studio.

```text
node scripts/index-bank.mjs work/catalogs
node scripts/check-ghosts.mjs
node scripts/check-worlds.mjs
node scripts/check-p3.mjs
node scripts/render.mjs grid assets/uji-cahaya.json work/cahaya 2 1280
node scripts/render.mjs grid assets/uji-atlas.json work/atlas 3 1280
node scripts/render.mjs grid assets/uji-studio.json work/grid 2 1920
node scripts/render.mjs grid assets/uji-tampak.json work/views 2 1280
node scripts/render.mjs grid assets/uji-kendaraan.json work/kendaraan 3 1280
node scripts/render.mjs grid assets/uji-interaksi.json work/interaksi 3 1280
node scripts/render.mjs probe assets/uji-kendaraan.json work/bench 6 1920
node scripts/render.mjs clips assets/uji-studio.json work/test 1 1920 curug
node scripts/review.mjs work/test/sequence.mp4 work/review
```

Katalog sudah disertakan. Jalankan pengindeks bila versi studio berubah, periksa hash serta hasil sebelum memperbarui katalog. Lihat [contoh dunia dan arwah](../assets/uji-studio.json) dan [contoh tiga tampak](../assets/uji-tampak.json).

## Parameter dan hasil

Untuk lingkungan rakitan lihat [generator P2](environment.md). Format ini memakai perintah render yang sama dan menambahkan `worlds` pada rencana serta `world` pada setiap shot terkait. Keluaran JSON memuat hasil pemeriksaan lingkungan.

Setelah nama skrip render, urutannya mode, berkas rencana render, folder keluaran, jumlah worker, lebar kelipatan 32 dan ID shot opsional. Tinggi memakai 9/16 lebar.

- `grid` merender enam sampel dari seluruh shot. `samples` berupa daftar pecahan durasi lokal 0–1 berurutan, default satu sampel tengah. Gunakan [] untuk melewatkan shot. Label waktu panel dihitung dari awal shot. Buka `grid.jpg`.
- `probe` menjalankan delapan frame per worker. Periksa GPU, waktu dan JSON. Cek ketepatan frame dan memori untuk adegan paling berat sebelum memakai enam worker pada episode panjang. Bandingkan 1, 2, 4 atau 6 bila perlu. Kurangi worker bila gagal atau melambat. Waktu elapsed meliputi pembukaan studio dan browser, di luar encoding.
- `clips` membuat JPEG per frame, satu MP4 H.264 per shot dan `sequence.mp4` tanpa suara. Worker menangani shot berbeda, satu shot memakai satu worker. Jika memakai filter ID, sequence hanya mencakup shot itu. Rakit ulang daftar klip lengkap setelah revisi. Gunakan direktori baru setiap eksekusi.
- `review.mjs` menerima media, folder keluaran, dan opsional JSON rencana dengan durasi untuk semua shot di media. Menghasilkan `review.json`, catatan jeda VO jika ada, penanda gelap atau beku dan lembar urutan empat frame per detik untuk video. Buka juga frame asli di sekitar kejadian singkat.

## Atlas 317

[Contoh enam lokasi](../assets/uji-atlas.json) memakai `studio` bernilai `nocturne-317`, `preset` 0–316 dan `cam` 0–8. Sesuaikan `settings` untuk keadaan cerita. Contoh berikut mengganti jam dinding dengan lift di Penginapan 1974, mengatur malam hari dan memperbarui papan. Periksa hasil sebelum menetapkan posisi akhir.

```json
{
  "id": "penginapan",
  "studio": "nocturne-317",
  "preset": 259,
  "cam": 0,
  "seconds": 3,
  "settings": {
    "hour": 21,
    "sign": "WISMA CEMARA",
    "props": ["reception", "lift", "couch", "luggage"],
    "dressing": 1,
    "density": 0
  }
}
```

Gunakan empat slot dengan label dari atlas. Urutan memengaruhi penempatan. Nilai dressing 0 mengurangi isi, 1 memakai penataan dasar dan 2 menambah dekorasi. Pertahankan seed dan posisi antarshot yang terhubung. Adaptor memakai konfigurasi asli Atlas dan daftar kamera poses. Enam contoh telah diuji sebagai frame, cakupan tiap variasi dan interaksi benda perlu dicek sesuai kebutuhan.

## Kontrak render

Gunakan `fps` dan `shots`. Setiap shot punya `id` unik sederhana, `studio` sesuai indeks, `preset` numerik, `seconds`, dan opsional `settings`, `label`, `cam`, `offset` dalam detik untuk waktu dunia. `seed` terluar mengatur Math.random halaman. Untuk variasi lokasi pakai `settings.seed`, `flora`, `objects` dan opsi yang relevan di settings. Cek nama dan rentang di HTML sumber.

Pada adaptor lingkungan, `from` dan `to` berisi enam nilai target x,y,z, yaw dan elevasi dalam radian, serta jarak. Tanpa from gunakan pose cam. Gunakan kombinasi sudut, pergeseran target dan pemotongan. Uji titik antara agar kamera tidak menembus dinding. Cabang kabin memakai kamera `cam` dan `settings` asli seperti gear, speed, rain dan wiper. Posisi kendaraan luar dan dalam perlu diselaraskan secara khusus.

`actors` untuk lingkungan memakai `studio` human atau ghost, `character`, `outfit` atau `ghostId`, `sceneStart` dan `queue`. `at` adalah pijakan x,y,z, `end` opsional untuk perpindahan linear, `planeHeight` ukuran seluruh bidang dengan margin, `foot` jarak pusat bidang dari telapak sebagai fraksi tinggi. Sesuaikan dengan tokoh dan pose. `followGround` dipakai pada forest. Atur `shadowSize`, `tint`, `tintEnd` dan `offset` waktu aktor bila perlu. Saat memakai ghostId dan data manusia, data manusia tetap dan parameter ghost digabung. Gradasi kaki putih dari studio dinonaktifkan saat komposit.

## Pencahayaan karakter

Untuk menguji 6 arah lampu wajah jalankan `node scripts/render.mjs grid assets/uji-wajah.json work/wajah 1 1280` (berdasar [rencana uji](../assets/uji-wajah.json): lampu mati, kiri, kanan, bawah, belakang, depan). Lihat contoh pencahayaan karakter terbaru yang menyatu dengan ruangan berbayangan nyata di [gallery/interaksi.jpg](gallery/interaksi.jpg) dan [gallery/sinematik-p4.jpg](gallery/sinematik-p4.jpg).

Pada lingkungan yang mendukung aktor, gunakan cahaya studio lebih dulu. Tambahkan `lights` di tingkat shot jika ada sumber yang diperlukan oleh cerita. Setiap lampu titik memiliki `color` heksadesimal, `range` dalam satuan dunia, dan `position` berupa [x,y,z] bersama `intensity`. Untuk animasi, ganti kedua nilai terakhir dengan `keys` berisi daftar `at` dalam detik lokal, `position` dan `intensity`, berurutan. Posisi dan intensitas diinterpolasi linear. Aktifkan `shadows:true` pada sumber yang perlu terhalang benda. Cocokkan nyala layar atau bohlam dengan keyframe tersebut. Posisi berasal dari ruang adegan, sehingga lampu yang dipegang perlu mengikuti lintasan tangan. Jaga jarak dari bidang agar sorot tidak meledak.

Shader Phong membentuk normal prosedural dari orientasi kepala, kontur alfa dan perkiraan pipi serta hidung tampak depan. Bentuknya mengikuti pose. Cahaya langsung memengaruhi warna, pantulan mata, tepi serta peralihan terang ke gelap. Kontrol per aktor dengan angka 0 untuk mematikan tiap kontribusi atau sesuaikan dari nilai bawaan.

| Parameter | Bawaan | Pengaruh |
|---|---:|---|
| `relief` | 0.95 | Kedalaman semu kepala dan kontur tubuh |
| `rim` | 0.56 | Cahaya tepian dari samping dan belakang |
| `wrap` | 0.23 | Transisi lembut di batas cahaya |
| `catchlight` | 0.85 | Titik pantul mengikuti posisi pupil terbuka |
| `fill` | 0.36 | Cahaya pengisi. Coba 0.14 untuk malam yang lebih pekat |

Jika memakai pantulan dinamis saja, pilih `character.spark: 0` agar titik putih bawaan studio tidak ikut tergambar. Pantulan pupil manusia dimatikan saat manifestasi arwah mencapai 20%. Hindari menambahkan titik mata manusia pada wujud dengan anatomi khusus. Periksa mata saat berkedip, berbalik, dan saat rambut menutup mata. Volume adalah pendekatan untuk ilustrasi 2D. Lampu titik tidak otomatis membuat model senter atau layar.

## P0 dan P1 • Integrasi karakter

- Gunakan [uji cahaya](../assets/uji-cahaya.json) untuk membandingkan pagi, senja dan malam, serta utamakan `interior-anthology`, `house-interior`, dan `interior-hospital` untuk interior berdetail tinggi (lihat contoh terbaru pada [gallery/interaksi.jpg](gallery/interaksi.jpg) dan [gallery/interaksi-lengkap.jpg](gallery/interaksi-lengkap.jpg)). Untuk custom set periksa setiap sudut dan batas tangan, pintu, atap dan tanaman.
- Pakai `unitsPerMeter` di shot sesuai ukuran dunia dan `heightMeters` pada aktor. Tinggi diukur dari siluet yang terlihat di detik lokal `scaleAt` (default 0). Pilih pose berdiri netral, kedua tangan di bawah. Mahkota, rambut, tangan terangkat dan benda yang dibawa dapat memengaruhi pengukuran. Untuk tokoh berulang kunci `planeHeight` dan `foot` setelah kalibrasi jika pose berubah. Gunakan `followGround` di medan yang didukung, atau tetapkan Y secara eksplisit di jok, anak tangga, jembatan dan lantai bertingkat. `lift` menggeser tubuh vertikal untuk melayang. `contact` mengatur kekuatan bayangan kontak. Periksa tangan dan telapak saat pose berubah.
- Bayangan siluet membutuhkan lampu yang memancarkan bayangan serta lantai penerima. Aktifkan `settings.shadows` dan periksa kualitas studio. `castShadow:false` untuk efek yang disengaja. Cek saat sudut lampu sejajar bidang. Setiap aktor tetap bidang datar dengan bayangan kontak mengikuti kontur. Gunakan potongan untuk pindah tampak.
- Kehilangan wujud kini mengubah opasitas tokoh sesuai washout asli. Pada 14 anatomi khusus perubahan bentuk melewati titik transparan. Pemeriksaan 42 preset memakai lima waktu per wujud tampak depan, mencari bidang putih besar atau siluet rusak. Tinjau juga pose, tampak lain, warna, klip dan komposisi proyek.
- `castId` atau `character.id` menautkan identitas. Pemeriksaan saat render menolak tabrakan posisi awal, ID ganda dan perubahan ciri atau tinggi tanpa penanda. `allowDouble` untuk kembaran yang disengaja dan `identityChange` untuk perubahan yang disutradarai. Periksa peringatan kemiripan secara visual. Pakai `queue.events` dengan `at` lokal untuk mengurutkan tatapan, alis dan emosi terhadap VO. Cue dipilih dari narasi oleh sutradara.
- Untuk kedalaman kamera gunakan `near` dan `far` dalam satuan dunia, uji frame yang paling dekat dan paling jauh. `decalNames` adalah daftar nama mesh overlay unik untuk polygon offset. Pisahkan dahulu muka geometri ganda. Pemeriksaan video memberi `flicker.strongest` berisi nomor frame berbasis nol, detik perkiraan pada fps tetap, x dan y kiri atas area kandidat. Periksa frame sebelum dan sesudah. Rumput, air dan lampu bergerak dapat terdeteksi. Cacat kecil atau kedip lambat bisa terlewat.

## Kemampuan yang sudah dibuktikan

Grid dan video uji memverifikasi road-highway, vehicle-interior (termasuk `cabinSync` terhubung dunia prosedural + spion nyata + penumpang kabin), hotel, forest, nocturne-317, universal-props, human, ghost, kendaraan artikulasi mobil/motor (`vehicles.mjs`), interaksi karakter 2D IK 6 fase (`interaction.mjs`), layar perangkat dinamis beremisi cahaya (`screens.mjs`), serta QA interaksi (`interaction-qa.mjs`). Lihat [panduan P3](interaction.md) untuk kontrak lengkap. Katalog lebih luas dari jangkauan adaptor render. Untuk berkas lain periksa apakah mekanisme template, kontrol waktu, sceneAPI, kamera dan ukuran kanvas kompatibel sebelum merender. Jika berbeda, buat adaptor dalam proyek berdasarkan HTML asli dan uji satu frame dulu. Periksa bayangan pada lereng curam dan permukaan bertingkat.

Jangan memberi kesan bahwa katalog atau contoh uji sudah menyelesaikan shot baru. Periksa arsiran, animasi asli, transisi dan perubahan kondisi dari frame yang benar-benar dihasilkan.
