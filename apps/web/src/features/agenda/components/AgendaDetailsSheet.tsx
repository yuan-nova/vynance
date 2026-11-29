import { type Agenda, agendaStatus, formatDate } from "@vynance/shared"
import { Button } from "@/components/Button"
import { Icon } from "@/components/Icon"
import { Sheet } from "@/components/Sheet"
import { showSnackbar } from "@/lib/snackbar"
import { downloadAgenda, useAgendaMutations } from "../hooks/useAgenda"

const kinds = { activity: "Kegiatan", bill: "Tagihan", debt: "Utang", receivable: "Piutang" }
const statuses = { active: "Terjadwal", completed: "Selesai", cancelled: "Dibatalkan" }
export function AgendaDetailsSheet({
  bookId,
  agenda,
  onClose,
  onEdit,
}: {
  bookId: string
  agenda: Agenda | null
  onClose: () => void
  onEdit?: (agenda: Agenda) => void
}) {
  const mutations = useAgendaMutations(bookId)
  const fail = (e: Error) => showSnackbar(e.message, { tone: "error" })
  const change = (input: { completed?: boolean; cancelled?: boolean }, message: string) => {
    if (!agenda) return
    mutations.update.mutate(
      { id: agenda.id, input },
      {
        onSuccess: () => {
          onClose()
          showSnackbar(message)
        },
        onError: fail,
      },
    )
  }
  const status = agenda ? agendaStatus(agenda) : "active"
  return (
    <Sheet open={!!agenda} title="Detail agenda" onClose={onClose}>
      {agenda ? (
        <div className="agenda-detail">
          <span className={`agenda-status agenda-status-${status}`}>{statuses[status]}</span>
          <h2 className="agenda-detail-title">{agenda.title}</h2>
          <p className="agenda-detail-meta">
            <Icon name="cal" size={18} />
            {formatDate(agenda.date)} · {agenda.time ?? "Sepanjang hari"}
          </p>
          <p className="row-sub">
            {kinds[agenda.kind]} · {agenda.timezone}
          </p>
          {agenda.note ? <p className="agenda-detail-note">{agenda.note}</p> : null}
          {agenda.time && agenda.offsets.length ? (
            <p className="row-sub">
              Pengingat: {agenda.offsets.map((v) => (v % 60 === 0 ? `${v / 60} jam` : `${v} menit`)).join(", ")}{" "}
              sebelumnya.
            </p>
          ) : null}
          <div className="agenda-detail-actions">
            {status === "active" ? (
              <Button
                full
                icon="check"
                loading={mutations.update.isPending}
                onClick={() => change({ completed: true }, "Agenda selesai")}
              >
                Selesaikan agenda
              </Button>
            ) : (
              <Button
                full
                icon="repeat"
                loading={mutations.update.isPending}
                onClick={() => change({ completed: false, cancelled: false }, "Agenda diaktifkan kembali")}
              >
                Aktifkan kembali
              </Button>
            )}
            <Button
              full
              variant="soft"
              icon="cal"
              disabled={status === "cancelled"}
              onClick={() => downloadAgenda(agenda)}
            >
              Tambahkan ke kalender
            </Button>
            {status === "active" ? (
              <Button
                full
                variant="ghost"
                icon="close"
                disabled={mutations.update.isPending}
                onClick={() => change({ cancelled: true }, "Agenda dibatalkan")}
              >
                Batalkan agenda
              </Button>
            ) : null}
            {onEdit ? (
              <Button full variant="ghost" icon="edit" onClick={() => onEdit(agenda)}>
                Ubah agenda
              </Button>
            ) : null}
            {onEdit ? (
              <Button
                full
                variant="danger"
                icon="trash"
                loading={mutations.remove.isPending}
                onClick={() =>
                  mutations.remove.mutate(agenda.id, {
                    onSuccess: () => {
                      onClose()
                      showSnackbar("Agenda dihapus", {
                        undo: () => mutations.restore.mutate(agenda.id, { onError: fail }),
                      })
                    },
                    onError: fail,
                  })
                }
              >
                Hapus agenda
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Sheet>
  )
}
