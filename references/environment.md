# P2 • Lingkungan prosedural Nocturne

Mulai dari rute dan kejadian yang harus terbaca. Pilih set siap pakai bila lokasi sudah sesuai. Gunakan generator untuk perjalanan, lanskap berlapis dan penyusunan ulang bangunan. Sediakan bentuk khusus untuk tampak yang belum diwakili generator.

## Bahan acuan dan uji

- [Konfigurasi jalan, hotel, desa & kota](../assets/uji-dunia.json) — tiga shot pertama mengikuti satu rute 104 m dengan kenaikan 7 m menuju hotel kolonial kustom; desa memakai 24 rumah dan kota 16 fasad. Lihat hasil rute & hotel terbaru (bebas garis `//////`, tanah rimbun) pada [grid kendaraan & Wisma Kemuning](gallery/kendaraan.jpg) serta [grid sinematik P4](gallery/sinematik-p4.jpg).
- [Grid telaga terbaru (anti-tanah botak)](gallery/telaga.jpg) • [konfigurasi](../assets/uji-telaga.json). Tepi air, batu berlumut, pantulan, lapisan rumput/pakis rapat, angin, sepeda bersandar miring, koper, papan dan perubahan suasana malam.
- Di mesin lokal jalankan perintah dari akar skill, dengan lokasi hasil di proyek episode. Simpan nama dan hash bank yang dipakai. Periksa script bila versi HTML berubah.

```text
node scripts/check-worlds.mjs
node scripts/render.mjs grid assets/uji-dunia.json work/dunia 3 1280
node scripts/render.mjs clips assets/uji-dunia.json work/film 3 1920
node scripts/render.mjs grid assets/uji-telaga.json work/kolam 2 1280
node scripts/review.mjs work/film/sequence.mp4 work/qa assets/uji-dunia.json
```

## Denah dan skala

Definisikan satu objek per set di `worlds`. Gunakan nama yang sama pada `world` di semua shot set itu. `scripts/landscape.mjs` menyediakan fungsi `landscape(spec)` dengan center(z), grade(z), elevation(x,z), plots, hx dan goal. Gunakan hasilnya untuk menempatkan karakter, kamera dan benda. Generator memakai meter, Y ke atas. Maju menuju Z yang makin kecil. X melintang. Untuk pengukuran rute berkelok, length adalah rentang Z. Panjang tempuh riil mengikuti lengkungan.

| Pengaturan dunia | Perilaku |
|---|---|
| length, width, curve, climb | Rentang 60–360 m dengan lebar 4–8 m, kelokan dari −6 hingga 6 dan selisih elevasi maksimal 13% rentang. Kurangi climb bila kemiringan di tengah terasa terlalu curam. |
| seed, trees, clearings | Seed yang sama bersama konfigurasi dan versi sama menjaga susunan. Trees 0–2 mengatur pohon acak. Daftar lingkaran {x,z,radius} untuk jalur pandang, aktor dan properti. Periksa tajuk yang menyebar dari luar area. |
| branch | Nilai Z jalan samping ke arah +X. Ditujukan untuk shot simpang. Jalur travel otomatis tetap mengikuti jalan utama. Arahkan kamera manual bila masuk cabang, periksa ujung set. |
| settlement | start dan end sebagai batas Z di jalur datar, rows 1–3 per sisi. Style village untuk rumah atau city untuk deret pertokoan. Cabang menyisakan bukaan. Variasikan pagar, pohon, akses, perlengkapan, nama dan aktivitas sesuai penggunaan area. |
| hotel | name untuk papan, bays ganjil 3–11, floors 1–5, tower boolean. wall dan tile berupa bilangan warna RGB. clock dalam jam desimal untuk waktu mengikat, misalnya jam berhenti. Tanpa clock jarum mengikuti waktu dunia. Pusat bangunan di hx, goal. |
| pond | true untuk telaga pada bidang datar sekitar X −13 dan Z 0. Pakai curve hingga ±2 dan pisahkan dari settlement. Untuk aliran serta air terjun lihat Forest dan River and Waterfall. |
| settings | Kontrol studio asli seperti tree, wind, birds, drift, fog, mist, hour, lamp, insects, flow, current, pitch dan stripes. Periksa nilai yang tersedia di HTML. Atur seed dan bahan struktur lewat dunia agar susunan tidak meloncat antarkamera. |
| atmosphere | Daftar keyframe dengan at dalam detik dunia, misalnya [{"at":0,"mist":25},{"at":5,"mist":72}]. Angka diinterpolasi, weather beralih pada cue. Gunakan hour, lamp, wind, sky, fog, mist, insects. Untuk perubahan hujan bertahap, tata transisi partikel dan jalan basah tersendiri. |

## Komponen dan perakitan ulang

`scripts/district.mjs` memasang generator ke salinan Road Highway di memori. Kode asli studio menghasilkan cat aspal, marka, shader vegetasi, lereng jauh, pantulan, detail pertokoan, fauna udara dan cuaca. Atap, gevel, jam dan bangku mengambil fungsi dari Hotel Studio. Kamera dan lampu P1 dapat dipakai dalam set ini. Pada studi lokasi baru, baca siluet dan irama kolom dari referensi. Ubah lodge() pada salinan proyek bila denah membutuhkan sayap, gaya jendela, pintu atau atap lain. Bangunan hasil generator berupa eksterior. Gunakan garis pintu dan jendela untuk menyelaraskan interior terpisah.

- `props` di dunia menerima type bench, lamp, sign, stone, tree, banana atau house dengan x, z dan yaw radian. Sign memakai text, tanaman memakai height, house memakai floors. Periksa bentang dan posisi objek terhadap lajur dan fasad.
- `items` pada dunia atau shot memanggil Universal Props langsung. Temukan ID di [katalog](../catalogs/universal-props.json). Contoh [{"id":"FUR-001","key":"meja","x":5,"z":2},{"id":"BTL-011","onTop":"meja","x":0.2,"z":0}]. Gunakan key unik lebih dahulu. Pada onTop, x dan z adalah offset sumbu dunia dari pusat penopang. Untuk benda di tanah, y opsional sebagai posisi bagian bawah. yaw radian, scale faktor ukuran, on dan open boolean, condition mengikuti kode 0–6 studio. Uji bentuk, material dan pencahayaan tiap tipe baru. Dua ID yang diuji dalam cuplikan telaga ialah MOT-011 dan PER-004. Fungsi interaksi khusus tetap mengikuti kebutuhan cerita.
- Untuk komponen dari studio lain, periksa [peta bank](bank.md). Pertahankan bahan, pivot, fase angin, posisi cahaya, nama dan logika animasi terkait. Uji satu tampak jauh, satu tampak dekat dan cuplikan sebelum menjadikannya komponen tetap.

## Kamera, waktu, dan pemeriksaan

Gunakan travel dengan start dan end sebagai posisi Z kamera, lane sebagai offset dari tengah jalan, eye sebagai tinggi kamera, look sebagai jarak ke depan dan aim sebagai tinggi titik tatapan. Alternatifnya gunakan from dan to sesuai [format kamera](render.md). Kamera otomatis memakai interpolasi halus untuk potongan sinematik. Saat menyambung dua gerak tanpa henti, sesuaikan kurva kecepatan dan fase di proyek. Untuk perpindahan waktu naratif gunakan offset dalam detik. Tanpa offset, jam animasi mengikuti jumlah frame dari awal rencana, termasuk saat render ulang satu shot.

Baca environment dalam grid.json atau clips.json. Signature memeriksa definisi dunia bersama. Bandingkan pula override khusus shot. Kamera diperiksa di 61 posisi, lima di antaranya disimpan sebagai penanda. Jumlah plots menghitung persil permukiman. Trees menghitung pohon acak. Pemeriksaan bidang datar dan kolom serupa mengambil sampel bagian tengah dan bawah setiap setengah detik dan di akhir. Tinjau manual ketika ada tanda, termasuk kemungkinan pola pengulangan tekstur jalan pada rute panjang. Bandingkan frame berdekatan di sekitar kandidat flicker dengan arah gerak. Cabang yang melintas, hujan dan pantulan air dapat memicu penanda.

Jangan simpulkan bahwa seluruh set otomatis aman berdasarkan angka. Periksa komposisi, posisi pintu dan papan, ukuran objek, tepi dunia, kaki, ruang gerak, tekstur yang meregang, bidang yang berkedip dan latar yang membeku di sudut kamera final. Gunakan clearings, ubah denah, susun kembali benda atau tambah modul yang tepat. Render dan lihat ulang seluruh shot terkait.
