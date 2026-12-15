# Acuan visual dan diagnosis

Buka gambar acuan terbaru di `references/gallery/` sebelum merancang set. Bandingkan dengan frame nyata pada ukuran tayang dan pada 100% untuk tekstur, bayangan, atau kedipan.

- [Kendaraan, kabin sinkron & Wisma Kemuning](gallery/kendaraan.jpg) — acuan standar jalan hutan berbukit, cat *clearcoat* reflektif, kabin sinkron dunia nyata + spion, motor miring & berhenti, serta pintu lorong berengsel dengan `wallFrame: true` (bebas garis `//////`).
- [Interaksi karakter 2D IK & layar perangkat](gallery/interaksi.jpg) dan [interaksi lanjutan](gallery/interaksi-lengkap.jpg) — acuan standar studio interior berdetail tinggi (`interior-anthology`), bayangan jatuh 2048px tegas di kaki meja/kursi/karakter, jam & sakelar menempel rata di dinding, serta dukungan meja penuh tanpa menggantung.
- [Telaga Sunyi rimbun anti-tanah botak](gallery/telaga.jpg) — acuan standar penutup tanah rapat (rumput, pakis, batu berlumut, pantulan air) tanpa pelat beton atau tekstur kosong.
- [Sinematik P4 & horor Lorong 304](gallery/sinematik-p4.jpg) serta [lembar Start / Mid / End](gallery/sinematik-p4-sme.jpg) — acuan variasi shot sinematik, ekspresi wajah hidup (tegang, melirik, terkejut), kedip lampu + *blackout*, bayangan & siluet koridor, pintu `304` membuka sendiri, dan reveal arwah.
- **Catatan studio interior**: **Utamakan `interior-anthology`, `house-interior`, dan `interior-hospital`** — jangan jadikan `nocturne-317` (ruangan kotak sederhana lama) sebagai acuan visual utama interior.
- **Standar wajib anti-cacat visual (berlaku lintas seluruh engine)**:
  - **Bebas arsiran garis miring `//////`** di seluruh permukaan (bangunan, dinding, lantai, batu, pohon, properti) lewat patch global `lookdev.mjs`.
  - **Anti-tanah kosong & tekstur murahan**: setiap dataran luar ruangan, tepi jalan, *clearing*, dan tepi telaga wajib berlapis rumput, semak rendah, pakis, lumut, dan batu kecil (`groundClear` terpisah dari `reserved` di `landscape.mjs` & `district.mjs`).
  - **Bayangan nyata wajib terlihat**: semua meja, kursi, monitor, TV, koper, kendaraan, dan tokoh harus melempar bayangan jatuh dinamis yang tegas ke lantai, karpet, meja, atau aspal — jangan pernah membiarkan cahaya ambien tanpa bayangan menenggelamkan bayangan utama sehingga objek tampak seperti tempelan.
  - **Logika spasial mutlak**: tidak boleh ada jam/sakelar/panel melayang di udara, pintu berdiri bebas tanpa dinding (`wallFrame: true` wajib untuk pintu interaktif di ruangan/lorong), TV/monitor menggantung melewati pinggir meja, meja tambahan menabrak perabot studio asli, atau sepeda berdiri tegak tanpa kemiringan/standar (`roll`).

## Dunia yang utuh

Bangun dari denah dan lintasan kamera. Pilih bahan terbaik berdasarkan fungsi dan jarak. Untuk bentuk baru, tiru konstruksi volume, cacat tepi, lapisan material, pola sapuan, tinta, warna bayangan, cahaya dan patina dari sumber. Bandingkan hasil dengan acuan di pencahayaan setara. Perbaiki bentuk besar sebelum detail kecil.

- Gunakan meter setelah mengukur skala asli studio. Patokan awal dewasa 1,55–1,85 m, pintu rumah 2–2,2 m, jok motor 0,7–0,9 m, mobil keluarga panjang 4–5 m. Ukur tinggi gambar tokoh yang terlihat dan titik kakinya, termasuk ruang transparan pada bidang. Kalibrasi dengan pintu dan jok dalam satu frame.
- Untuk perjalanan, bangun garis tengah rute dan sampel menurut jarak tempuh. Teruskan bahu, marka, elevasi, tekstur dan arah UV melewati sambungan. Kunci seed tiap ruas. Sebar vegetasi dan batu dengan celah tidak teratur menurut kontur, kelembapan dan jejak aktivitas. Uji tikungan dari samping dan atas, termasuk pemandangan di jendela dan spion.
- Desa perlu lapisan atap, gang, rumah beragam, batas lahan dan aktivitas sampai horizon yang terlihat. Jaga ruang kosong yang sengaja dipakai sebagai tempat kemunculan ancaman. Jauhkan pola salin-tempel, bahan yang terlalu mengilap dan pengulangan tekstur berskala sama.
- Buat angin yang dibagi tajuk, rumput, kain, hujan dan kabut dengan beda fase serta amplitudo. Kabut rendah merayap di sela batang dengan kedalaman, tepi lembut dan respons lampu. Atur burung, serangga, debu dan air sesuai jam, cuaca dan lokasi. Hentikan efek secara selektif saat diperlukan cerita. Periksa gerak lingkungan pada kamera terkunci.
- Lampu punya sumber, pancaran, jarak dan pengaruh sekitar. Bentuk penumbra, bayangan lembut dan jatuh cahaya di permukaan. Saat neon berkedip, cek perubahan warna dan pantulan pada wajah, dinding, kaca dan kabut. Hindari geometri kerucut bertepi keras yang terlihat sebagai segitiga.

## Tokoh dan interaksi

Untuk close-up, tentukan posisi sumber terhadap mata dan benda yang menyala. Ikuti [pengaturan lampu](render.md) dan contoh terbaru di [gallery/sinematik-p4.jpg](gallery/sinematik-p4.jpg). Periksa gradien pipi, warna tepi rambut, serta pantulan pupil ketika tokoh bergerak atau berkedip. Jaga detail tinta hitam. Saat sumber bergerak, periksa tangan dan objek di dekatnya ikut diterangi. Untuk shot berurutan, teruskan posisi dan intensitas terakhir sebagai titik awal shot berikutnya.

Pertahankan tampak depan, samping kanan atau kiri, dan belakang sesuai hadap. Hindari memutari bidang datar hingga tampak tipis atau tokoh terus menghadap kamera. Pindahkan sudut ketika terhalang atau gunakan pose perantara. Jaga urutan kedalaman, pencahayaan, bayangan kontak di kaki dan bayangan jatuh sesuai sumber. Periksa ujung kain, tepi transparan, pijakan dan perubahan kemiringan. Bayangan elips saja memerlukan penyesuaian di tangga, lereng dan cahaya menyamping.

- Tentukan jangkar gagang, telapak, jari dan sudut sendi. Urutkan perhatian, jangkauan, sentuhan, respons, reaksi dan pelepasan. Jika jari kecil, gambar insert khusus dengan manset, warna dan tangan yang sama.
- Saat tokoh naik kendaraan atur engsel, bukaan, pijakan, pinggul di jok, lutut, tangan dan arah kepala. Untuk motor tetapkan pegangan kiri dan kanan, kaki pada pijakan, perpindahan berat saat berhenti, kemiringan ketika menikung. Hitung sudut putaran roda dalam radian dari jarak dibagi jari-jari. Sinkronkan rem, sein, lampu depan, gerak bodi, ban, refleksi dan kecepatan latar.
- Untuk HP, TV dan laptop, pasang tekstur Canvas atau video yang berhak digunakan pada bidang layar. Sinkronkan sentuhan, guliran, fokus, waktu perangkat dan perubahan cahaya di wajah. Saat layar mati hilangkan pancaran dan tahan pantulan yang relevan.

## Saat muncul cacat

Lihat frame berurutan pada ukuran asli. Bedakan permukaan bertumpuk, aliasing tekstur, pola arsiran yang melompat, kedip bayangan, noise yang diacak ulang dan sambungan waktu antarworker. Untuk z-fighting, hapus geometri koplanar ganda, gabungkan marka ke material bila cocok, gunakan offset terukur untuk decal, rapatkan rentang near/far sesuai shot. Atur bias peta bayangan terpisah agar kaki tidak melayang. Periksa ulang sudut miring dan gerak mendekat. Cari semua pengguna material atau fungsi yang diperbaiki lalu uji regresi.
