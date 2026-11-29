# Bukti QA — Dropdown dan aksi hapus

Tanggal: 2026-11-30. Diuji pada aplikasi pengembangan dan API sebenarnya menggunakan pengguna sintetis yang dibersihkan setelah pengujian.

Dropdown memakai komponen `Select` bersama. Picker tetap native; ikon SVG mengikuti tema, berada 16 px dari border, dan teks memiliki ruang kanan 52 px. Label terhubung melalui ID unik. Pada forced colors, ikon custom disembunyikan dan panah native dipulihkan.

Aksi hapus memakai varian `danger` untuk teks/ikon merah, sementara konfirmasi tetap `destructive` dengan latar merah. Delapan belas aksi Button/IconButton di seluruh sumber sudah diperiksa tanpa ada yang tertinggal. Penghapus pengingat memakai chip merah. Baris demo dan slip gaji menampilkan ikon hapus merah yang jelas.

| Pemeriksaan | Hasil |
|---|---|
| Pilihan dropdown tetap dapat diubah | Lulus |
| Label panjang pada lebar 320 dan 390 px | Lulus; teks dipangkas sebelum ruang panah |
| Jarak ikon dari border dan tinggi input | Minimal 16 px dan 48 px, diverifikasi dari posisi DOM |
| Tema terang/gelap dan forced colors | Lulus |
| Aksi hapus detail agenda, bulk, chip, akun dan slip gaji | Warna merah diverifikasi dari computed style |
| Slip gaji di layar 320 px | Tidak ada overflow horizontal halaman |

Bukti: `select-*.png`, `delete-sheet-*.png`, `delete-bulk-390-light.png`, `delete-payslip-320-light.png`, `results.json`.

Jalankan: `bun tooling/qa-agenda-browser.ts tooling/qa-ui-controls.ts`.

Batas: pengujian menggunakan Chrome desktop dengan viewport HP; menu picker sistem Android/iOS dan perangkat fisik belum diuji.
