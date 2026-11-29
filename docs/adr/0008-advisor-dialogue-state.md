# ADR 0008: Status percakapan dan draf asisten

Tanggal: 29 November 2026. Status: diterapkan di lokal; belum dideploy.

## Masalah

Balasan singkat seperti "memang double" bisa dianggap tidak jelas meskipun sebelumnya asisten membahas transaksi duplikat. Riwayat teks tidak menyimpan status draf atau hasil konfirmasi sebagai konteks terstruktur. Mengulangi nama rekening juga bisa menghasilkan beberapa draf untuk satu permintaan.

## Keputusan

Tabel `advisor_dialogues` menyimpan satu status per pasangan pengguna dan buku: `idle`, `collecting`, `duplicate`, atau `ready`. Status menyimpan kandidat aksi yang telah divalidasi, lampiran aktif, rekening yang dipilih pengguna, dan ID draf. Status bukan input API dan tidak dapat diubah langsung oleh pengguna atau dokumen.

Pemeriksa topik tetap membaca seluruh pesan terbaru. Pesan campuran yang meminta transaksi sekaligus tutorial PHP ditolak sebelum penjawab, perubahan draf, atau eksekusi. Penolakan mempertahankan status sebelumnya dan menambahkan pertanyaan lanjutan yang relevan. Ketidakjelasan aksi tidak boleh dianggap sebagai ketidakjelasan topik keuangan.

Server membandingkan kandidat transaksi pemasukan/pengeluaran dengan transaksi aktif dalam buku yang sama berdasarkan jenis, rekening, tanggal, dan nominal. Kecocokan adalah peringatan transaksi serupa, bukan bukti bahwa dua transaksi pasti sama. Kandidat ditahan sampai pengguna menyetujui pencatatan kedua melalui balasan lengkap yang dikenali. Persetujuan hanya berlaku untuk rincian kandidat tersebut; perubahan rincian memerlukan pemeriksaan ulang.

Dalam mode konfirmasi, rekening BCA yang cocok tunggal dengan petunjuk BCA QRIS boleh mengisi draf untuk diperiksa. Petunjuk nota sendiri tidak mengizinkan pemilihan rekening untuk eksekusi otomatis dalam mode langsung. Jika pengguna hanya menjawab "bank" dan ada beberapa rekening bank, server menanyakan pilihan yang spesifik tanpa mengganti draf.

Draf identik yang diulang memakai ID aksi yang sama. Jika rincian berubah, draf lama dibatalkan dan diganti dengan draf baru, sehingga tombol konfirmasi lama tidak bisa menyimpan rincian berbeda. Versi status diperiksa dan pembatalan/pembuatan draf disimpan dalam satu transaksi database. Dua generasi bersamaan tidak boleh menghasilkan dua draf aktif dari status awal yang sama. Konfirmasi tetap memakai klaim aksi atomik dan idempotency key transaksi yang sudah ada.

Menghapus riwayat menaikkan versi status dan mengosongkannya. Generasi yang masih berjalan dengan versi lama tidak boleh memulihkan draf atau lampiran. Status ikut dibersihkan saat buku/pengguna dihapus dan ikut ekspor data pengguna.

## Batas dan pengujian

Penilaian topik, penggalian rincian awal, dan pemeriksaan keluaran masih menggunakan LLM dan bisa gagal. Kegagalan tidak meloloskan mutasi. Status tersimpan dan pemeriksaan duplikat tidak menggantikan validasi skema, akses buku, atau pemeriksaan izin mode langsung.

Migrasi: `0024_orange_doctor_spectrum.sql`. Tes integrasi memakai database development lokal, termasuk reload, isolasi pengguna/buku, pesan campuran, penggantian rekening, draf lama, klik ganda, permintaan bersamaan, dan penghapusan riwayat saat generasi berjalan. Skrip `tooling/qa-advisor-dialogue.ts` menguji provider asli dengan pengguna uji terpisah, membersihkan fixture, dan menolak target database nonlokal.
