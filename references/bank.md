# Memilih dan merakit Bank Style

Paket membawa 29 HTML dalam `assets/bank`, termasuk `1. Character Studio` dan `2. Environtment Studio` dengan ejaan asli. Saat pindah mesin ekstrak seluruh folder. Baca hanya studio yang dibutuhkan. Renderer mencari `NOCTURNE_BANK` lebih dulu, kemudian salinan bawaan, lalu folder lama `%USERPROFILE%/Videos/1. Animasi Horror/Bank Style` bila bank bawaan tidak ada.

Bank dalam paket adalah snapshot. Jika mengedit studio di Videos, arahkan `NOCTURNE_BANK` ke folder Bank Style untuk mencoba versi itu. Ketika memperbarui paket, sinkronkan HTML yang dipilih, indeks ulang dan periksa grid sebelum mengganti versi yang dipakai untuk episode berjalan.

Buka [studios.json](../catalogs/studios.json), pilih kunci yang relevan lalu cari di `catalogs/<kunci>.json`. Indeks menyimpan jalur, hash, API yang terdeteksi, jumlah dan nama kontrol dari preset awal bila ada. Nilai ID mengikuti kode. Misalnya #22 Curug Sunyi di UI adalah `forest` ID 21, seed 92562. Jangan menyamakan nomor galeri dengan ID. Periksa HTML ketika versi berubah. Bedakan sumber dengan judul mirip lewat jalur file.

| Kebutuhan | Kunci katalog dan titik pemeriksaan |
|---|---|
| Interior utama (PRIORITAS) | `interior-anthology` (180 ruangan arsitektur utuh: hotel mewah, wisma kolonial, resepsi 1982, lorong beludru, lift kuningan, pos satpam, kantor, rumah Jawa, ruang rahasia — tanpa garis `//////` & berbayangan nyata), `house-interior` (40 ruangan rumah Indonesia), dan `interior-hospital` (25 ruangan RS). Semua sudah didukung langsung oleh `studio.mjs`. |
| Jalan dan perjalanan | `road-highway` untuk jalur, marka, tepi, usia. `transportation` untuk armada dan lingkungan lalu lintas. `vehicle-interior` untuk kabin, posisi setir, spion, wiper, lampu dan pintu. Cocokkan model, sisi pengemudi dan geografi. |
| Permukiman | `village`, `alley-neighborhood`, `urban`, `market-commercial`. Cek keramaian, jarak rumah, kegunaan ruang dan ujung area dari atas. |
| Hunian dan penginapan | `interior-anthology` (preset 24 Atrium, 30 Resepsi, 31 Lorong, 34 Lift, 22 Kantor kolonial), `house-interior`, `hotel`, `house-exterior`. Pasangkan bentuk pintu, arah engsel, nomor, jendela dan denah dalam dengan luar. |
| Institusi & keamanan | `interior-anthology` (preset 97 Pos Satpam, 78–84 Kantor), `interior-hospital`, `school-campus`, `hospital`, `office`. Periksa ukuran dan tulisan, akses tangga, lift dan koridor. |
| Lokasi gaib | `indonesian-horror` berisi kelompok eksterior dan interior dengan seed terkait, `abandoned-building` menyediakan bahan pelapukan. Petakan perubahan dari normal ke janggal dan gaib sambil mempertahankan denah. |
| Medan dan vegetasi | `forest`, `mountain`, `wilderness`, `agriculture-and-plantation`, `cave-and-underground`. Bandingkan kanopi, strata, horizon dan profil medan. |
| Air | `river-and-waterfall`, `lake-and-swamp`, `coastal-and-ocean`. Arah aliran, busa, kabut percikan, garis air dan pantulan sesuai musim dan aksi. |
| Properti | `universal-props`. Cari nama, kategori dan ID. Lihat `window.Props` untuk spawn, data, katalog dan ekspor. Mendukung `pitch` & `roll` (mis. sepeda bersandar). Periksa ulang shader, ukuran, pivot dan bayangan nyata. |
| Cadangan lama (bukan rujukan utama) | [nocturne-317](../catalogs/nocturne-317.json) dan [indeks properti](../catalogs/atlas-props.json) hanyalah atlas lama berbentuk ruangan kotak sederhana. **Jangan jadikan `nocturne-317` sebagai rujukan utama interior** — gunakan `interior-anthology`, `house-interior`, atau `interior-hospital` terlebih dahulu. |

## Atlas 317 • Merakit ulang properti

Temukan kata kunci properti dalam indeks, misalnya `lift` → ID 167, 270, 277. Buka baris yang sesuai di katalog lokasi untuk memeriksa nama, kategori, jenis ruang, seed, urutan properti dan papan tulisan. ID 167 tampil sebagai nomor 168 di galeri. Katalog ini memiliki 236 label properti. Beberapa label mewakili kelompok barang. Untuk properti lepas cek juga `universal-props`.

Di `Nocturne_317.html`, telusuri `config(i)` untuk konfigurasi lokasi dan `roomSet()`, `function prop(t)`, `F.props` serta `F.dressing` di dalam teks engine. Cari potongan pendek di sekitar fungsi karena satu baris memuat hampir seluruh mesin. Periksa material, tekstur, skala, pivot dan perilaku saat memindahkan komponen. Untuk memadukan contoh penginapan 1974 dengan lift, mulai dari ID 259, pertahankan meja resepsionis dan ganti salah satu dari empat slot `props` dengan `lift`. Periksa penempatan terhadap tembok, pintu dan jalur kaki. Perbaiki posisi dalam adegan jika tidak cocok. Cek ulang seluruh tulisan sesudah mengganti nama.

## Tokoh

Cari `gerakan`, `aktivitas`, `setPakaian`, `narasi.preset`, `narasi.pemicu`, `lapisan` dan `katalog` dalam [human.json](../catalogs/human.json). [ghost.json](../catalogs/ghost.json) menambah `supernatural.presets`, parameter manifestasi dan busana. Gunakan ekspor `nocturne-3` per tokoh. Clip 0,2–120 detik, hingga 300 clip setelah perluasan preset. Peristiwa dalam `events` memakai detik lokal. Simpan konfigurasi final lengkap. Untuk akting berikutnya pakai `nocturne-scene-33` bila memakai tokoh aktif di editor.

Saat merakit NPC, pertahankan pekerjaan, usia dan waktu cerita. Bandingkan dengan seluruh daftar pemain menggunakan `difference` studio dan gambar berjajar pada ukuran tayang. Fungsi acak bawaan menolak kandidat terlalu dekat pada kondisi tertentu. Koleksi browser lokal bisa berbeda antarmesin. Simpan identitas lintas shot dalam proyek. Bedakan postur, tinggi, siluet rambut, proporsi wajah, ritme langkah dan kebiasaan meski baju seragam. Tokoh yang sengaja menyerupai tokoh lain diberi alasan naratif.

Pada perubahan wujud, Pertahankan manusia aktif atau salin konfigurasi karakter, lalu gabungkan hanya `ghost`. Simpan ciri seperti sanggul, kain, gesture. Periksa 0%, titik tengah dan 100%, juga frame sebelum dan sesudah peralihan. Bentuk dengan anatomi khusus dapat berganti mendadak. Uji secara visual dan gunakan blocking atau potongan yang termotivasi jika perlu.
