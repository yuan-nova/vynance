import type { SendAgendaPush } from "@vynance/shared"
import * as webpush from "web-push"
export function createAgendaPush(config: {
  publicKey?: string
  privateKey?: string
  subject: string
}): SendAgendaPush | null {
  if (!config.publicKey || !config.privateKey) return null
  const vapidDetails = { publicKey: config.publicKey, privateKey: config.privateKey, subject: config.subject }
  return async (subscription, payload) => {
    try {
      await webpush.sendNotification(subscription, JSON.stringify(payload), {
        vapidDetails,
        timeout: 10000,
        TTL: 3600,
        urgency: "high",
      })
      return "sent"
    } catch (e) {
      if (e instanceof webpush.WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "expired"
      throw e
    }
  }
}
