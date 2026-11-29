/** Kandidat duplikasi struktur, bukan bukti bahwa dua type memiliki makna yang sama. */
import { readFileSync } from "node:fs"
import ts from "typescript"

type Declaration = { name: string; file: string; line: number }

const groups = new Map<string, Declaration[]>()
const printer = ts.createPrinter({ removeComments: true })
const files = new Bun.Glob("{apps,packages}/**/*.{ts,tsx}")

for (const file of Array.from(files.scanSync({ cwd: process.cwd(), onlyFiles: true })).sort()) {
  if (
    /(?:^|[/\\])(?:node_modules|dist|build|coverage|__tests__|__fixtures__|drizzle)(?:[/\\])|\.(?:test|spec|gen|generated|d)\.tsx?$/.test(
      file,
    )
  )
    continue
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
  const print = (node: ts.Node): string => printer.printNode(ts.EmitHint.Unspecified, node, source)

  for (const node of source.statements) {
    if (!ts.isTypeAliasDeclaration(node) && !ts.isInterfaceDeclaration(node)) continue
    if (/Props$/.test(node.name.text)) continue
    // Hanya objek eksplisit; alias dan tipe kalkulasi tidak membuktikan duplikasi.
    const members = ts.isInterfaceDeclaration(node)
      ? node.heritageClauses?.length
        ? undefined
        : node.members
      : ts.isTypeLiteralNode(node.type)
        ? node.type.members
        : undefined
    if (!members?.length || node.typeParameters?.length) continue
    // Pertahankan identifier; referensi berbeda dapat memiliki makna berbeda.
    const signature = JSON.stringify(members.map(print).sort())
    const declaration = {
      name: node.name.text,
      file,
      line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
    }
    const entries = groups.get(signature) ?? []
    entries.push(declaration)
    groups.set(signature, entries)
  }
}

let warnings = 0
for (const entries of groups.values()) {
  if (new Set(entries.map((entry) => entry.file)).size < 2) continue
  warnings++
  console.warn("warning lint:types: struktur type identik; periksa apakah kontraknya perlu disatukan:")
  for (const entry of entries) console.warn(`  ${entry.file}:${entry.line} ${entry.name}`)
}
console.log(`lint:types: ${warnings} kelompok kandidat duplikasi (warning saja).`)
