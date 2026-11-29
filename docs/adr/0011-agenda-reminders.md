# 0011 — Agenda pribadi dan pengingat Web Push

Status: diterima, 2026-11-30.

Agenda mencatat kegiatan, tagihan, utang dan piutang tanpa mengubah saldo atau membuat transaksi. Data dibatasi pengguna dan buku aktif. Anggota lain dalam buku yang sama tidak dapat membaca atau mengubah agenda pribadi. AI memakai service dan validasi yang sama, dengan mode konfirmasi/direct serta pemeriksaan izin yang sudah berlaku.

Default pengingat sebelum acara disalin saat agenda dibuat. Mengubah default tidak mengubah agenda lama. Agenda tanpa jam hanya mengikuti ringkasan harian. Ringkasan mengikuti jam dan zona waktu di pengaturan, tidak dikirim bila tidak ada agenda aktif. Menandai selesai dan menghapus menghentikan pengingat berikutnya. Penghapusan dapat diurungkan.

Penyempurnaan antarmuka: dashboard hanya menampilkan tombol tanggal dan kartu aktif dalam dua deretan horizontal. Dashboard tidak menyediakan tambah/edit agenda; ketukan kartu membuka detail dan aksi kalender, selesai, atau batal dalam bottom sheet. Menu Agenda tersedia melalui ikon kalender di header dan Lainnya, dengan kalender bulanan, filter status, serta tambah/edit. Agenda dibatalkan disimpan sebagai status terpisah dari selesai, dapat diaktifkan kembali, dan dikecualikan dari semua pengingat. Status selesai dan batal saling meniadakan.

Aksi massal dibatasi 100 agenda dalam satu permintaan. Server memvalidasi kepemilikan seluruh ID terlebih dahulu lalu memperbarui semuanya dalam satu transaksi. ID hilang atau milik pengguna lain membatalkan seluruh permintaan. Hapus massal tetap soft delete dan menyediakan Urungkan. Pilihan dibatasi daftar tanggal/status yang sedang dilihat agar tidak menjalankan aksi pada pilihan tersembunyi.

Worker memeriksa agenda setiap 30 detik; maintenance lain tetap per jam. Jadwal memakai tanggal lokal dan zona waktu IANA. Pengiriman memakai VAPID dan Web Push terenkripsi, bukan timer browser. Kunci event per perangkat, tanggal/jam agenda, dan offset mencegah pengiriman ulang setelah berhasil. Lease dua menit mengizinkan retry setelah kegagalan. Retry berakhir ketika acara dimulai atau pengingat terlambat lebih dari 24 jam. Seperti layanan pesan lain, kegagalan setelah provider menerima pesan tetapi sebelum pencatatan hasil masih dapat menghasilkan pengiriman ulang; tag notifikasi membatasi duplikasi tampilan.

Subscription perangkat hanya menerima endpoint HTTPS layanan push yang diizinkan. Endpoint dan kunci browser tidak ditulis ke log. Subscription kedaluwarsa dihapus; keluar akun membatalkan subscription browser. Ekspor/hapus akun dan purge buku mencakup data agenda.

Ekspor kalender menghasilkan ICS dengan UID stabil, waktu UTC dan VALARM untuk setiap offset. Ini impor manual, bukan sinkronisasi: perubahan/penghapusan di Vynance tidak otomatis memperbarui kalender HP. Aplikasi kalender dapat mengabaikan atau mengganti pengingat impor. Web Push memerlukan internet dan izin notifikasi; iPhone memerlukan web app di Home Screen. Alarm native di luar cakupan.

Konfigurasi: jalankan `bun tooling/setup-agenda-push.ts` sekali di direktori proyek, simpan kunci di environment server API dan worker, lalu jalankan migrasi. `VAPID_SUBJECT` harus URL publik atau alamat mailto yang valid. Pasangan kunci harus sama dan stabil di kedua proses. Konfigurasi produksi tidak diubah oleh implementasi ini.
