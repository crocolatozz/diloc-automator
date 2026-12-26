# DILOC Automator

Ekstensi Chrome MV3 yang mengisi E-Logsheet DILOC (pabrik urea) dari pembacaan operator. Kode ekstensi ada di `diloc-automator/`; root hanya berisi tes dan dokumentasi. Untuk mencoba langsung, Load unpacked folder itu di Chrome.

## Alur data
DILOC Editor (HP, repo `diloc-editor`) → Firestore `diloc_admin_mode/oplap_1..3` → tombol "Ambil dari DILOC Editor" di popup → `content.js` mengisi tabel. File `.pmr`/`.json` adalah cadangan.

- `firestore-sync.js`: baca Firestore dan master parameter
- `parser.js`: `.pmr`/`.json` menjadi sequence sel dan simpan ke storage
- `popup.js`: pilih sumber, validasi operator, kirim `START_MACRO`
- `content.js`: modal 3 fase (di shadow root), pemetaan kolom, pengisian

## Aturan yang tidak boleh dilanggar
- Nilai yang diisi harus sama dengan sumbernya. Jangan menambah fitur yang mengarang, mengacak, atau menebak nilai.
- Sel yang gagal, kosong, atau tidak cocok dilaporkan ke pengguna, tidak dihitung terisi.
- Sel terkunci dan "Jam belum tiba" tidak pernah diisi.
- Data Editor boleh diisi ke 1-4 baris (keputusan pemilik proyek) dan tetap termuat setelah eksekusi. Setiap Play wajib berhasil mengambil versi terbaru sekali di awal; jika gagal, jangan mengisi apa pun.
- Format dokumen Editor (`exportedAt`, `cells[].value/type`) dipakai bersama. Perubahan harus dicek di kedua repo.
- Tidak ada peringatan umur data atau angka lama: nilai antar jam wajar sama, jadi pemilik proyek memutuskan fitur itu dihapus.

## Konvensi
- Content script hanya untuk `https://apm.petrokimia-gresik.com/*` (`/elogsheet/160..162` = Op. Lap 1..3). Jangan kembali ke `<all_urls>`.
- Vanilla JS tanpa build, tanpa CDN. CSP ketat: tidak ada `<script>` inline atau atribut `on*`.
- UI berbahasa Indonesia, dukung mode terang dan gelap lewat CSS variables.
- Ikon lewat `renderIcon()` / `data-icon` di `icons.js`. Jangan mengubah ikon PNG.
- Footer `© 2026 — Developed by FIKRI` wajib di `popup.html` dan `options.html`.
- Semver. Naikkan versi bersamaan di `manifest.json`, badge `popup.html` dan `options.html`, fallback `options.js`, `diloc-automator/README.txt`, `README.md`, dan `CHANGELOG.md`.

## Tes
`npm test` memuat ekstensi asli di Chromium dengan halaman DILOC tiruan. Firestore selalu diblokir atau ditiru; jangan pernah menulis ke database asli dari tes. `SHOT=/path/awalan npm test` menyimpan screenshot.
