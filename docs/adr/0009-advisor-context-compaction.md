# ADR 0009: Compaction konteks percakapan advisor

Tanggal: 29 November 2026. Status: diterapkan dan dimigrasikan di development lokal; belum dideploy.

## Masalah

Pemotongan history menjadi 12 giliran dapat menghilangkan tujuan atau koreksi lama. Jumlah giliran juga tidak membatasi ukuran konteks: pada fixture QA, 12 giliran berisi sekitar 22.320 token.

## Keputusan

Compaction dimulai ketika ringkasan sebelumnya ditambah history yang belum diringkas mencapai **15.000 token**. Target setelah compaction adalah **maksimal 5.000 token**: maksimal 2.000 untuk ringkasan dan 3.000 untuk giliran terbaru yang dipertahankan utuh. Pemotongan dilakukan di antara pasangan pertanyaan–jawaban. Jika satu pasangan terlalu besar, pasangan itu ikut diringkas. Giliran besar diproses dalam beberapa fragmen; history lama diproses dalam beberapa batch.

Penghitungan lokal memakai `js-tiktoken` dengan encoding `cl100k_base`, bukan jumlah kata atau karakter. Ini tokenizer referensi yang deterministik, **bukan jaminan hitungan identik dengan model provider**; provider dapat diganti dan router dapat memilih tokenizer lain. Anggaran ini khusus konteks percakapan. System prompt, pesan saat ini, katalog aksi, data aplikasi, lampiran aktif, hasil pembacaan dan kapasitas output memiliki kebutuhan token tambahan.

Ringkasan berbentuk JSON tervalidasi: `goals`, `facts`, `corrections`, `openQuestions`. Setiap item menyertakan ID giliran sumber. ID harus berasal dari batch yang diberikan atau sumber ringkasan sebelumnya. Koreksi terbaru harus diprioritaskan. Referensi sumber membantu penelusuran, bukan bukti otomatis bahwa isi ringkasan benar.

Ringkasan dan checkpoint `(createdAt, id)` disimpan pada `advisor_dialogues.context`, terisolasi per pengguna dan buku. Query konteks membaca giliran setelah checkpoint dengan urutan waktu dan ID. Transkrip asli tidak dihapus oleh compaction. Ekspor dan pembersihan akun/buku mencakup ringkasan karena menggunakan baris dialogue yang sama.

Ringkasan hanya dimasukkan sebagai data tidak tepercaya pada pesan pengguna, bukan sebagai system prompt. Ringkasan tidak digunakan untuk menetapkan izin eksekusi. Draf, persetujuan duplikat, aksi pending/done dan mode eksekusi tetap berasal dari state/server. Pemeriksaan topik input, output, skema aksi dan izin eksekusi tetap berlaku.

`context_version` menghindari dua compaction menimpa checkpoint yang sama. Penyimpanan juga memeriksa versi dialogue untuk menolak hasil lama setelah penghapusan history atau perubahan draf. Menghapus history mengosongkan ringkasan dan menaikkan kedua versi. Giliran yang masih berstatus menyiapkan jawaban tidak boleh dilewati checkpoint.

JSON tidak valid, referensi sumber palsu, hasil terlalu besar, dan kegagalan provider menghentikan request tanpa mengganti checkpoint atau menghapus history. Pengguna dapat mencoba kembali. Ringkasan LLM tetap dapat kehilangan rincian atau terpengaruh injection; kontrol ini tidak menjamin ketahanan mutlak.

## Validasi

Migrasi: `0025_sleepy_hairball.sql`. Unit test mencakup batas 14.999/15.000 token, target 5.000, compaction berulang, giliran sangat besar, Unicode, hasil invalid dan provider gagal. Tes integrasi mencakup reload, ekspor, isolasi, clear saat compaction berjalan dan checkpoint bersamaan.

Hasil before/after serta cara menjalankan QA tersedia di [laporan pengujian](../qa/advisor-compaction/README.md).
