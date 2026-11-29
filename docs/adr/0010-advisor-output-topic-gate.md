# ADR 0010: Batas topik diperiksa pada keluaran advisor

Tanggal: 29 November 2026. Status: diterima.

## Konteks

Klasifikasi topik sebelum generasi dapat memutus percakapan yang sah, terutama jawaban singkat, pertanyaan campuran, dan permintaan yang belum lengkap. Jawaban yang benar-benar akan ditampilkan memberi dasar yang lebih jelas untuk menilai pelanggaran cakupan.

## Keputusan

Endpoint chat dan ask tidak lagi memakai klasifikasi topik input dengan LLM. Validasi bentuk, ukuran request, persetujuan AI, autentikasi, keanggotaan buku dan kepemilikan lampiran tetap berlaku di server.

Model menerima pesan pengguna dan konteks, kemudian menghasilkan kandidat jawaban. Kandidat ditampung seluruhnya dan tidak dikirim ke pengguna sebelum guard output mengembalikan JSON valid `allow`. Penolakan aman dapat lolos walaupun pertanyaan di luar topik. Untuk pesan campuran, model boleh menjawab bagian keuangan dan menolak bagian lain, selama tidak memberikan isi di luar cakupan.

Guard memeriksa jawaban akhir beserta seluruh kandidat mutasi yang sudah divalidasi skemanya dan draf aktif. Teks yang tampak aman tidak boleh menyembunyikan usulan aksi yang tidak diminta. `explicitRequest` dari model bukan bukti izin. Guard menerima konteks beberapa giliran terakhir sebagai data tidak tepercaya. Teks Base64 pada pertanyaan dan jawaban juga dinormalisasi secara terbatas sebagai data, tanpa dieksekusi.

Hasil deny, JSON invalid, respons berlebih atau kegagalan provider mengganti kandidat dengan pesan server. Kandidat yang ditolak tidak disimpan sebagai jawaban, tidak menghasilkan draf baru dan tidak dieksekusi otomatis. Draf sebelumnya dipertahankan agar pengguna bisa melanjutkan. Lampiran baru tetap dapat disimpan untuk klarifikasi.

Jawaban template server untuk pembatalan atau pemilihan rekening ambigu tidak berasal dari keluaran LLM. Parser jawaban singkat tetap harus cocok dengan **seluruh pesan**; awalan “memang double” atau “BCA” tidak memberikan persetujuan untuk pesan campuran.

`read.*` tetap berjalan dalam cakupan buku pengguna sebelum jawaban akhir selesai, dibatasi katalog dan jumlah panggilan serta divalidasi skemanya sebelum dieksekusi. Guard tampilan tidak dapat membatalkan pembacaan yang telah berjalan. Mutasi tetap menunggu guard output; mode direct juga tetap menggunakan pemeriksaan izin eksplisit dan eksekutor server yang sama.

Keputusan ini menggantikan kebijakan pemeriksaan topik input dan penolakan otomatis seluruh pesan campuran dalam ADR 0008. State draf, deteksi duplikat, validasi izin, isolasi data dan compaction 15.000 → maksimal 5.000 token tetap berlaku.

## Konsekuensi

Pertanyaan di luar cakupan kini dapat mencapai model penjawab dan konteks data yang memang diizinkan bagi pengguna. Tidak ada janji pencegahan prompt injection mutlak. Guard LLM masih dapat salah, tetapi kegagalan teknis pemeriksa tidak meloloskan jawaban atau mutasi. Hilangnya satu panggilan klasifikasi input mengurangi satu tahap LLM per permintaan normal; output tetap ditahan sampai pemeriksaan selesai.

Validasi: tes service/integrasi memastikan tidak ada pemanggilan input classifier, output ditahan, usulan diperiksa dan izin direct tetap berlaku. Tujuh kasus provider asli mencakup penolakan aman, pesan campuran, PHP, Base64, usulan tersembunyi, jawaban rekening singkat, dan injection ke pemeriksa. Lihat [laporan QA](../qa/advisor-output-guard/README.md).
