# Bukti QA — Dashboard ringkas dan halaman Agenda

Tanggal: 2026-11-30. Pengujian memakai aplikasi, API, dan MySQL pengembangan sebenarnya dengan pengguna sintetis. Data dibersihkan setelah selesai. Referensi visual mengikuti dua gambar yang diberikan pengguna, dengan token Hutan/Malam Vynance.

| Kebutuhan | Hasil dan bukti |
|---|---|
| Dashboard tetap ringkas ketika ada banyak agenda | Dua belas agenda dalam satu deretan horizontal; tinggi widget di bawah 330 px. `dashboard-320-light.png` dan `results.json`. |
| Tombol tanggal dan kartu dapat digeser | Kedua kontainer overflow horizontal; tombol geser kartu dan pemilihan tanggal diuji. Tidak ada overflow horizontal halaman. |
| Aksi agenda dalam popup dari bawah | Ketuk kartu membuka detail. Kalender, selesai dan batal tersedia di sheet; dashboard tidak menyediakan tambah/edit. `dashboard-actions-390-light.png`. |
| Shortcut kalender dan menu Lainnya | Ikon kalender membuka `/agenda`; tautan Agenda di Lainnya diverifikasi. |
| Kalender bulanan dan daftar per hari | Navigasi bulan, pilihan tanggal, navigasi keyboard serta filter Aktif/Selesai/Batal/Semua diuji. |
| Tambah/edit hanya dari menu Agenda | Formulir dibuat dan disimpan dari halaman Agenda. Catatan multiline terverifikasi pada API. |
| Selesai/batal/hapus secara massal | Dua agenda diselesaikan, dua dibatalkan, tiga dihapus dan dipulihkan. Nilai di database diverifikasi. `bulk-390-light.png`. |
| Pilihan massal tetap terjangkau | Kalender diringkas saat memilih, toolbar berada di atas navigasi bawah; snackbar lama ditutup agar tidak menutupi aksi. |
| Akses dan atomicity | Uji MySQL membuktikan ID pengguna lain menyebabkan seluruh operasi gagal tanpa perubahan parsial. Batal menghentikan pengingat; status selesai/batal eksklusif. |
| Responsif dan tema | Lebar 320/360/390/768 px, terang dan gelap. `agenda-*.png`, `dashboard-*.png`. |

Kontrak terkait: DS-TOUCH-01, DS-SHEET-01, DS-FORM-03, DS-ACTION-03, DS-NAV-03, DS-STATE-01. Kalender memakai tombol minimal 44 px dan tetap dapat dikendalikan dengan panah keyboard. Swipe horizontal menggunakan scroll browser; pull-to-refresh tidak mengambil gestur pada deretan horizontal.

Jalankan ulang:

```powershell
bun tooling/qa-agenda-browser.ts
bun test packages/shared/src/schemas/agenda.test.ts apps/api/src/modules/agenda/agenda.repository.test.ts
bun run typecheck
bun run lint:deps
```

Batas bukti: browser desktop dengan viewport HP, bukan perangkat fisik. Pengujian sentuhan Android/iOS, VoiceOver/TalkBack, bunyi notifikasi perangkat, dan impor kalender HP perlu diuji pada perangkat sebenarnya. Kalender yang sebelumnya diimpor tetap memerlukan pembaruan manual.
