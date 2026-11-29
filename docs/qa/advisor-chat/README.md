# QA chat dan analisis dokumen — 2026-11-28

Cakupan: PB-11, DS-DATA-01, DS-TOUCH-01, DS-STATE-01, DS-FORM-01, DS-GOV-02, NFR-08.

## Keputusan desain

Tugas: pengguna mencatat makan siang Rp35.000 dari Dompet Tunai, meninjau rincian,
mengonfirmasi, lalu membuka ulang percakapan. Pertanyaan harus dapat dibaca di 320 px
serta lampiran dapat ditinjau tanpa mengirim perubahan data.

Dibandingkan dua susunan: (A) percakapan di halaman panjang dengan composer sticky;
(B) thread bergulir sendiri dengan composer terpisah di bawahnya. Pengamatan render A
menunjukkan composer menutupi sebagian kartu konfirmasi. B dipilih setelah render dan
uji klik menunjukkan seluruh rincian dan tombol dapat dicapai di thread tanpa tertutup
composer. Warna, radius, tombol, ikon dan tipografi tetap memakai sistem aplikasi.

Bentuk baru ini mempertahankan gerbang: data dan validasi bisnis melalui service; token
warna yang ada; target tombol/suggestion/lampiran minimal 44 px; tidak ada overflow
horizontal pada 320/360/390/768 px; state kosong/memuat/gagal; label status tertulis;
mode privasi menyembunyikan workspace; buku ditandai nama dan kode.

## Bukti

- `node --experimental-strip-types tooling/qa-advisor-chat.ts`: memakai aplikasi berjalan
  dan respons API tiruan untuk menguji UI deterministik. Markdown, saran pertanyaan,
  ekstraksi TXT/DOCX/XLSX/PDF/gambar OCR lokal, reload riwayat, konfirmasi, mode privasi,
  dan batas lebar 320/360/390/768 px diperiksa. Tidak memakai data pengguna.
- `empty-390-light.png`, `conversation-390-light.png`, `confirmed-390-dark.png`:
  tangkapan layar nyata dari UI aplikasi di Edge headless.
- Tes integrasi MySQL memeriksa riwayat per pengguna/buku, lampiran, pencabutan izin,
  validasi proposal, penolakan akses lintas pengguna dan konfirmasi ganda.
- Uji OpenRouter asli dengan buku uji sementara: AI menyiapkan transaksi 35.000,
  konfirmasi menyimpan lewat service dan status menjadi done. Data uji dibersihkan.
- Uji vision OpenRouter asli memakai `fixtures/receipt.png`: hasil TOKO UJI / TOTAL 35000.
- Seluruh 280 tes API/shared/web lulus. Typecheck dan build lulus. Lint tanpa error
  (warning lama tetap ada). Token tema tidak diubah.

## Batas bukti

TalkBack/VoiceOver dan perangkat ponsel fisik belum diuji. Browser QA memakai API tiruan;
uji model asli dijalankan terpisah di container API. Seluruh 40+ jenis aksi terdaftar belum
masing-masing diuji dengan model asli; setiap aksi memakai skema serta service fitur
existing dan tetap membutuhkan konfirmasi. Model gratis dapat terkena batas kapasitas.
Riwayat lama sebelum fitur persistence ini tidak bisa dipulihkan karena tidak pernah disimpan.
DOC/XLS biner lama, berkas terenkripsi, dan format eksekutabel tidak didukung.

## Perbaikan struk Swiss — 2026-11-29

OCR lokal untuk ReceiptSwiss menghasilkan banyak noise. AI vision membaca nama tempat,
tanggal 30.07.2007 dan total CHF 54.50 dengan benar. Uji dengan model asli menahan
pencatatan sampai nominal rupiah/rekening ditentukan; nominal uji Rp1.090.000 lalu
berhasil disimpan pada buku sementara dan dibersihkan. Nominal tersebut hanya contoh
uji, bukan konversi kurs yang disarankan kepada pengguna.

Gambar memakai AI secara bawaan, dengan checkbox terlihat agar pengguna dapat memilih
OCR lokal. Idle timeout Bun dinaikkan menjadi 255 detik dan chat mengirim heartbeat
agar antrean/reasoning model tidak memutus koneksi pada batas awal 10 detik.
Tes memastikan proposal transaksi dari struk valuta asing ditahan sampai pengguna
menentukan rupiah/kurs, termasuk saat melanjutkan percakapan dari riwayat.

## Preview lampiran — 2026-11-29

Berkas asli kini disimpan di `advisor_files`. Tes API multipart memastikan isi unduhan
sama dengan unggahan, header private/no-store dan attachment, serta akses lintas akun
ditolak. Uji repository memastikan metadata tersambung ke riwayat, fileId akun lain
ditolak, signature gambar palsu ditolak dan penghapusan riwayat membersihkan berkas.

QA browser membuka kembali TXT/DOCX/XLSX/PDF/PNG sesudah reload, memeriksa tautan
unduh asli, gambar benar-benar dimuat dan PDF dirender melalui pdf.js. Bukti:
`attachment-image-390-light.png`, `attachment-pdf-390-light.png`.
Preview DOCX/XLSX adalah teks hasil baca, bukan reproduksi layout dokumen asli.

## Shortcut chat — 2026-11-29

Tombol ikon AI mengambang membuka rute chat dari shell aplikasi dalam satu ketukan
(sebelumnya melalui Lainnya lalu AI advisor). Tetap di dalam batas 480 px dan berada
16 px di atas bottom nav. Area sentuh 52 px; token warna mengikuti tombol utama.
Konten memiliki tambahan ruang bawah agar baris terakhir tidak tertutup.
Shortcut disembunyikan pada halaman chat, keyboard virtual terbuka, dan sheet Catat/
Scan dibuka. Sheet fitur lain tetap di atas shortcut melalui lapisan modal yang ada.
Uji browser memeriksa posisi 320/390/768 px, rute tujuan, dan shortcut tidak tampil di
chat maupun sheet Catat. Bukti: `chat-shortcut-390-light.png`. Typecheck lulus.
