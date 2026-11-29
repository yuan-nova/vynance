# Bukti QA — Agenda dan pengingat

Tanggal: 2026-11-30. Lingkungan: aplikasi dan MySQL pengembangan lokal, data sintetis yang dibersihkan setelah pengujian.

Agenda mendukung kegiatan umum, tagihan, utang dan piutang. Tidak membuat transaksi atau mengubah saldo. Kontrak UI: DS-TOUCH-01, DS-FORM-01, DS-STATE-01, DS-ACTION-03. Keputusan: [ADR 0011](../../adr/0011-agenda-reminders.md).

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Tambah/edit, filter tanggal, hari berikut/sebelumnya | Lulus melalui browser dan API sebenarnya | `results.json` |
| Unduh kalender, hapus dan urungkan | Lulus | `agenda.ics`, `results.json` |
| Simpan pengaturan, muat ulang, agenda lama mempertahankan default awal | Lulus | `results.json` |
| Aktif/nonaktif perangkat, serialisasi expirationTime browser | Lulus dengan subscription browser simulasi dan API sebenarnya | `results.json` |
| Lebar 320, 360, 390, 768 tanpa scroll horizontal | Lulus | `dashboard-*.png` |
| Tema terang dan gelap | Diperiksa pada hasil render | `dashboard-390.png`, `dashboard-390-dark.png` |
| Keyboard Escape menutup formulir | Lulus | `results.json` |
| Tiga pengingat, ringkasan, retry, deduplikasi dan endpoint kedaluwarsa | Lulus melalui uji integrasi MySQL | `agenda.repository.test.ts` |
| Isolasi antar pengguna dalam buku yang sama, akun tanpa akses dan buku terhapus | Lulus melalui uji integrasi | `agenda.repository.test.ts` |
| Kalender: zona waktu, pergantian hari/tahun, Unicode, escaping dan setiap VALARM | Lulus | `agenda.test.ts` |
| AI dengan provider sebenarnya: kegiatan umum, edit jam, pengingat utang | Tiga usulan yang benar, dikonfirmasi lalu diverifikasi di database | `ai-results.json` |

Jalankan ulang:

```powershell
bun test packages/shared/src/schemas/agenda.test.ts apps/api/src/modules/agenda/agenda.repository.test.ts
bun tooling/qa-agenda-browser.ts
bun tooling/qa-agenda-ai.ts
```

Browser QA memakai Node untuk menjalankan Playwright karena pipe peluncuran browser melalui Bun pada Windows sempat timeout. Harness hanya memakai pengguna dan sesi sintetis, tidak mencetak token. AI QA memakai data sintetis lokal dan kredensial provider dari environment.

Batas bukti: pengiriman notifikasi ke perangkat fisik, impor ke kalender Android/iOS, TalkBack/VoiceOver, dan teks sistem 200% belum diuji. Browser dapat memangkas tampilan ringkasan; notifikasi membukakan daftar agenda pada buku dan tanggal terkait. Kalender merupakan impor manual dan tidak disinkronkan kembali setelah agenda diubah.

Pemeriksaan regresi: 208 tes API dan 161 tes shared lulus; typecheck seluruh workspace dan build web lulus. `bun audit` masih melaporkan satu temuan moderat pada esbuild melalui dependensi pengembangan yang sudah ada. Tidak dilakukan pembaruan dependensi di luar kebutuhan Web Push.
