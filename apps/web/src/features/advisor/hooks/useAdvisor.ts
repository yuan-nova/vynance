import { type UseQueryResult, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { AdvisorAttachment, AdvisorConsent, AdvisorSettings } from "@vynance/shared"
import { type RefObject, useEffect, useState } from "react"
import { qk } from "@/lib/query-keys"
import {
  clearAdvisorHistory,
  decideAdvisorAction,
  fetchAdvisorFile,
  fetchAdvisorHistory,
  fetchAdvisorSettings,
  fetchConsent,
  fetchContext,
  readAdvisorImage,
  saveAdvisorSettings,
  saveConsent,
  sendAdvisorChat,
  uploadAdvisorFile,
} from "../services/advisor.service"

export function useAdvisorConsent(bookId: string): UseQueryResult<AdvisorConsent> {
  return useQuery({
    queryKey: qk.advisorConsent(bookId),
    queryFn: () => fetchConsent(bookId),
    enabled: Boolean(bookId),
  })
}

/** Ringkasan yang akan dikirim; ditampilkan sebelum pengguna setuju. */
export function useAdvisorContext(bookId: string): UseQueryResult<string> {
  return useQuery({
    queryKey: qk.advisorContext(bookId),
    queryFn: () => fetchContext(bookId),
    enabled: Boolean(bookId),
  })
}

export function useSaveConsent(bookId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (consent: boolean) => saveConsent(bookId, consent),
    onSuccess: (c) => qc.setQueryData(qk.advisorConsent(bookId), c),
  })
}

const chatKey = (bookId: string) => ["advisor-history", bookId] as const
export function useAdvisorHistory(bookId: string, enabled: boolean) {
  return useQuery({
    queryKey: chatKey(bookId),
    queryFn: () => fetchAdvisorHistory(bookId),
    enabled: Boolean(bookId) && enabled,
  })
}
export function useAdvisorChat(bookId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { question: string; attachments: AdvisorAttachment[] }) =>
      sendAdvisorChat(bookId, v.question, v.attachments),
    onSettled: () => qc.invalidateQueries(),
  })
}
export function useAdvisorDecision(bookId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; decision: "confirm" | "cancel" }) => decideAdvisorAction(bookId, v.id, v.decision),
    onSuccess: async (data) => {
      qc.setQueryData(chatKey(bookId), data)
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "advisor-history" })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chatKey(bookId) }),
  })
}
export function useClearAdvisorHistory(bookId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => clearAdvisorHistory(bookId),
    onSuccess: () => qc.setQueryData(chatKey(bookId), []),
  })
}
export function useReadAdvisorFile(bookId: string) {
  return useMutation({
    mutationFn: async (v: { file: File }) => {
      const { readChatDocument } = await import("../services/read-document")
      const extracted = await readChatDocument(v.file, (image) => readAdvisorImage(bookId, image)).catch((error) => ({
        text: `[Isi belum berhasil dibaca: ${error instanceof Error ? error.message : "Coba lagi"}]`,
      }))
      return uploadAdvisorFile(bookId, v.file, extracted.text)
    },
  })
}

export function useAdvisorScroll(ref: RefObject<HTMLDivElement | null>, count: number) {
  useEffect(() => {
    if (count >= 0) ref.current?.scrollIntoView({ block: "end" })
  }, [ref, count])
}

export function useAdvisorFile(bookId: string, id: string | undefined) {
  return useQuery({
    queryKey: qk.advisorFile(bookId, id),
    queryFn: () => fetchAdvisorFile(bookId, id ?? ""),
    enabled: Boolean(id && bookId),
    gcTime: 0,
  })
}

export function useAdvisorBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const value = URL.createObjectURL(blob)
    setUrl(value)
    return () => URL.revokeObjectURL(value)
  }, [blob])
  return url
}

export function useAdvisorPdf(blob: Blob | undefined, canvas: RefObject<HTMLCanvasElement | null>, page: number) {
  const [state, setState] = useState({ pages: 0, loading: true, error: false })
  useEffect(() => {
    if (!blob || !canvas.current) return
    let disposed = false
    let destroy: (() => void) | undefined
    setState((previous) => ({ ...previous, loading: true, error: false }))
    void (async () => {
      const [pdfjs, worker] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ])
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      if (disposed) return
      const task = pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false })
      destroy = () => {
        void task.destroy()
      }
      const doc = await task.promise
      if (disposed) return
      const sheet = await doc.getPage(page)
      if (disposed || !canvas.current) return
      const viewport = sheet.getViewport({ scale: Math.min(2, 900 / sheet.getViewport({ scale: 1 }).width) })
      const target = canvas.current,
        context = target.getContext("2d")
      if (!context) throw new Error("Canvas tidak tersedia")
      target.width = viewport.width
      target.height = viewport.height
      const render = sheet.render({ canvasContext: context, viewport })
      destroy = () => {
        render.cancel()
        void task.destroy()
      }
      await render.promise
      if (!disposed) setState({ pages: doc.numPages, loading: false, error: false })
    })().catch(() => {
      if (!disposed) setState({ pages: 0, loading: false, error: true })
    })
    return () => {
      disposed = true
      destroy?.()
    }
  }, [blob, canvas, page])
  return state
}

export function useAdvisorSettings(bookId: string) {
  return useQuery({
    queryKey: qk.advisorSettings(),
    queryFn: () => fetchAdvisorSettings(bookId),
    enabled: Boolean(bookId),
  })
}
export function useSaveAdvisorSettings(bookId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (settings: AdvisorSettings) => saveAdvisorSettings(bookId, settings),
    onSuccess: (settings) => qc.setQueryData(qk.advisorSettings(), settings),
  })
}
export function useReadAdvisorImage(bookId: string) {
  return useMutation({
    mutationFn: async (file: File) => {
      const { readChatDocument } = await import("../services/read-document")
      return (await readChatDocument(file, (image) => readAdvisorImage(bookId, image))).text
    },
  })
}

export function useImportAdvisorInstructions() {
  return useMutation({
    mutationFn: async (file: File) => {
      const { readAdvisorInstructions } = await import("../services/read-instructions")
      return readAdvisorInstructions(file)
    },
  })
}
