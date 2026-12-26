# DILOC Automator (`v2.4.1`)

Ekstensi Google Chrome / Microsoft Edge (**Manifest V3**) berbasis **100% Vanilla HTML5, CSS3, dan ES6+ JavaScript** untuk mengotomatiskan pengisian form web **E-Logsheet DILOC** dari file macro **`.pmr`** (PyMacroRecord) maupun **`.json`** (PMR Editor & format native **DILOC Automator**), lengkap dengan sinkronisasi master parameter terpusat **Cloud Firestore** (Read-Only REST API), mode **ONLINE DB** sementara dengan *live sync* otomatis dari koleksi `diloc_admin_mode`, acak digit pintar kontekstual (`±1` s/d `±3`), pemetaan dropdown panah 1-to-1, Export/Import preset JSON, modal progres 3 fase, Web Worker anti-throttle tab background, dan **Smooth Dark Mode**.

## Fitur Utama

- **Sinkronisasi Master Cloud Firestore & ONLINE DB (`firebase-config.js`, `firestore-sync.js`, `import.html`, `import.js`):** Menarik metadata parameter (`index`, `equipment`, `tag`, `unit`, `type`) untuk **Op. Lap 1 / 2 / 3** secara *Read-Only* melalui Firestore REST API v1 (`urea1b-project-database` / koleksi `diloc_master_parameter`: `oplap_1`, `oplap_2`, `oplap_3`) ke cache lokal, serta menyediakan fitur tersembunyi **ONLINE DB** (`diloc_admin_mode`: ID dokumen `oplap_1`, `oplap_2`, `oplap_3` dengan label kartu UI `OPERATOR 1`, `OPERATOR 2`, `OPERATOR 3`) di Mini Window Import lewat **5x klik** ikon robot merah (jeda maks `1000 ms`) lengkap dengan tombol **Exit** cepat, stempel waktu `DD/MM/YYYY HH:mm WIB` di tooltip, *live sync* otomatis yang terjeda saat `Play` (plus fetch terbaru tepat sebelum eksekusi), resume saat `Stop`/rem darurat, dan reset otomatis hanya setelah eksekusi `Play` selesai tuntas 100%.
- **Dual-Format Parser Dinamis (`parser.js`) & Export/Import Native (`options.js`):** Membaca log mentah `.pmr`, JSON terstruktur DILOC Editor, dan preset native `diloc-automator-preset`, mengonversi tombol panah dropdown (`Key.down` / `Key.up`) menjadi urutan opsi valid ke-*N*, mendukung **Export JSON** (`DILOC_OpLap{op}_{YYYY}-{MM}-{DD}_{HH}-{mm}.json`) beserta status centang per sel, serta validasi jumlah kolom dinamis sesuai data Firestore (dengan **Auto-Sync Safety Net** 1x otomatis saat jumlah sel belum cocok dengan cache lokal).
- **Deteksi Sel Non-Angka Otomatis & Randomize Kontekstual (`randomizer.js`, `options.js`):** Mengunci otomatis sel non-angka (teks, dropdown/select, status, boolean, nilai `0`) berdasarkan metadata `type`/`unit` dari Firestore dan isi sel, serta mengacak digit terakhir secara fisik (`0%–100%`, non-negatif) pada mode `All` atau `Selected`.
- **Smart Auto-Detect, Kursor Aktif 1-to-1 & Web Worker Anti-Throttle (`content.js`):** Memprioritaskan pengisian dari posisi kursor aktif dengan pemetaan kolom 1-to-1, otomatis mendeteksi baris kosong `.active-shift-time` dan `<select>` `"Select..."`, berjalan stabil pada kecepatan **Normal (`400 ms`)**, serta memakai 1 reusable Web Worker per eksekusi (dengan fallback CSP `setTimeout` otomatis).
- **Proteksi DOM DILOC Nyata & Auto-Reset Selektif:** Melewati atau menghentikan pengisian secara aman saat menyentuh sel terkunci, baris luar shift (`row-outside-shift`, `Jam belum tiba`) langsung ke modal Fase 3 tanpa macet, serta mereset hanya 3 pengaturan (`randomMode`, `typingSpeedMs`, `rowCount`) saat eksekusi 100% sukses (dan membersihkan sesi sementara **ONLINE DB** tanpa mengubah preset centang pengguna).
- **Override Luar Jam Aktif (`popup.js`, `content.js`):** Opsi per eksekusi untuk mengisi baris `row-outside-shift` yang sudah dibuka web DILOC, dimulai dari sel yang diklik, memakai nilai asli tanpa Randomize. Sel terkunci dan `Jam belum tiba` tetap diblokir.

## Struktur Repository

    /
    ├── index.html                  # Shell HTML ringan Universal Chrome Extension Workbench v1.4.0
    ├── workbench.css               # Stylesheet Chrome Native UI, popup popover 300px, DevTools drawer & mini window
    ├── workbench-simulators.js     # Modul standalone simulator (New Tab, DILOC E-Logsheet, & asset/HTML injector)
    ├── workbench-app.js            # Engine workbench (multi-tab browser, MV3 Chrome API shim, logger, & dummy injector)
    ├── server.js                   # Static Express server (port 3000) untuk preview lokal
    ├── package.json                # Konfigurasi server preview lokal
    ├── AI_RULES.md                 # Standar koding, CSP Manifest V3, dan aturan hemat token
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
        ├── randomizer.js
        ├── icons.js
        ├── theme-init.js
        ├── icons/
        │   ├── icon16.png
        │   ├── icon48.png
        │   └── icon128.png
        └── README.txt

## Live Preview di Workbench

1. Jalankan server preview (`npm run dev`), lalu buka `http://localhost:3000`.
2. **Universal Chrome Extension Workbench v1.4.0** (`index.html`, `workbench.css`, `workbench-simulators.js`, `workbench-app.js`) mengunci target ke folder `diloc-automator` dan menyediakan browser multi-tab Chrome native (tab terkunci `200px`, New Tab `+`, satu tombol reload terpadu di navbar, Address Bar, Popup Popover `300px` presisi tanpa space kosong di mobile/desktop, DevTools Drawer dengan tombol tutup `×` & `Copy` / `Copy All Log`, injeksi dummy stay-mounted instan, serta Floating Mini Window untuk `import.html`).
3. Gunakan tab simulator `https://diloc.local/elogsheet/160` (`161` / `162`), tombol **Dummy .pmr**, **Options**, serta **Console Log / Mock Storage Inspector** untuk menguji seluruh alur ekstensi tanpa menyentuh kode inti di `diloc-automator/`.

## Menjalankan Tes

`npm install`, `npx playwright install chromium` (sekali saja), lalu `npm test`. Tes memuat ekstensi asli di Chromium dengan halaman DILOC tiruan dan tanpa akses Firestore.

## Cara Pasang ke Browser (Load Unpacked)

1. Unduh atau ekstrak repository ini.
2. Buka `chrome://extensions` atau `edge://extensions` dan aktifkan **Developer mode**.
3. Klik **Load unpacked** dan pilih **hanya subfolder `/diloc-automator/`** (jangan pilih folder root `/`).

---

© 2026 — Developed by FIKRI
