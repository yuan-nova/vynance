# QA advice dan notifikasi keuangan

Tanggal: 2026-11-30. Seluruh fixture dan uji pengiriman palsu memakai database lokal, bukan data produksi.

- Suite final: API 210 lulus; shared 161; web 8; database 1. Total 380 tes lulus tanpa kegagalan. Regresi advisor/provider 91 tes lulus; suite chat terbaru 25 tes lulus termasuk satu tes baru untuk retry jawaban yang dibatasi, guard ulang, serta larangan memperkenalkan aksi saat retry.
- Typecheck seluruh workspace, lint, dan build web lulus. Lint menyisakan 15 peringatan yang sudah ada. Audit dependency mencatat satu masalah moderate pada esbuild tooling pengembangan (GHSA-67mh-4wv8-2f99), tanpa high/critical.
- Tes skenario memeriksa makan 300rb untuk 3 hari dengan rentang 70–100rb/hari, tambahan jalan-jalan 300rb, alternatif lebih kecil, batas angka, bulan kabisat, rekening yang bukan kas likuid, dan urutan pembayaran sebelum pemasukan.
- Tes integrasi memeriksa agregasi lebih dari 50 transaksi, isolasi pengguna/buku, anggota keluar, buku dihapus, toggle, antrean bersamaan, lease/retry, subscription kedaluwarsa, backlog, jeda chat, eskalasi, serta risiko yang selesai lalu muncul kembali.
- Service worker diuji dengan tautan buku yang sah dan URL berbahaya. Uji browser fondasi push ada di `../agenda/README.md`.
- `tooling/qa-advisor-advice.ts` memanggil provider sebenarnya dengan fixture sintetis dan tindakan dalam mode konfirmasi. `initial-results.json` menyimpan temuan guard terlalu ketat; `pre-budget-meaning-results.json` menyimpan temuan over budget yang sempat dianggap tagihan baru. Aturan advisor dan guard diperjelas agar pengeluaran lama tidak dihitung dua kali. `live-results.json` menyimpan pengujian terakhir. Empat percakapan harus terjawab utuh, lima contoh jawaban buruk harus ditolak, dan tidak boleh ada mutasi otomatis. Kelulusan ini bukan jaminan seluruh keluaran model selalu benar.

Penerimaan notifikasi di HP fisik belum dapat diverifikasi dari lingkungan pengembangan. Pengguna perlu mengaktifkan notifikasi pada perangkat; untuk iPhone, pasang aplikasi ke Home Screen terlebih dahulu. Izin browser, koneksi, dan pengaturan OS memengaruhi pengiriman. Uji provider dan browser tidak membuktikan pengiriman tepat waktu pada seluruh perangkat.
