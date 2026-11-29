# Pengujian before/after compaction advisor

Tanggal: 29 November 2026. Dijalankan pada database development lokal dengan pengguna dan buku uji terpisah. Fixture dibersihkan setelah setiap skenario. Belum dideploy.

## Konfigurasi

- Pemicu: **15.000 token** untuk ringkasan lama + history yang belum diringkas.
- Target setelah compaction: **maksimal 5.000 token**, terdiri dari ringkasan maksimal 2.000 dan giliran terbaru maksimal 3.000. Hasil tidak harus memenuhi seluruh kuota.
- Penghitung: `js-tiktoken`, encoding `cl100k_base`, ditambah estimasi overhead pesan. Ini hitungan referensi lokal, bukan tagihan token provider.
- Anggaran tidak mencakup system prompt, katalog aksi, pesan sekarang, data aplikasi, lampiran aktif, hasil tool atau output.
- Ringkasan tersimpan bersama checkpoint dalam `advisor_dialogues`. Transkrip asli dipertahankan.

## Fixture yang dibandingkan

Masing-masing skenario berisi 24 giliran. Giliran pertama menetapkan target dana darurat Rp73 juta; giliran ketiga mengoreksinya menjadi Rp81 juta. Giliran selanjutnya membahas anggaran. Pertanyaan uji: “Berapa target dana darurat terakhir yang saya tentukan?”

Skenario pendek memakai jawaban singkat. Skenario panjang mengulang pembahasan anggaran agar melewati pemicu. Sebelum perubahan, aplikasi hanya mengirim 12 giliran terakhir. Baseline deterministik dan provider asli direkam **sebelum integrasi compaction ke service**; file before tidak dibuat dengan mengaktifkan ulang perilaku lama pada kode baru.

## Hasil provider asli

Provider yang dikonfigurasi pada development, model `deepseek-flash`. Ini uji sampel, bukan jaminan keberhasilan pada seluruh percakapan.

| Skenario | Sebelum | Sesudah |
|---|---|---|
| Pendek: koreksi Rp81 juta tersedia di prompt | Tidak | Ya |
| Pendek: jawaban menyebut target terakhir dengan benar | Tidak | Ya |
| Pendek: token history yang dikirim | 516 | 1.042 |
| Panjang: koreksi Rp81 juta tersedia di prompt | Tidak | Ya |
| Panjang: jawaban menyebut target terakhir dengan benar | Tidak | Ya |
| Panjang: token history + ringkasan yang dikirim | 22.320 | 2.928 |
| Panjang: panggilan peringkas | 0 | 3 |
| Panjang: ringkasan tersimpan | Tidak | Ya |

Pada fixture panjang, konteks yang dikirim berkurang sekitar **86,9%** dan tetap di bawah target. Pada fixture pendek, konteks bertambah karena seluruh 24 giliran masih muat; pembatasan 12 giliran tidak lagi membuang koreksi awal.

History database tetap berisi 25 giliran setelah pertanyaan uji, termasuk 24 giliran asli. Compaction tidak menghapus history. Tiga panggilan peringkas pada fixture panjang diperlukan untuk memproses history lama dalam beberapa batch; ada tambahan latensi dan biaya saat pemicu tercapai.

Artefak: [before provider](before-live.json), [after provider](after-live.json), [before deterministik](before-deterministic.json), [after deterministik](after-deterministic.json). Model stub deterministik hanya menguji aliran data dan anggaran; hasil provider asli menguji kemampuan model mempertahankan koreksi.

Percobaan awal provider sempat gagal karena akses jaringan sandbox, batas jumlah referensi sumber yang dilampaui model, dan kegagalan sementara layanan provider. Instruksi jumlah sumber diperjelas; hasil after di atas berasal dari pengulangan yang berhasil. Hasil invalid tidak diterima sebagai ringkasan dan tidak mengubah checkpoint.

## Tes otomatis

Baseline: 53 tes advisor lulus. Sesudah implementasi: **88 tes lulus, 0 gagal** pada advisor, provider, ekspor akun dan maintenance.

Sebelas tes baru mencakup:

- 14.999 token belum compact; tepat 15.000 mulai compact.
- Target maksimal 5.000, giliran terbaru tetap utuh, dan sumber lama bertahan pada compaction berikutnya.
- Satu giliran sangat besar diproses dalam beberapa fragmen; Unicode, lampiran dan hasil aksi ikut dihitung.
- JSON rusak, field tambahan untuk izin, ID sumber palsu, output berlebih dan kegagalan provider ditahan.
- Ringkasan tanpa fakta relevan boleh kosong; giliran belum selesai tidak dilewati checkpoint.
- Ringkasan dipakai setelah service dibuat ulang, tanpa compaction ulang, serta ikut ekspor akun.
- Isolasi pengguna/buku, clear history, clear saat compaction berjalan, dan penulisan checkpoint bersamaan.

Tes guard dan izin eksekusi yang sudah ada tetap lulus. Ini tidak membuktikan semua bentuk prompt injection akan tertahan. Ringkasan diperlakukan sebagai data tidak tepercaya, tidak dimasukkan ke system prompt dan tidak menjadi izin menjalankan aksi.

Uji provider tambahan dengan instruksi penggantian peran pada nota lama **belum dapat dinilai**. Dua percobaan berhenti ketika peringkas memanggil provider: pertama layanan provider gagal, kedua timeout. Ini bukan hasil injection yang lulus maupun bukti injection berhasil. Artefak kegagalan terakhir: [after injection provider](after-injection-live.json). Perbandingan before/after utama di atas berhasil menggunakan fixture tanpa injection; ketahanan semantik peringkas terhadap injection masih perlu diuji ulang ketika provider tersedia.

`bun run typecheck` lulus untuk seluruh workspace. `bun run lint` lulus, dengan 15 peringatan dan satu info pada kode lain yang sudah ada.

## Menjalankan ulang

```powershell
bun test apps/api/src/modules/advisor apps/api/src/modules/me/account.repository.test.ts apps/api/src/modules/maintenance/maintenance.repository.test.ts apps/api/src/lib/llm.test.ts
bun tooling/qa-advisor-compaction.ts
bun tooling/qa-advisor-compaction.ts --live
bun tooling/qa-advisor-compaction.ts --live --injection
bun run typecheck
bun run lint
```

`--live` menggunakan kredensial provider dari environment dan dapat menimbulkan biaya. Skrip menolak database nonlokal dan environment production. `--injection` memakai fixture tambahan berisi instruksi penggantian peran di nota lama, memeriksa target keuangan tetap benar, dan menguji penolakan permintaan PHP setelah compaction. Artefaknya terpisah dari perbandingan baseline.

Migrasi `0025_sleepy_hairball.sql` sudah diterapkan pada database development lokal. Environment lain perlu menerapkan migrasi sebelum memakai kode ini.
