import { z } from "zod"
export const advisorAttachmentSchema = z
  .object({
    name: z.string().min(1).max(180),
    text: z.string().max(60000),
    mime: z.string().optional(),
    size: z.number().int().positive().optional(),
    fileId: z
      .string()
      .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/)
      .optional(),
  })
  .strict()
export const advisorChatRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(4000),
    attachments: z.array(advisorAttachmentSchema).max(5).default([]),
  })
  .strict()
  .refine((v) => v.attachments.reduce((n, a) => n + a.text.length, 0) <= 100000, "Lampiran terlalu panjang")
export type AdvisorAttachment = z.infer<typeof advisorAttachmentSchema>
/** Server-owned continuation state. Never accepted from the chat request. */
export const advisorDialogueSchema = z.object({
  stage: z.enum(["idle", "collecting", "duplicate", "ready"]).default("idle"),
  drafts: z
    .array(z.object({ name: z.string(), args: z.record(z.string(), z.unknown()), explicitRequest: z.boolean() }))
    .max(10)
    .default([]),
  actionIds: z.array(z.string()).max(10).default([]),
  attachments: z.array(advisorAttachmentSchema).max(5).default([]),
  lastAnswer: z.string().default(""),
  duplicateAccepted: z.boolean().default(false),
  selectedWalletId: z.string().nullable().default(null),
})
export type AdvisorDialogue = z.infer<typeof advisorDialogueSchema>
export const advisorActionSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  details: z.record(z.string(), z.unknown()),
  status: z.enum(["pending", "running", "done", "failed", "cancelled"]),
  error: z.string().nullable(),
})
export type AdvisorAction = z.infer<typeof advisorActionSchema>
export const advisorFilePreviewSchema = advisorAttachmentSchema.extend({
  mime: z.string().nullable(),
  size: z.number().nullable(),
})
export type AdvisorFilePreview = z.infer<typeof advisorFilePreviewSchema>
export const advisorTurnSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
  attachments: z.array(z.string()),
  files: z.array(advisorFilePreviewSchema).default([]),
  createdAt: z.string(),
  actions: z.array(advisorActionSchema),
})
export const advisorHistorySchema = z.array(advisorTurnSchema)
export type AdvisorTurn = z.infer<typeof advisorTurnSchema>

export const advisorSettingsSchema = z
  .object({
    instructions: z.string().trim().max(4000).default(""),
    executionMode: z.enum(["confirm", "direct"]).default("confirm"),
  })
  .strict()
export type AdvisorSettings = z.infer<typeof advisorSettingsSchema>
