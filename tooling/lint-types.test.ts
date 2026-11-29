import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

test("reports matching objects across files without failing; ignores props, tests and distinct shapes", () => {
  const root = mkdtempSync(join(tmpdir(), "vynance-lint-types-"))
  try {
    mkdirSync(join(root, "apps/api"), { recursive: true })
    writeFileSync(join(root, "apps/api/a.ts"), "type Input = { id: string; count?: number }")
    writeFileSync(join(root, "apps/api/b.ts"), "interface Other { count?: number; id: string }")
    writeFileSync(join(root, "apps/api/c.ts"), "type Different = { id: number; count?: number }")
    writeFileSync(join(root, "apps/api/view.tsx"), "type ViewProps = { id: string; count?: number }")
    writeFileSync(join(root, "apps/api/a.test.ts"), "type Fixture = { id: string; count?: number }")
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "lint-types.ts")], { cwd: root })
    const output = result.stdout.toString() + result.stderr.toString()
    expect(result.exitCode).toBe(0)
    expect(output).toContain("1 kelompok kandidat")
    expect(output).toContain("Input")
    expect(output).toContain("Other")
    expect(output).not.toContain("Different")
    expect(output).not.toContain("ViewProps")
    expect(output).not.toContain("Fixture")
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
