import { z } from "zod"
import type { AdvisorDialogue } from "./advisor-chat"

export type AdvisorOutputContext = {
  financialEvidence?: unknown[]
  proposals?: AdvisorDialogue["drafts"]
  activeDrafts?: AdvisorDialogue["drafts"]
}

// Summaries are untrusted conversation data, never settings, action consent, or server state.
const item = z
  .object({ text: z.string().min(1).max(500), turnIds: z.array(z.string().length(26)).min(1).max(8) })
  .strict()
export const advisorSummarySchema = z
  .object({
    goals: z.array(item).max(12),
    facts: z.array(item).max(20),
    corrections: z.array(item).max(12),
    openQuestions: z.array(item).max(12),
  })
  .strict()
export type AdvisorSummary = z.infer<typeof advisorSummarySchema>
export const advisorContextSchema = z
  .object({
    summary: advisorSummarySchema,
    throughId: z.string().length(26),
    throughAt: z.string().datetime(),
  })
  .strict()
export type AdvisorContext = z.infer<typeof advisorContextSchema>
export type AdvisorContextTurn = {
  id: string
  question: string
  answer: string
  attachments: { name: string; text: string; fileId?: string }[]
  actions: { name: string; status: string; details: Record<string, unknown> }[]
  createdAt: Date
}
