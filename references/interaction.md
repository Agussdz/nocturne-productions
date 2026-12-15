# P3 • Kendaraan, Kontinuitas Kabin, Interaksi 2D IK & Layar Perangkat

Modul P3 melengkapi P0–P2 dengan mesin kendaraan artikulasi, sinkronisasi kabin-eksterior dunia nyata, interaksi karakter 2D berbasis 2-bone IK enam fase, layar perangkat dinamis beremisi cahaya, serta pemeriksaan mutu otomatis (`interaction-qa.mjs` dan `check-p3.mjs`).

## Bahan acuan dan uji P3

- [Grid kendaraan, kabin & pintu](gallery/kendaraan.jpg) • [konfigurasi](../assets/uji-kendaraan.json). Menguji MPV *clearcoat* hijau zamrud reflektif dengan lampu depan dual-lensa krom & bayangan bawah bodi mendaki bukit berhutan menuju Wisma Kemuning (bebas garis `//////`), perpindahan ke kabin sinkron jalan hutan & spion asli, kedatangan + buka pintu berengsel, motor miring di tikungan, motor berhenti + kaki turun, serta aksi buka pintu 6 fase terpasang di dinding lorong hotel (`interior-anthology` preset 31 *Lorong Beludru*, `wallFrame: true`) dengan insert 2D.
- [Grid interaksi & layar perangkat](gallery/interaksi.jpg) • [konfigurasi](../assets/uji-interaksi.json). Menguji ponsel malam (`forest` preset 21), laptop berengsel di atas meja resepsionis asli *Atrium Arunika* (`interior-anthology` preset 24), monitor CCTV di *Pos Satpam* (`interior-anthology` preset 97) dengan bayangan jatuh tegas, panel tombol lift menempel rata di dinding sebelah sangkar lift kuningan (`interior-anthology` preset 34), senter malam + jam digital `03:13` menempel rata di balok kayu gubuk, serta TV peta glitch + bawa tas di *Kantor Perkebunan* (`interior-anthology` preset 22).
- [Grid uji interaksi lanjutan & mode layar](gallery/interaksi-lengkap.jpg) • [konfigurasi](../assets/uji-interaksi-lengkap.json). Menguji `toggleSwitch` pada sakelar dinding lorong hotel (`interior-anthology` preset 31), `sit` tampak samping natural di kursi jati tanpa klipping, `pickup` benda dari meja berbayangan 4 kaki, `write` di meja *Resepsi 1982* (`interior-anthology` preset 30), ponsel mode `call`, serta monitor `video` aktif dan TV `off` gelap reflektif yang keduanya berdiri penuh di atas satu meja lebar `FUR-007` tanpa menggantung.
- [Grid uji Telaga Sunyi anti-tanah botak](gallery/telaga.jpg) • [konfigurasi](../assets/uji-telaga.json). Memverifikasi lapisan rumput, pakis, lumut, dan batu tepi telaga yang rimbun tanpa pelat beton abu-abu/tanah gundul, bebas garis `//////`, dan sepeda bersandar miring (`roll: 0.14`).

## 0. Global LookDev, Bayangan Dinamis, Refleksi PBR & Dukungan 27 Studio (`scripts/lookdev.mjs`, `scripts/studio.mjs`)

Berlaku otomatis untuk **seluruh 27 Environment Studio** tanpa memodifikasi HTML Bank Style asli:
- **Bebas garis `////////` di SELURUH permukaan lintas 22 studio**: `patchStudioLookDev` mematikan garis arsiran sinus diagonal kaku (`filteredHatch`) **secara global pada semua permukaan** (bangunan, dinding ruangan, lantai, atap, batu, jalan, pohon, dan properti — bukan hanya daun pohon) di seluruh **22 studio** berarsiran, sambil mempertahankan sapuan tekstur organik, gradasi warna, dan outline tinta Nocturne.
- **Bayangan jatuh dinamis 2048×2048 `PCFSoftShadowMap` kontras tinggi (tanpa tampak tempelan)**: Mempertahankan `NoToneMapping` asli Bank Style agar atmosfer horor tidak pudar/pucat; matahari/bulan dinaikkan ke 2048px; di ruangan interior, lampu ambien/point tanpa bayangan diredam per-frame agar lampu utama bershadow menyudut 2048px menyumbang dominan (~75–80%) sehingga setiap kaki meja, kursi, monitor, TV, koper, dan siluet karakter 2D melempar bayangan gelap tegas ke lantai, karpet, meja, dan dinding.
- **Peta refleksi PBR 360° gelap-kontras (`PMREMGenerator` → `scene.environment`)**: Menggabungkan dasar gelap beludru dengan pita cakrawala senja/bulan dan titik pantul lampu hangat sehingga cat *clearcoat* mobil/motor (`MeshPhysicalMaterial`), kaca Fresnel, bemper/knalpot krom, gagang pintu kuningan, dan properti logam Universal Props tampak mengkilap mahal tanpa pucat.
- **Dukungan penuh studio interior khusus di `studio.mjs`**: Mendukung langsung `interior-anthology` (180 ruangan arsitektur kaya), `house-interior` (40 interior rumah Indonesia), dan `interior-hospital` (25 interior RS) tanpa perlu lagi bergantung pada ruangan kotak sederhana `nocturne-317`.
- **Anti-tanah botak di dunia prosedural (`landscape.mjs` & `district.mjs`)**: Memisahkan `groundClear` (jarak sempit properti/jalan/air) dari `reserved` (pohon besar/bangunan), menghapus pelat beton bawaan preset 17, dan menghampar rumput, pakis, lumut, serta batu tepi danau secara rapat memakai seed terisolasi agar tidak menggeser posisi pohon/kamera.
- **Aturan QA spasial otomatis (`interaction-qa.mjs`)**: Mendeteksi pintu berdiri bebas tanpa dinding (`FREESTANDING_DOOR`) dan layar meja yang melayang tanpa meja penopang (`UNSUPPORTED_SCREEN`). Gunakan `shot.lookdev.rawStudio: true` hanya bila ingin membandingkan studio mentah tanpa *lookdev*.

```text
node scripts/check-p3.mjs
node scripts/render.mjs grid assets/uji-kendaraan.json work/p3-kendaraan 3 1280
node scripts/render.mjs grid assets/uji-interaksi.json work/p3-interaksi 3 1280
node scripts/render.mjs clips assets/uji-kendaraan.json work/film-kendaraan 6 1920
node scripts/render.mjs clips assets/uji-interaksi.json work/film-interaksi 6 1920
node scripts/review.mjs work/film-kendaraan/sequence.mp4 work/qa-kendaraan assets/uji-kendaraan.json
```

## 1. Sistem Kendaraan (`scripts/vehicles.mjs`)

Tambahkan daftar `vehicles` pada shot (dan/atau di tingkat akar rencana agar bisa dirujuk oleh `cabinSync`). Mesin memakai kinematika deterministik bersama (`evaluateVehicleKinematics`) di Node dan browser sehingga eksterior, interior kabin, dan QA selalu cocok.

| Parameter | Nilai & Perilaku |
|---|---|
| `id`, `type` | `type`: `"car"` (`style`: `mpv`, `sedan`, `suv`, `taxi`, `angkot`) atau `"motorcycle"` (`style`: `bebek`, `matic`, `klasik`, `trail`). |
| `startZ`, `endZ`, `lane` | Mengikuti garis tengah `route` P2 (maju ke arah Z mengecil). Gunakan `keys` untuk kecepatan/jalur bebas. |
| `profile` | `"cruise"` (laju tetap), `"ease"` (akselerasi & perlambatan halus), `"start"` (mulai melaju), `"stop"` (mengerem sampai berhenti halus). |
| `headlights`, `brake`, `signal`, `wiper` | `headlights`: `off` \| `low` \| `high` \| `flicker`. `signal`: `off` \| `left` \| `right` \| `hazard`. `wiper`: `0` \| `1` \| `2`. Rem menyala otomatis saat perlambatan atau `brake: true`. |
| `events` | Keyframe kejadian berdasar detik dunia, mis. `{"at": 7.7, "duration": 0.9, "doors": {"fr": 0.85}}` untuk membuka pintu kanan depan berengsel di pilar-A. |
| `cameraFollow` | Kamera dinamis mengikuti kendaraan: `vehicle`, `mode` (`chase`, `side`, `front`, `threeQuarter`), `relYaw`, `elev`, `distance`, `aimHeight`, `yawSweep`. |

Mekanika yang otomatis berjalan:
- **Roda**: sudut putar `wheelAngle = distance / wheelRadius` dengan rib tapak dan jari-jari yang terbaca; roda depan berbelok mengikuti kelokan rute (`steerAngle`), dan setir RHD kabin ikut berputar.
- **Suspensi & Kemiringan**: bodi mobil merespons gundukan jalan, *pitch* akselerasi/rem, dan *roll* tikungan; motor miring alami (`roll`) mengikuti kelokan dan kecepatan, lampu depan ikut berbelok bersama setang, serta kaki kiri pengendara otomatis turun menapak jalan (`stopFootDrop`) saat motor berhenti.
- **Kabin konsisten**: kaca semi-transparan, lampu kubah kabin, jok, setir kanan Indonesia, serta plat nomor.

## 2. Kontinuitas Interior Kendaraan (`scripts/cabin-sync.mjs`)

Pada shot `studio: "vehicle-interior"`, tambahkan `cabinSync` agar jendela depan, jendela samping, dan kaca spion tengah menampilkan **dunia prosedural asli** (bukan jalan kota bawaan studio):

```json
{
  "studio": "vehicle-interior",
  "preset": 5,
  "cabinCam": {"x": 0.0, "y": 1.36, "z": 1.88, "yaw": 0.0, "pitch": -0.14, "fov": 74},
  "cabinSync": {
    "world": "bukit_malam",
    "vehicle": "mpv_keluarga",
    "dashboard": {"clockStart": 66780, "warning": "KABUT"}
  },
  "actors": [
    {"studio": "human", "castId": "AYAH", "seat": "driver", "seatY": 0.08, "sceneStart": "back", "...": "..."},
    {"studio": "human", "castId": "IBU", "seat": "passenger", "seatY": 0.08, "sceneStart": "side", "...": "..."}
  ]
}
```

- Latar luar dirender dari posisi dunia kendaraan + transformasi kamera kabin (`frontPose`) dengan FOV identik.
- Kaca spion tengah dirender dari kamera menghadap ke belakang (`rearPose`) pada dunia asli yang sama.
- Lampu jalan rute (`roadLamp` tiap 16 m), jam, dan cuaca memengaruhi pencahayaan kabin serta wajah penumpang (`setExternalLight`).
- Penumpang ditempatkan memakai `seat` (`driver`, `passenger`, `rearLeft`, `rearRight`) dengan identitas `castId` yang sama seperti shot eksterior, dan tangan pengemudi mengikuti putaran setir.

## 3. Interaksi Karakter & 2D IK (`scripts/interaction.mjs`)

Hook `injectActorIK` dipasang secara non-destruktif pada `Human-Studio.html` dan `Ghost-Studio.html` tepat setelah `directHands()`. Semua aksi berjangkar mengikuti urutan 6 fase:
**Perhatian (`attention`) → Persiapan (`preparation`) → Gerakan (`motion`) → Kontak (`contact`) → Respons (`response`) → Reaksi (`reaction`)**.

Aksi yang didukung di `shot.interactions`:
- Kendaraan: `driveCar`, `sitInVehicle`, `rideMotorcycle` (mendukung `sideOffset` agar kartu 2D pengendara tidak terpotong bodi motor dan pinggul otomatis sejajar jok).
- Pintu & ruang: `openDoor`, `closeDoor`, `sit`, `stand`, `toggleSwitch`, `pressButton`.
- Benda & perangkat: `pickup`, `putdown`, `holdPhone`, `tapPhone`, `openLaptop`, `write`, `carryBag`, `useFlashlight`.
- Properti interaktif (`shot.interactiveProps`): `door` (daun pintu berengsel + gagang kuningan), `switch` (sakelar + `PointLight` ruangan), `flashlight` (senter + `SpotLight` & kerucut cahaya mengikuti arah tangan), `bag`, dan `pickup`.
- Insert 2D close-up (`insert` di dalam interaksi): merender panel sisipan gaya tinta Nocturne untuk tombol lift, layar ponsel hidup, sakelar, atau gagang pintu saat jari terlalu kecil pada kamera ruang.

## 4. Sistem Layar Perangkat (`scripts/screens.mjs`)

Tambahkan `shot.screens` untuk memunculkan layar dinamis berbasis `CanvasTexture` (atau `imageDataUrl`) dengan `PointLight` otomatis yang memancarkan warna dan intensitas sesuai isi layar ke wajah tokoh di dekatnya.

- **Perangkat (`device`)**: `smartphone`, `laptop` (tutup berengsel `lidAngle`), `monitor`, `tv`, `cctv`, `elevator`, `clock`, `dashboard`.
- **Mode konten (`mode`)**: `chat`, `call`, `news`, `photo`, `video`, `map`, `cctv`, `elevator`, `clock`, `dashboard`, `app`, `off`.
- **Kontrol dinamis**: `battery`, `signal`, `noSignal`, `clockStart`, `clockFrozen`, `notification`, `touches`, `glitch`, `power`, `events` (diskrit per detik), dan `keys` (interpolasi halus). Saat `mode: "off"` atau `power: 0`, pancaran cahaya mati dan hanya menyisakan pantulan kaca gelap.

## 5. QA Interaksi & Benchmark RTX 4060 (`scripts/interaction-qa.mjs`)

Pemeriksaan berjalan otomatis sebelum dan sesudah render (`render.mjs` menyimpan hasil pada `p3PlanCheck` dan `report[].p3qa`):
- **Statis (`checkP3Plan`)**: verifikasi putaran roda vs jarak, kendaraan tetap dalam lajur, kecocokan dunia/cuaca kabin-eksterior, skala karakter, dan keterkaitan aktor-interaksi.
- **Runtime (`analyzeP3Telemetry`)**: jarak kontak tangan (`FLOATING_HAND`), penetrasi tubuh, keselarasan tinggi pinggul terhadap jok (`SEAT_POSTURE`), pergeseran kaki saat diam (`FOOT_SLIDE`), slip roda riil, jumlah frame `cabinSync`, dan ketepatan waktu respons benda terhadap momen kontak (`RESPONSE_TIMING`).
- **Benchmark GPU nyata (RTX 4060 Laptop GPU 8 GB, 1920×1080)**: uji `probe` 6 worker paralel pada `uji-kendaraan.json` (48 frame total termasuk kabin sinkron dua-dunia, kendaraan dan aktor) selesai dalam **15,88 detik** dengan 0 *error* WebGL/VRAM dan `maxWheelSlip <= 0.001`.

## Batasan P3 yang Tercatat Jujur

- Karakter tetap berupa bidang ilustrasi 2D; hindari memutar kamera 360° mengitari karakter atau motor di luar sudut tampak depan/samping/belakang yang tersedia. Untuk kontak jari sangat dekat, gunakan `insert` 2D.
- Pada `rideMotorcycle`, jarak 3D penuh ke stang sisi jauh menyertakan ketebalan melintang motor (±0,34 m) karena kartu 2D berada pada satu bidang; periksa hasil visual dari samping/tiga-perempat.
- Mode layar `video` mendukung elemen media/gambar yang disediakan secara lokal, namun pemutaran video dekoder penuh bergantung dukungan codec Chromium lokal (untuk hasil paling deterministik antarworker gunakan urutan frame atau mode prosedural).
- Pencahayaan `cabinSync` mensimulasikan sapuan lampu jalan rute dan langit eksterior secara sinkron, namun tidak melakukan *ray-traced* refleksi pohon nyata pada permukaan kaca interior.
