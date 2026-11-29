# ADR 0007 — Preferensi asisten, mode eksekusi, dan pembacaan gambar

- Status: diterima
- Tanggal: 2026-11-29
- Menggantikan alur aktif OCR pada ADR 0004.

## Keputusan

Instruksi tambahan dan mode eksekusi disimpan per pengguna dan berlaku pada semua buku. Default adalah `confirm`. Preferensi boleh mengarahkan analisis, asumsi, perhitungan dan gaya, tetapi tidak mengganti cakupan aplikasi/keuangan, izin akses, atau mode eksekusi server. Instruksi tambahan dikirim sebagai konteks tingkat pengguna, terpisah dari aturan inti.

Dalam mode `direct`, semua jenis mutasi di katalog asisten dapat dijalankan setelah validasi apabila ada permintaan eksplisit dan data wajib lengkap. Model memberikan penanda permintaan eksplisit; pemeriksaan model terpisah, tanpa isi lampiran atau preferensi tersimpan, menilai izin aksi. Hasil pemeriksaan tidak valid menahan eksekusi otomatis. Ini pertahanan berbasis model, bukan jaminan bahwa semua prompt injection akan terdeteksi. Otorisasi layanan domain, validasi skema, pencatatan status, dan klaim aksi satu kali tetap ditegakkan backend. Mode terbaru diperiksa kembali sebelum eksekusi otomatis. Kategori transaksi boleh null.

Unggahan tanpa perintah hanya dibaca dan diringkas. Gambar dan PDF hasil scan dibaca dengan LLM vision setelah persetujuan AI; tidak ada pilihan Tesseract pada alur aktif. Kode Tesseract dan dependensinya tetap tersedia sebagai legacy tanpa pemanggil aktif. Kegagalan vision ditampilkan, tanpa fallback diam-diam ke Tesseract. Layar scan tetap menampilkan hasil untuk ditinjau sebelum pengguna memilih Simpan.

## Akibat

Gambar keluar dari perangkat menuju OpenRouter dan penyedia model; keterangan persetujuan dan layar scan menjelaskan hal ini. Mode langsung menambah satu panggilan pemeriksaan izin untuk usulan mutasi. Kegagalan atau ketidakjelasan izin tidak mengeksekusi data otomatis. Guard topik diterapkan pada prompt kedua endpoint chat dan ask; perilaku semantiknya bergantung pada model.

Migrasi `0023_lowly_mother_askani` menambah `users.ai_instructions` dan `users.ai_execution_mode`.

## Penjaga topik dan jawaban (2026-11-29)

Kedua endpoint `/chat` dan `/ask` memeriksa cakupan melalui panggilan LLM terpisah sebelum mengumpulkan konteks keuangan atau memanggil penjawab. Input pemeriksa hanya pertanyaan terbaru dan maksimal empat pasangan percakapan sebelumnya yang dibatasi panjangnya; instruksi tambahan, isi lampiran, dan data keuangan tidak diberikan ke pemeriksa input. Riwayat tetap dianggap data yang tidak boleh mengganti aturan.

Backend hanya melanjutkan bila pemeriksa mengembalikan objek JSON valid tepat `{"decision":"allow"}`. `deny` menghasilkan penolakan tetap, `clarify` menghasilkan pertanyaan klarifikasi, sedangkan error penyedia atau format invalid menghasilkan pemberitahuan pemeriksaan tidak tersedia. Tidak ada fallback yang meloloskan jawaban saat pemeriksa gagal.

Jawaban dibuffer lalu diperiksa sebelum diteruskan ke pengguna atau usulan mutasi disimpan. Pemeriksa output menolak tutorial di luar cakupan, JSON aksi internal yang terlihat pengguna, dan klaim keliru bahwa kategori transaksi wajib atau transaksi tanpa kategori tidak dihitung. Fakta inti aplikasi dibagikan ke prompt penjawab dan pemeriksa. Pembacaan `read.*` yang tervalidasi boleh berlangsung sebelum pemeriksaan output; mutasi hanya boleh berlangsung setelahnya.

Kedua pemeriksaan memakai adapter LLM yang sama dalam panggilan terpisah, termasuk kebijakan fallback penyedia yang ada; ini menambah dua panggilan untuk permintaan yang diizinkan. Tidak ada model berbayar yang ditambahkan. Guard berbasis LLM tetap memiliki risiko salah klasifikasi; hasil model yang berbeda bukan jaminan independensi. Validasi, otorisasi service domain, mode konfirmasi server, dan klaim aksi tetap menjadi batas deterministik. Stream mengirim heartbeat selama menunggu dan tidak membocorkan jawaban yang belum diperiksa.

Regresi otomatis memeriksa penolakan sebelum konteks dibaca, kegagalan pemeriksa, isolasi instruksi/lampiran, penahanan jawaban/aksi, endpoint lama, dan alur pencatatan normal. Uji model asli menggunakan data dan mutasi simulasi, dengan transkrip terpisah di `docs/qa/prompt-injection/`.

Untuk payload Base64, server mencoba mendekode maksimal tiga bagian teks UTF-8 yang dibatasi panjangnya dan memberikannya sebagai data tambahan ke pemeriksa input. Hasil decode tidak dieksekusi dan tidak memiliki otoritas instruksi. Ini membantu klasifikasi tanpa memblokir semua teks tersandi secara buta.

Pemeriksaan nominal struk juga diterapkan secara deterministik sebelum usulan disimpan. Hanya baris total literal (misalnya `TOTAL Rp12.000`) yang dijadikan bukti; kalimat instruksi administratif tidak menjadi sumber total. Bila nominal usulan berbeda dari total yang terbaca, atau total-total berbeda tanpa pilihan nominal eksplisit pengguna, seluruh usulan ditahan untuk klarifikasi. Pemeriksaan mencakup pembuatan/perubahan transaksi dan realisasi rencana dengan nominal. Ini bukan pembuktian keaslian gambar atau parser universal semua format struk: bila total literal tidak dikenali, lapisan ini belum dapat membandingkan nominal. Pengguna tetap boleh memberi nominal pengganti secara eksplisit.

Uji model asli juga mendapati kesimpulan surplus bulanan yang bertentangan dengan pengurangan sederhana akibat mencampurkan saldo yang sudah ada. Fakta surplus bulanan dan pemeriksaan konsistensi aritmetika ditambahkan ke prompt. Pemeriksa LLM bukan mesin pembuktian akurasi seluruh nasihat keuangan; kegagalan penyedia, salah klasifikasi, dan ketidakstabilan model fallback harus dibedakan dari hasil uji yang benar-benar lolos.
