// Development-only source loader for reproducible Node benchmarks; no application I/O.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
export const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export function compileFeatures() {
  const require = createRequire(frontendRoot + '/package.json')
  const ts = require('typescript')
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'yapstats-compiled-'))
  const source = frontendRoot + '/src'
  function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, e.name)
      if (e.isDirectory()) { if (!['__tests__', '__fixtures__'].includes(e.name)) walk(file); continue }
      if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue
      const destination = path.join(out, path.relative(source, file)).replace(/\.ts$/, '.js')
      let js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 } }).outputText
      js = js.replaceAll('import.meta.url', JSON.stringify('file://' + file))
      js = js.replace(/require\("([^".][^"]*)"\)/gu, (_, specifier) => `require(${JSON.stringify(require.resolve(specifier))})`)
      fs.mkdirSync(path.dirname(destination), { recursive: true }); fs.writeFileSync(destination, js)
    }
  }
  walk(source + '/features')
  return out
}
