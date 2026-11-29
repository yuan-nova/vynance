import { createFileRoute } from "@tanstack/react-router"
import { dateOnlySchema, idSchema } from "@vynance/shared"
import { z } from "zod"
import { AgendaPage } from "@/pages/agenda/AgendaPage"
export const Route = createFileRoute("/_tabs/agenda")({
  validateSearch: z.object({
    tanggal: dateOnlySchema.optional().catch(undefined),
    buku: idSchema.optional().catch(undefined),
    status: z.enum(["active", "completed", "cancelled", "all"]).optional().catch(undefined),
  }),
  component: AgendaPage,
})
