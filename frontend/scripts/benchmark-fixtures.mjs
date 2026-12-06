import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import { compileFeatures, frontendRoot } from './compile.mjs'
const require = createRequire(frontendRoot + '/package.json'), folder = compileFeatures(), ts = require('typescript')
try {
  const fixtureRoot = frontendRoot + '/src/features/chat/__fixtures__', destination = folder + '/features/chat/__fixtures__'
  fs.mkdirSync(destination, { recursive: true })
  fs.writeFileSync(destination + '/expected-results.js', ts.transpileModule(fs.readFileSync(fixtureRoot + '/expected-results.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 } }).outputText)
  const { FIXTURE_EXPECTATIONS } = require(destination + '/expected-results.js'), { processChatFile } = require(folder + '/features/processing/pipeline.js'), { zipSync } = require('fflate')
  for (const fixture of FIXTURE_EXPECTATIONS) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(fixtureRoot, fixture.file))), start = performance.now()
    const txt = await processChatFile({ name: 'synthetic.txt', bytes }, { parser: fixture.options, requireConversationTypeConfirmation: false }), txtMs = performance.now() - start
    const zip = zipSync({ 'synthetic.txt': bytes }), zipStart = performance.now()
    const zipped = await processChatFile({ name: 'synthetic.zip', bytes: zip }, { parser: fixture.options, requireConversationTypeConfirmation: false })
    const status = r => r.status === 'analyzed' ? r.analytics.status : r.importResult.status
    console.log(JSON.stringify({ fixture: fixture.file, bytes: bytes.length, txtMs: Number(txtMs.toFixed(2)), zipMs: Number((performance.now() - zipStart).toFixed(2)), txtStatus: status(txt), zipStatus: status(zipped) }))
  }
} finally { fs.rmSync(folder, { recursive: true }) }
