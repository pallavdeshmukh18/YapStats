// Inspect runtime module edges, including dedicated-worker URL dependencies, without an extra package.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { frontendRoot } from './compile.mjs'
const require = createRequire(frontendRoot + '/package.json'), ts = require('typescript'), graph = new Map()
function walk(folder) {
  for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
    if (['__tests__', '__fixtures__'].includes(e.name)) continue
    const file = path.join(folder, e.name)
    if (e.isDirectory()) { walk(file); continue }
    if (!file.endsWith('.ts')) continue
    const text = fs.readFileSync(file, 'utf8'), source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest), edges = []
    const add = specifier => {
      if (!specifier.startsWith('.')) return
      const target = path.resolve(path.dirname(file), specifier)
      const found = [target, target + '.ts', target + '/index.ts'].find(name => fs.existsSync(name) && fs.statSync(name).isFile())
      if (!found) throw new Error('Unresolved local import: ' + path.relative(frontendRoot, file))
      edges.push(found)
    }
    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly && !(statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings) && !statement.importClause.name && statement.importClause.namedBindings.elements.every(item => item.isTypeOnly))) add(statement.moduleSpecifier.text)
      if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && !statement.isTypeOnly) add(statement.moduleSpecifier.text)
    }
    for (const match of text.matchAll(/new URL\('([^']+)', import\.meta\.url\)/gu)) add(match[1])
    graph.set(file, edges)
  }
}
walk(frontendRoot + '/src/features')
const active = new Set(), visited = new Set()
function visit(file) {
  if (active.has(file)) throw new Error('Runtime import cycle: ' + path.relative(frontendRoot, file))
  if (visited.has(file)) return
  active.add(file); for (const edge of graph.get(file) ?? []) visit(edge); active.delete(file); visited.add(file)
}
for (const file of graph.keys()) visit(file)
console.log(`Verified ${graph.size} production TypeScript feature modules: no runtime import cycles, including worker edges.`)
