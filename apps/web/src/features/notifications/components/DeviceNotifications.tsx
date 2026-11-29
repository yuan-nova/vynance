import { Button } from "@/components/Button"
import { useAgendaPush } from "@/features/agenda"

export function DeviceNotifications({ bookId }: { bookId: string }) {
  const push = useAgendaPush(bookId)
  const status = push.status.data
  const busy = push.enable.isPending || push.disable.isPending
  return (
    <section className="card notify-perm">
      <p className="row-title">Notifikasi di HP ini</p>
      <p className="body">
        Terima pengingat agenda dan peringatan keuangan meskipun Vynance tidak sedang dibuka. Nominal keuangan tidak
        ditampilkan di layar kunci.
      </p>
      {status === "unsupported" ? (
        <p className="field-hint">
          Browser ini belum mendukung push. Di iPhone/iPad, tambahkan Vynance ke Layar Utama, lalu buka dari ikonnya.
          Notifikasi di dalam aplikasi tetap tersedia.
        </p>
      ) : status === "denied" ? (
        <p className="field-hint">
          Izin notifikasi diblokir. Ubah izin Vynance melalui pengaturan browser atau perangkat, lalu muat ulang halaman
          ini.
        </p>
      ) : (
        <Button
          variant="soft"
          full
          icon="bell"
          loading={busy || push.status.isPending}
          disabled={push.status.isPending || busy || !bookId}
          onClick={() => (status === "enabled" ? push.disable.mutate() : push.enable.mutate())}
        >
          {status === "enabled" ? "Nonaktifkan notifikasi di HP ini" : "Aktifkan notifikasi di HP ini"}
        </Button>
      )}
      <p className="field-hint">
        Pengaturan ini berlaku untuk agenda dan peringatan keuangan di perangkat ini. Peringatan keuangan mengikuti
        pengaturan masing-masing buku. Pengiriman juga mengikuti koneksi dan pengaturan perangkat.
      </p>
      {push.status.error || push.enable.error || push.disable.error ? (
        <p className="field-error" role="alert">
          {(push.enable.error ?? push.disable.error ?? push.status.error)?.message ??
            "Pengaturan notifikasi belum berhasil. Coba lagi."}
        </p>
      ) : null}
    </section>
  )
}
