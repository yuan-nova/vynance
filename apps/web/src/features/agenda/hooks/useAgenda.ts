import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { AgendaBulkInput, AgendaSettings, CreateAgendaInput, UpdateAgendaInput } from "@vynance/shared"
import { qk } from "@/lib/query-keys"
import * as svc from "../services/agenda.service"
export function useAgenda(bookId: string, date: string) {
  return useQuery({
    queryKey: qk.agenda(bookId, date),
    queryFn: () => svc.fetchAgenda(bookId, date),
    enabled: !!bookId,
  })
}
export function useAgendaSettings(bookId: string) {
  return useQuery({
    queryKey: qk.agendaSettings(bookId),
    queryFn: () => svc.fetchAgendaSettings(bookId),
    enabled: !!bookId,
  })
}
export function useAgendaRange(bookId: string, from: string, to: string) {
  return useQuery({
    queryKey: qk.agendaRange(bookId, from, to),
    queryFn: () => svc.fetchAgendaRange(bookId, from, to),
    enabled: !!bookId,
  })
}
export function useAgendaMutations(bookId: string) {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: qk.agendaRoot(bookId) })
  return {
    create: useMutation({ mutationFn: (v: CreateAgendaInput) => svc.createAgenda(bookId, v), onSuccess }),
    update: useMutation({
      mutationFn: (v: { id: string; input: UpdateAgendaInput }) => svc.updateAgenda(bookId, v.id, v.input),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => svc.removeAgenda(bookId, id), onSuccess }),
    restore: useMutation({ mutationFn: (id: string) => svc.restoreAgenda(bookId, id), onSuccess }),
    settings: useMutation({ mutationFn: (v: AgendaSettings) => svc.saveAgendaSettings(bookId, v), onSuccess }),
    bulk: useMutation({ mutationFn: (v: AgendaBulkInput) => svc.bulkAgenda(bookId, v), onSuccess }),
  }
}
export function useAgendaPush(bookId: string) {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: qk.agendaPush(bookId) })
  return {
    status: useQuery({ queryKey: qk.agendaPush(bookId), queryFn: () => svc.pushStatus(bookId), enabled: !!bookId }),
    enable: useMutation({ mutationFn: () => svc.enableAgendaPush(bookId), onSuccess }),
    disable: useMutation({ mutationFn: () => svc.disableAgendaPush(bookId), onSuccess }),
  }
}
export { downloadAgenda } from "../services/agenda.service"
