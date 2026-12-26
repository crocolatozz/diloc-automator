====================================================
DILOC AUTOMATOR v2.6.0 — BROWSER EXTENSION
====================================================

Cara Install / Update (Load Unpacked):
1. Ekstrak file ZIP ini ke folder lokal (misal: D:\Extensions\diloc-automator atau ~/Documents/diloc-automator).
2. Buka Google Chrome atau Microsoft Edge, ketik di address bar:
   - Chrome: chrome://extensions
   - Edge  : edge://extensions
3. Aktifkan toggle "Developer mode" (Mode pengembang) di pojok kanan atas.
4. Klik tombol "Load unpacked" (Muat yang belum dibuka kemasannya) dan pilih folder hasil ekstrak (atau klik ikon Reload jika menimpa folder lama).

Pembaruan v2.6.0:
- Data DILOC Editor bisa diisi ke 1-4 baris sekaligus.
- Data tetap termuat setelah pengisian selesai, tidak perlu diambil ulang manual.
- Setiap Play mengambil data terbaru dulu. Jika gagal, tidak ada yang diisi.
- Play berikutnya tanpa klik sel mulai dari baris kosong, tidak menimpa sel terakhir.

Pembaruan v2.5.1:
- Opsi "Luar Jam Aktif" di Popup berganti nama menjadi "Di Luar Jam Aktif".
- Peringatan membedakan posisi yang belum didukung, menu DILOC lain, dan tab di luar DILOC.
- Logsheet posisi lain yang judulnya mirip Op. Lap 1-3 tidak lagi dikira Op. Lap 1-3.

Pembaruan v2.5.0:
- Fitur Randomize dihapus. Nilai yang diisi selalu sama dengan data sumber.
- Tombol "Ambil dari DILOC Editor" di Popup memuat pembacaan sesuai tab operator yang aktif (1 baris per pengambilan).
- Data terbaru diambil lagi saat Play, dengan peringatan di modal konfirmasi jika gagal.
- Ekstensi hanya jalan di https://apm.petrokimia-gresik.com, tidak lagi di semua website.
- Pengisian ditolak jika jumlah data tidak pas dengan kolom baris, supaya nilai tidak geser ke parameter lain.
- Sel yang diubah web setelah diisi dilaporkan di akhir.
- Sel yang datanya kosong dilewati, tidak lagi menghapus isi DILOC.

Pembaruan v2.4.1 (Bug Fix):
- Dropdown yang pilihannya tidak ada di web tidak lagi dihitung terisi atau dipaksa ke opsi terakhir. Kolomnya disebut di modal akhir untuk diisi manual.
- Jika baris yang terisi kurang dari yang diminta, modal akhir menampilkan peringatan dan setting tidak di-reset.

Pembaruan v2.4.0:
- Menambahkan opsi "Luar Jam Aktif" di Popup untuk mengisi baris di luar shift yang sudah diizinkan web DILOC. Klik sel awal, nyalakan opsi, lalu Play. Memakai nilai asli tanpa Randomize dan mati otomatis setelah pengisian sukses.

Pembaruan v2.3.1 (Bug Fix & UX Polish):
- Menambahkan tombol Exit cepat beraksen merah lembut di pojok kiri atas dalam kotak selector ONLINE DB (`import.html`, `import.js`) untuk langsung keluar ke mode upload `.pmr / .json` tanpa menghapus preset centang pengguna dan tanpa tombol refresh manual.
- Menambahkan live sync otomatis `diloc_admin_mode` (tanpa flicker bila identik), jeda otomatis saat eksekusi `Play`, fetch data terbaru tepat sebelum `START_MACRO` (fallback aman saat offline/error), resume otomatis saat `Stop`/rem darurat, serta reset state ONLINE DB hanya setelah eksekusi selesai tuntas 100%.
- Menampilkan stempel waktu pembaruan `DD/MM/YYYY HH:mm WIB` pada tooltip kartu Operator di Mini Window Import, Status Card Popup, dan pil file aktif Options, sambil mempertahankan layout v2.2.2/v2.3.0 dan footer © 2026 — Developed by FIKRI.

© 2026 — Developed by FIKRI
