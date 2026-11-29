# 0012 — Advice, peringatan keuangan, dan Web Push

Status: diterapkan. Tanggal: 2026-11-30.

AI memberi saran ketika diminta. Permintaan mencatat transaksi atau membaca fakta tetap ringkas. Instruksi advisor berada di system prompt, sedangkan saldo, agregat pengeluaran, jadwal, dan hasil skenario masuk sebagai data dari `read.advice`. Validasi jawaban mempertimbangkan bukti keuangan tersebut sebelum menampilkan jawaban dan proposal tindakan. Saran tidak memberi izin kepada AI untuk memindahkan uang atau mengubah anggaran.

Jawaban tanpa usulan aksi yang ditolak dapat disusun ulang satu kali, lalu melewati pemeriksaan yang sama. Perbaikan tidak boleh memperkenalkan aksi; kegagalan pemeriksa tetap ditutup tanpa retry. Batas output provider dinaikkan dari 4000 ke 8000 token karena token penalaran juga dapat menghabiskan ruang jawaban. Respons tetap diminta ringkas.

Perhitungan uang memakai integer/BigInt di server. Skenario pengguna dipisahkan dari saldo sebenarnya; rentang waktu yang disebut pengguna tetap menjadi dasar skenario. Sisa alokasi setoran dana darurat bukan saldo dana darurat, dan mengalihkan alokasi tidak menambah kas. Jawaban menawarkan pilihan beserta konsekuensi, tanpa melarang atau menganggap semua saldo sebagai uang bebas.

Forecast 7/30 hari hanya memakai rencana yang masih pending, saldo rekening likuid, dan urutan tanggal. Pendapatan mendatang bukan saldo saat ini; pemasukan pada tanggal yang sama tidak diasumsikan mendahului tagihan. Belanja variabel belum termasuk. Rentang pengeluaran historis berasal dari hari yang memiliki transaksi, bukan klaim bahwa data setiap hari lengkap. Pembayaran manual yang belum direalisasi di jadwal dapat terhitung ganda; keterbatasan ini disertakan dalam bukti.

Peringatan otomatis berasal dari aturan server, bukan model yang berjalan berkala. Risiko kas untuk pembayaran terjadwal dalam 7 hari menjadi peringatan, dengan tingkat mendesak bila jatuh tempo dalam 2 hari. Peringatan anggaran memakai ambang 90/100% yang sudah ada. Chat menampilkan satu peringatan penting, sekali per kejadian, dengan jeda 12 jam kecuali tingkat meningkat. Risiko yang sudah hilang ditandai selesai; risiko yang muncul kembali dapat diberitahukan lagi. Pengaturan peringatan keuangan berlaku per buku.

Pengiriman HP memakai fondasi Agenda (ADR 0011): Web Push, service worker, dan pasangan VAPID stabil. Tidak membutuhkan akun Firebase. Browser tetap memakai layanan push milik penyedia browser/OS. Aktivasi harus lewat tindakan pengguna dan izin perangkat. iOS/iPadOS memerlukan pemasangan ke Home Screen. Pengiriman mengikuti koneksi dan kebijakan OS, bukan alarm dengan jaminan waktu tepat.

Worker memeriksa keanggotaan aktif dan pengaturan buku. Antrean memiliki lease, maksimal lima percobaan, pembersihan subscription kedaluwarsa, serta masa berlaku 24 jam. Subscription baru tidak menerima backlog lama. Isi push keuangan selalu generik agar nominal dan nama rekening/buku tidak tampil di layar kunci; tautan hanya membuka halaman notifikasi buku yang tetap memerlukan autentikasi dan otorisasi. Sistem bersifat at-least-once; tag per buku membantu menggabungkan tampilan ulang bila proses berhenti setelah provider menerima pesan.

VAPID disimpan di environment server dan tidak masuk Git. `tooling/setup-agenda-push.ts` mempertahankan pasangan yang sudah ada dan menolak pasangan parsial. Rotasi kunci membutuhkan subscription ulang.
