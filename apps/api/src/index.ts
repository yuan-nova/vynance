import { createApp } from "./app"
import { env } from "./config/env"
import { container } from "./container"

const app = createApp(container)

export default {
  port: env.PORT,
  hostname: env.NODE_ENV === "production" ? "127.0.0.1" : "0.0.0.0",
  idleTimeout: 255,
  fetch: app.fetch,
}
