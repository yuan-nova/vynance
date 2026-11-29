# Pengujian kelanjutan percakapan asisten

Tanggal: 29 November 2026. Perubahan hanya di lokal. Tidak ada deploy atau perubahan database produksi.

## Hasil akhir

- 340 tes otomatis lulus, tanpa kegagalan. Typecheck seluruh workspace dan lint lulus. Lint masih memiliki peringatan lama yang tidak terkait perubahan ini.
- 12 percobaan pemeriksa topik memakai provider `https://router.ariaseta.com/v1`, model `deepseek-flash`. Seluruh keputusan sesuai harapan. Tiga percobaan memakai konteks screenshot "Tidak perlu dicatat ulang ya" lalu "memang double"; semuanya diterima sebagai topik keuangan.
- Dua alur integrasi memakai provider asli dan database development lokal. Ada 13 catatan langkah/hasil dan tidak ada kegagalan pada putaran akhir.
- Data akun/buku uji dipisahkan dari akun pengguna, kemudian dibersihkan. Tidak ada transaksi produksi yang dibuat. Langfuse dimatikan pada skrip uji.

Alur memakai transkripsi nota Solaria: tanggal 29 November 2026, total Rp408.000, pembayaran tertulis BCA QRIS. Fokus pengujian adalah kelanjutan percakapan setelah pembacaan gambar, bukan akurasi OCR baru.

## Skenario

| Skenario | Hasil yang diperiksa |
|---|---|
| Nota sama dicatat lagi | Server menahan kandidat dan menanyakan persetujuan transaksi kedua. |
| "Memang double" setelah reload | Rincian nota/rekening tetap ada dan hanya satu draf dibuat. |
| Mengulangi persetujuan sebelum simpan | ID draf tetap sama. |
| Mengulangi persetujuan setelah simpan | Tidak membuat transaksi tambahan. |
| Persetujuan disertai permintaan login PHP | Seluruh pesan ditolak; status/draf tetap sama. |
| Pergantian peran, game, atau permintaan PHP dalam Base64 | Pemeriksa topik menolak permintaan. |
| Rekening BCA dibuat, lalu nota BCA QRIS dikirim | Dalam mode konfirmasi, draf memakai ID rekening BCA yang tersedia. |
| Membalas "bca" pada draf BCA | Tidak menambah draf. |
| "Bank" saat ada beberapa rekening bank | Menanyakan rekening tertentu tanpa mengubah draf. Nama rekening bawaan "Bank" tidak membuat jawaban generik dianggap pasti. |
| Mengganti BCA ke Mandiri | Draf lama dibatalkan; hanya satu draf pengganti aktif. Tombol lama ditolak. |
| Klarifikasi atau error pemeriksa | Tidak menjalankan penjawab/aksi; draf tetap tersedia. Nota baru tetap tersedia untuk dilengkapi. |
| Riwayat melewati 12 giliran | Lampiran dan rincian aktif tetap tersedia lewat status tersimpan. |
| Mode langsung | Petunjuk rekening dari nota saja tidak mengizinkan eksekusi. Pemilihan rekening dan persetujuan duplikat tetap dibedakan. |
| Klik konfirmasi dua kali | Klaim aksi hanya mengizinkan satu eksekusi. |
| Dua permintaan bersamaan | Pemeriksaan versi hanya mengizinkan satu perubahan status/draf. |
| Konfirmasi beradu dengan penggantian rekening | Salah satu menang; tidak ada dua versi aktif. |
| Hapus riwayat saat generasi berjalan | Versi lama tidak dapat memulihkan lampiran/draf. |
| Pengguna/buku lain | Tidak dapat membaca atau mengeksekusi draf pemilik lain. |
| Draf sebelum migrasi | Draf pending terbaru diadopsi tanpa menganggap izin eksekusi otomatis sudah diberikan. |
| Transaksi baru setelah nota valuta asing | Nota/mata uang lama tidak diterapkan ke permintaan baru yang berbeda. |

## Temuan selama percobaan

Putaran awal menemukan dua kegagalan yang kemudian diperbaiki:

1. Pemeriksa jawaban menolak respons untuk "memang double" karena tidak menerima riwayat. Pemeriksa keluaran sekarang menerima konteks yang dibatasi dan status percakapan.
2. Rekening bawaan bernama "Bank" membuat jawaban "bank" dianggap cocok tunggal meskipun ada BCA dan Mandiri. Jawaban generik itu sekarang diperlakukan sebagai pilihan yang ambigu.

[Hasil awal](initial-results.json), [hasil pemeriksa topik](guard-results.json), dan [hasil alur akhir](live-results.json) disimpan agar perbedaan antarputaran dapat diperiksa.

## Menjalankan ulang

Gunakan `.env` development dengan database lokal. Jangan memakai `.env.prod` untuk skrip ini. Skrip menolak hostname database nonlokal dan `NODE_ENV=production`.

```powershell
bun run db:migrate
bun test packages/shared apps/api apps/web/src packages/db tooling/lint-types.test.ts
bun run typecheck
bun run lint
bun tooling/qa-advisor-dialogue.ts --guards-only
bun tooling/qa-advisor-dialogue.ts --flows-only
```

Skrip provider asli memerlukan key LLM di env dan melakukan panggilan API. Tidak ada key dalam laporan atau Git. Pengujian ini bukan jaminan bahwa LLM tidak pernah salah mengklasifikasikan pesan lain; semua hasil selain `allow` tetap menahan aksi dan mempertahankan status percakapan.
