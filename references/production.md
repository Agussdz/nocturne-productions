# Berkas episode dan pemeriksaan

Sesudah izin tahap 2, buat folder kerja per episode di proyek kreator. Gunakan nama dan versi yang jelas. Simpan sumber asli terpisah dari hasil. Catat tahap terakhir yang diminta, persetujuan dan revisi supaya bisa dilanjutkan di percakapan lain.

- `episode.json` memakai struktur [contoh](../assets/episode.json). Isi waktu dari VO, tokoh, lokasi, kontinuitas dan alasan pemilihan shot. Ini catatan pengarahan. Saat menyusun data render, turunkan menjadi parameter studio mengikuti [format render](render.md).
- `cast/` berisi JSON karakter tetap per ID, variasi pakaian dan wujud. `sets/` menyimpan denah, skala, kontrol studio, seed, bahan dan kode tambahan khusus adegan. `shots/` menyimpan rekaman kamera, pose, interaksi, cahaya serta cue waktu per shot. Simpan perubahan nomor, perangkat, posisi, properti yang berpindah tangan dan tingkat manifestasi.
- `preview/` berisi enam panel dan klip uji. `renders/` memuat frame dan klip per revisi. `final/` memuat ekspor terpilih. Hindari mencampur frame lama dengan hasil revisi. Catat sumber dan durasi setiap versi.

## Waktu dan audio

Pakai awal frame inklusif dan akhir eksklusif. Bulatkan batas waktu VO kumulatif ke frame, kemudian selisihkan dua batas untuk durasi setiap shot. Animasi bergantung waktu cerita dalam detik. Lanjutkan fase air, angin, napas, kedipan, gerak roda serta gerak kamera sesuai perubahan waktu antarshot. Bagi render per shot agar urutan kejadian tetap utuh. Ketika memakai simulasi dari tengah, siapkan ulang kondisi awal dan langkah waktu yang sama.

Dengarkan bagian yang samar. `review.mjs` bisa menandai jeda untuk membantu penyelarasan. Deteksi hening saja tidak menentukan kata. Gunakan timestamp yang diberikan atau transkripsi lokal bila tersedia. Pilih suara dan efek sesuai konteks dan cakupan izin. Bila VO belum tersedia tandai durasi sementara. Jaga musik yang disediakan, jeda yang diminta dan kejelasan dialog. Jangan menjalankan audio contoh kit lama sebagai soundtrack default.

Contoh pemasangan satu trek audio final yang sudah selaras durasinya. Pastikan awal, akhir dan durasi cocok sebelum memasang audio.

```text
ffmpeg -i sequence.mp4 -i mix.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart episode.mp4
```

## Uji kelulusan episode

1. Tinjau awal, tengah, akhir dan momen aksi setiap shot. Tonton dua sisi setiap potongan. Periksa jumlah frame, 16:9, 1080p, fps, audio, watermark atau panel editor yang ikut terlihat, jeda, warna serta tulisan dari render akhir.
2. Bandingkan urutan tanpa suara dengan shot plan untuk memastikan sebab-akibat dan arah perjalanan terbaca. Dengarkan lagi bersama VO untuk memeriksa penekanan dan sinkronisasi. Beri alasan jika sengaja menyembunyikan informasi.
3. Jalankan deteksi frame gelap dan beku. Tinjau hasil yang ditandai terhadap niat adegan. Periksa frame berurutan untuk kedip material, kontak jari, perubahan wajah, kaki bergeser, roda dan batas dunia. Tanda otomatis tidak cukup menilai artistik.
4. Simpan temuan menurut waktu, gejala, penyebab, pengguna komponen yang terpengaruh, hasil perbaikan dan bukti sesudah render. Periksa ulang shot tetangga bila posisi atau durasi berubah. Selalu laporkan yang belum berhasil diuji.
