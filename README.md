# DILOC Automator (`v2.5.0`)

Ekstensi Google Chrome / Microsoft Edge (**Manifest V3**) berbasis **100% Vanilla HTML5, CSS3, dan ES6+ JavaScript** untuk mengotomatiskan pengisian form web **E-Logsheet DILOC** dari file macro **`.pmr`** (PyMacroRecord) maupun **`.json`** (PMR Editor & format native **DILOC Automator**), lengkap dengan sinkronisasi master parameter terpusat **Cloud Firestore** (Read-Only REST API), mode **ONLINE DB** sementara dengan *live sync* otomatis dari koleksi `diloc_admin_mode`, pemetaan dropdown panah 1-to-1, Export/Import preset JSON, modal progres 3 fase, Web Worker anti-throttle tab background, dan **Smooth Dark Mode**.

## Fitur Utama

- **Sinkronisasi Master Cloud Firestore & ONLINE DB (`firebase-config.js`, `firestore-sync.js`, `import.html`, `import.js`):** Menarik metadata parameter (`index`, `equipment`, `tag`, `unit`, `type`) untuk **Op. Lap 1 / 2 / 3** secara *Read-Only* melalui Firestore REST API v1 (`urea1b-project-database` / koleksi `diloc_master_parameter`: `oplap_1`, `oplap_2`, `oplap_3`) ke cache lokal, serta menyediakan fitur tersembunyi **ONLINE DB** (`diloc_admin_mode`: ID dokumen `oplap_1`, `oplap_2`, `oplap_3` dengan label kartu UI `OPERATOR 1`, `OPERATOR 2`, `OPERATOR 3`) di Mini Window Import lewat **5x klik** ikon robot merah (jeda maks `1000 ms`) lengkap dengan tombol **Exit** cepat, stempel waktu `DD/MM/YYYY HH:mm WIB` di tooltip, *live sync* otomatis yang terjeda saat `Play` (plus fetch terbaru tepat sebelum eksekusi), resume saat `Stop`/rem darurat, dan reset otomatis hanya setelah eksekusi `Play` selesai tuntas 100%.
- **Dual-Format Parser Dinamis (`parser.js`) & Export/Import Native (`options.js`):** Membaca log mentah `.pmr`, JSON terstruktur DILOC Editor, dan preset native `diloc-automator-preset`, mengonversi tombol panah dropdown (`Key.down` / `Key.up`) menjadi urutan opsi valid ke-*N*, mendukung **Export JSON** (`DILOC_OpLap{op}_{YYYY}-{MM}-{DD}_{HH}-{mm}.json`), serta validasi jumlah kolom dinamis sesuai data Firestore (dengan **Auto-Sync Safety Net** 1x otomatis saat jumlah sel belum cocok dengan cache lokal).
- **Ambil dari DILOC Editor (`popup.js`, `firestore-sync.js`):** Satu tombol di popup memuat pembacaan operator sesuai tab aktif. Versi terbaru diambil lagi saat Play, dengan peringatan jika gagal. Dikunci 1 baris karena data hanya untuk satu jam.
- **Sel Kosong Dilewati (`content.js`):** Parameter tanpa nilai tidak menimpa isi DILOC dan disebut di modal akhir.
- **Smart Auto-Detect, Kursor Aktif 1-to-1 & Web Worker Anti-Throttle (`content.js`):** Memprioritaskan pengisian dari posisi kursor aktif dengan pemetaan kolom 1-to-1, otomatis mendeteksi baris kosong `.active-shift-time` dan `<select>` `"Select..."`, berjalan stabil pada kecepatan **Normal (`400 ms`)**, serta memakai 1 reusable Web Worker per eksekusi (dengan fallback CSP `setTimeout` otomatis).
- **Proteksi DOM DILOC Nyata & Auto-Reset Selektif:** Melewati atau menghentikan pengisian secara aman saat menyentuh sel terkunci, baris luar shift (`row-outside-shift`, `Jam belum tiba`) langsung ke modal Fase 3 tanpa macet, serta mereset pengaturan eksekusi (`rowCount`, `allowOutsideShift`) saat eksekusi 100% sukses (dan membersihkan sesi sementara **ONLINE DB**).
- **Override Luar Jam Aktif (`popup.js`, `content.js`):** Opsi per eksekusi untuk mengisi baris `row-outside-shift` yang sudah dibuka web DILOC, dimulai dari sel yang diklik. Sel terkunci dan `Jam belum tiba` tetap diblokir.

## Struktur Repository

    /
    ├── package.json                # Perintah tes
    ├── CLAUDE.md                   # Panduan pengembangan untuk Claude
    ├── CHANGELOG.md                # Catatan riwayat perubahan versi
    ├── README.md                   # Dokumentasi utama proyek
    ├── tests/                      # Tes end-to-end ekstensi (Playwright)
    └── diloc-automator/            # Folder inti ekstensi Manifest V3 (siap Load Unpacked)
        ├── manifest.json
        ├── firebase-config.js
        ├── firestore-sync.js
        ├── popup.html / popup.js
        ├── options.html / options.js
        ├── import.html / import.js
        ├── content.js
        ├── parser.js
        ├── preset-utils.js
        ├── icons.js
        ├── theme-init.js
        ├── icons/
        │   ├── icon16.png
        │   ├── icon48.png
        │   └── icon128.png
        └── README.txt

## Menjalankan Tes

`npm install`, `npx playwright install chromium` (sekali saja), lalu `npm test`. Tes memuat ekstensi asli di Chromium dengan halaman DILOC tiruan dan tanpa akses Firestore.

## Cara Pasang ke Browser (Load Unpacked)

1. Unduh atau ekstrak repository ini.
2. Buka `chrome://extensions` atau `edge://extensions` dan aktifkan **Developer mode**.
3. Klik **Load unpacked** dan pilih **hanya subfolder `/diloc-automator/`** (jangan pilih folder root `/`).

---

© 2026 — Developed by FIKRI
