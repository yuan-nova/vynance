import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { NotificationsPage } from "@/pages/notifications/NotificationsPage"

const searchSchema = z.object({
  buku: z
    .string()
    .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/)
    .optional()
    .catch(undefined),
})
export const Route = createFileRoute("/_tabs/notifikasi")({
  component: NotificationsPage,
  validateSearch: (search) => searchSchema.parse(search),
})
