import { rm } from "node:fs/promises"

// Node hosts Playwright on Windows: Bun's browser pipe can time out on launch.
const output = "tooling/.qa-agenda.mjs"
try {
  const bundle = await Bun.build({
    entrypoints: [process.argv[2] ?? "tooling/qa-agenda-layout.ts"],
    target: "node",
    format: "esm",
    external: ["@playwright/test", "mysql2", "drizzle-orm"],
    define: { "Bun.env": "process.env" },
  })
  if (!bundle.success) throw new AggregateError(bundle.logs, "Agenda QA bundle failed")
  await Bun.write(output, bundle.outputs[0])
  const child = Bun.spawn(["node", "--env-file=.env", output], { stdout: "inherit", stderr: "inherit" })
  process.exitCode = await child.exited
} finally {
  await rm(output, { force: true })
}
