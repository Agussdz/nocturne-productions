# P4 • Cinematic Director, VO Sync, Character Acting, Horror Direction & Automated QA Engine

Fase P4 melengkapi P0–P3 menjadi mesin penyutradaraan, sinkronisasi voice-over, akting karakter 2D mendalam, pengarahan horor berbasis sebab-akibat, QA visual/audio otomatis, serta optimasi render RTX 4060 yang siap dipakai berulang lintas episode.

## Bahan Acuan & Bukti Uji P4

- [Grid 6-panel sinematik P4](gallery/sinematik-p4.jpg) • [Lembar Start / Mid / End 6 shot](gallery/sinematik-p4-sme.jpg) • [Konfigurasi uji](../assets/uji-sinematik-p4.json) • [Fixture VO uji](../assets/uji-vo-p4.wav) & [SRT](../assets/uji-vo-p4.srt).
- Memperlihatkan rangkaian 6 shot bervariasi (*establishing* kabut Wisma Kemuning → *over-the-shoulder* lorong hotel → *close-up* reaksi & kedip lampu + blackout → *rack focus* bayangan & siluet kejauhan → *low angle* pintu `304` terbuka sendiri → *reveal* arwah Kuntilanak dengan *stillHorror* & reaksi *shock* Dina), seluruhnya tersinkron dengan audio VO (`avDeltaSeconds: 0.000`, `durationDelta: 0.002s`, 0 isu QA). Video 1080p dapat dirender ulang kapan saja lewat perintah di bawah.

```text
node scripts/check-p4.mjs
node scripts/render.mjs grid assets/uji-sinematik-p4.json work/p4-grid 3 1280
node scripts/render.mjs clips assets/uji-sinematik-p4.json work/p4-film 6 1920
node scripts/render.mjs clips assets/uji-sinematik-p4.json work/p4-film 6 1920 --resume
node scripts/qa-suite.mjs work/p4-film/sequence.mp4 assets/uji-sinematik-p4.json work/p4-qa
node scripts/benchmark.mjs assets/uji-kendaraan.json work/bench-rtx4060 1,2,4,6 1920
```

## 1. Narrative Intelligence (`scripts/narrative.mjs`)

- `analyzeNarrative(input)`: membedah naskah/VO horor Indonesia menjadi *Story Bible* terstruktur: tokoh utama (`protagonists`), sampingan (`supporting`), NPC (`npcs`), arwah + identitas manusianya (`ghosts[].humanIdentity`), lokasi (otomatis memprioritaskan `interior-anthology`, `house-interior`, `interior-hospital`, `road-highway`, `forest`, bukan `nocturne-317`), waktu, cuaca, properti, emosi, rantai sebab-akibat (`causalityChain`), ledger info diketahui penonton vs tersembunyi (`audienceKnows` / `hiddenInfo`), petunjuk (`clues`), *foreshadowing*, klimaks, *plot twist*, dan aturan supernatural (`supernaturalRules`).
- `validateNarrative(storyBible)`: memeriksa kelengkapan identitas arwah, mencegah bocoran prematur (`PREMATURE_SPOILER`), dan memberi peringatan jika jatuh ke studio lama `nocturne-317`.
- `formatStage1Brief(storyBible, voSummary)`: mencetak ringkasan & tabel **Tahap 1 — Diskusi** siap tinjau sebelum masuk Tahap 2.

## 2. Voice-Over Synchronization (`scripts/vo-sync.mjs`)

- `probeAudio(audioPath)` & `detectSpeechAndPauses(audioPath)`: membaca durasi aktual, segmen ucapan nyata, dan jeda (`breath`, `beat`, `suspense`) langsung dari file audio lewat `ffprobe` & `ffmpeg silencedetect`.
- `buildVoTimeline({ audioPath, transcript, subtitlesPath, wordTimestamps, requireAudio })`:
  - **Aturan ketat anti-timestamp palsu**: apabila `audioPath` belum tersedia, fungsi **tidak pernah** membuat timestamp kata palsu (`audioAvailable: false, timingSource: 'estimated_no_audio', words: []`), dan melempar error jika `requireAudio: true`.
  - Apabila audio nyata tersedia, menghasilkan timestamp kata & frasa (`audio_exact` bila ada SRT/VTT/JSON atau `audio_silence_aligned` memakai batas jeda nyata).
- `deriveSyncTracks(voTimeline, { fps })`: menurunkan `mouthTrack` (lip-sync saat berbicara & menutup mulut saat jeda), `actionCues`, `expressionCues`, `sfxCues`, dan `visualCues`.
- `muxAudioToVideo({ videoPath, voPath, ambientPath, sfxFiles, outPath })`: mencampur VO + ambient + SFX ber-timestamp menjadi AAC 192 kbps 48 kHz dan memasangnya otomatis pada render `clips` ketika `plan.audio.vo` diisi.

## 3. Cinematic Shot Director (`scripts/director.mjs`)

- Menyediakan **17 jenis shot sinematik** di `SHOT_GRAMMAR`: `establishing`, `wide`, `medium`, `closeUp`, `extremeCloseUp`, `overTheShoulder`, `pov`, `lowAngle`, `highAngle`, `tracking`, `dolly`, `pan`, `tilt`, `reveal`, `insert`, `reaction`, dan `rackFocus`.
- `decomposeActionSequence(actionKind, totalSeconds)`: memecah aksi panjang (seperti *"Dia berlari menuju rumah"*) menjadi rangkaian multi-shot 3–5 detik bervariasi (*behind-back* → *tracking* → *low angle* → *close-up* → *POV* → *insert*), bukan satu *wide shot* monoton 20 detik.
- `enforce2DViewSafety(shot)`: membatasi orbit yaw di sekitar bidang karakter 2D (`<= 0,42 rad`) agar karakter ilustrasi 2D tidak pernah terlihat gepeng; pergantian sudut dilakukan lewat potongan sinematik antar-tampak (`front` / `side` / `back`).
- `auditDirectorGrammar(plan)`: mendeteksi shot terlalu panjang monoton, kamera diam beku, jenis shot berulang berturut-turut, dan orbit 360° berbahaya (`FLAT_2D_ORBIT`).

## 4. Character Acting Engine (`scripts/acting.mjs`)

Terhubung langsung ke seluruh kanal ekspresi `Human-Studio.html` & `Ghost-Studio.html` melalui `studio.mjs`:
- **Kedipan natural** (siklus deterministik 2,7–4,3 dtk + kedip cue, otomatis ditahan pada mode `stillHorror`).
- **Arah mata & mikro-saccade** (`gazeX`, `gazeY`, `pupilScale`), **gerakan alis** (`browY`, `browRot`, `browBias`), **mulut & lip-sync VO** (`talkOpen`, `curve`, `round`, `clench`, `lipShake`), **gerak kepala & lirikan** (`headTilt`, `headX`, `glanceAmt`), **napas dada & gerak sekunder** (`chest`, `bobY`, `bobX`, `lean`), serta **reaksi kaget/recoil fisik** (`recoil`, `shock`, `sweat`, `tears`).
- 9 preset emosi: `neutral`, `curious`, `uneasy`, `dread`, `panic`, `shock`, `relief`, `trance`, dan `stillHorror`.
- `auditActingDensity(plan)`: memeriksa wajah yang tampil > 2,5 dtk agar tidak kosong tanpa alasan (kecuali ditandai `intentionalStillness: true`).

## 5. Horror Direction Engine (`scripts/horror.mjs`)

Semua efek horor berjalan deterministik antarworker berdasarkan waktu cerita (`shot.horror`):
- `lampFlicker`: kedipan lampu tegang dengan penurun voltase organik, perubahan warna dingin, dan *blackout* singkat terarah (sinkron pada lampu utama, pantulan, dan bayangan wajah).
- `creakDoor`: pintu berengsel bergerak terbuka perlahan dengan kurva ragu-merayap (`interactiveProps` dengan `wallFrame: true` & plakat opsional `roomNumber`).
- `fogSurge`: kabut/embun merayap menebal saat ketegangan naik.
- `shadowReveal`: siluet mendekat di luar layar yang melempar bayangan panjang menyapu lantai/dinding sebelum sosok tampak.
- `distantFigure`: siluet samar melintas di ruang negatif kejauhan.
- `rackFocus` & `vignette`: pengalihan fokus visual lembut tanpa mengaburkan garis tinta Nocturne.

## 6. Automated Visual & A/V QA Engine (`scripts/qa-suite.mjs`)

Satu perintah `node scripts/qa-suite.mjs <video.mp4> <plan.json> <outDir>` menghasilkan:
- `contact-sheet.jpg` (timeline gerak 4×4), `grid-6.jpg` (grid 3×2), dan `sme-sheet.jpg` (triptych **Start / Middle / End** setiap shot untuk pemeriksaan visual mandiri).
- Audit otomatis terpadu (`qa-report.json`): deteksi shot monoton, `freezedetect` (dibedakan dari `intentionalStillness`), `inspectFlicker` di luar potongan, rasio kedalaman z-fighting, orbit 2D gepeng, skala/duplikasi/kontinuitas karakter, pemeriksaan teks layar/papan (`PLACEHOLDER_TEXT`, `MOJIBAKE_TEXT`), deteksi area datar polos & lingkungan beku (`motionDelta`), serta sinkronisasi & kekerasan audio (`volumedetect` + `avDeltaSeconds`).

## 7. Optimasi Render RTX 4060, Resume & Benchmark (`scripts/render.mjs`, `scripts/benchmark.mjs`)

- **Resume per shot (`--resume`)**: setiap shot menyimpan manifest SHA-256 (`<shot>.manifest.json`). Saat render dilanjutkan, shot yang valid & tidak berubah dilewati otomatis (`[RESUME] skipped valid shot`), dan render ulang satu shot (`[shot-id]`) langsung menggabungkan ulang `sequence.mp4` + mux audio VO.
- **Pembersihan VRAM antarshot**: `closeShot()` membebaskan konteks `WebGLRenderer` setiap shot selesai agar pemakaian VRAM tetap lega pada GPU 8 GB.
- **Hasil Benchmark Nyata NVIDIA GeForce RTX 4060 Laptop GPU (8188 MiB VRAM, 1920×1080, adegan berat `uji-kendaraan.json`)**:
  - Uji skala paralel probe: 1 worker `0,35 fps` | 2 worker `0,93 fps` | 4 worker `1,52 fps` | **6 worker `2,15 fps` (6,1× lebih cepat, direkomendasikan)** dengan **puncak VRAM nyata `3024 MiB / 8188 MiB` (37%)** dan **puncak utilisasi GPU `84%`** (terukur langsung lewat polling asinkron `nvidia-smi`).
  - **Konsistensi antarworker**: `worker0 vs worker1 MAD = 0.0000` (identik sempurna lintas worker).

## Keterbatasan Jujur P4 yang Dicatat

- Fixture audio `assets/uji-vo-p4.wav` dibuat dengan Windows SAPI TTS sebagai bahan uji teknis pipeline VO-sync & muxing (untuk episode nyata gunakan rekaman VO manusia asli dari kreator).
- Tanpa file transkripsi/SRT berbasis *forced aligner* (seperti WhisperX), `vo-sync.mjs` menyelaraskan kata secara proporsional di dalam segmen ucapan nyata (`audio_silence_aligned`), bukan *phoneme-level ASR*. Bila tersedia SRT/JSON timestamp dari alat transkripsi, masukkan lewat `subtitlesPath` atau `wordTimestamps` untuk akurasi `audio_exact`.
- Efek `rackFocus` menerapkan gradasi fokus atmosferik berbasis 2D post-overlay agar tinta ilustrasi 2D tetap tajam dan hemat VRAM (bukan *multi-pass optical bokeh shader* 3D penuh).
