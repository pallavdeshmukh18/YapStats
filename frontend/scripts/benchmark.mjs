// Synthetic-only benchmark. Private acceptance is a separate explicitly local script.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fork } from 'node:child_process'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { compileFeatures, frontendRoot } from './compile.mjs'
const require = createRequire(frontendRoot + '/package.json')
if (process.argv[2] === '--sample') {
  const folder = process.argv[3], n = Number(process.argv[4])
  const { parseWhatsAppChat } = require(folder + '/features/chat/parser/index.js')
  const { ingestChatFile } = require(folder + '/features/chat/ingestion/ingest.js')
  const { analyzeConversation } = require(folder + '/features/analytics/engine.js')
  const { DEFAULT_PARSER_OPTIONS } = require(folder + '/features/chat/constants/index.js')
  const { zipSync } = require('fflate')
  const parser = { ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY', twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: 'personal' } }
  function generate() {
    const lines = []
    for (let i = 0; i < n; i++) {
      const d = new Date(Date.UTC(2026, 0, 1) + i * 1000), hour = d.getUTCHours()
      lines.push(`[${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/26, ${hour % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}\u202f${hour < 12 ? 'AM' : 'PM'}] ${i % 2 ? 'Birch' : 'Aster'}: Synthetic message ${i}.`)
    }
    return lines.join('\n')
  }
  let raw = generate(), bytes = new TextEncoder().encode(raw)
  const inputBytes = bytes.length
  global.gc(); const heapBefore = process.memoryUsage().heapUsed
  let start = performance.now(), parsed = parseWhatsAppChat(raw, parser)
  const parseMs = performance.now() - start
  if (!['success', 'success-with-warnings'].includes(parsed.status)) throw new Error('Synthetic parser failure')
  start = performance.now(); let analytics = analyzeConversation(parsed.conversation); const analyticsMs = performance.now() - start
  if (analytics.status !== 'success' || analytics.report.overview.totalMessages !== n) throw new Error('Synthetic analytics failure')
  global.gc(); const retainedParserReportMiB = (process.memoryUsage().heapUsed - heapBefore) / 1048576
  parsed = null; analytics = null; global.gc()
  start = performance.now(); let imported = await ingestChatFile({ name: 'synthetic.txt', bytes }, { parser }); const txtImportMs = performance.now() - start
  if (!['success', 'success-with-warnings'].includes(imported.status)) throw new Error('Synthetic TXT failure')
  start = performance.now(); analytics = analyzeConversation(imported.parseResult.conversation); const txtAnalyticsMs = performance.now() - start
  if (analytics.status !== 'success') throw new Error('Synthetic TXT analytics failure')
  imported = null; analytics = null; raw = null; global.gc()
  const zip = zipSync({ 'synthetic.txt': bytes }, { level: 1 }); bytes = null; global.gc()
  start = performance.now(); imported = await ingestChatFile({ name: 'synthetic.zip', bytes: zip }, { parser }); const zipImportMs = performance.now() - start
  if (!['success', 'success-with-warnings'].includes(imported.status)) throw new Error('Synthetic ZIP failure')
  start = performance.now(); analytics = analyzeConversation(imported.parseResult.conversation); const zipAnalyticsMs = performance.now() - start
  if (analytics.status !== 'success' || analytics.report.overview.totalMessages !== n) throw new Error('Synthetic ZIP analytics failure')
  process.send({ messages: n, inputBytes, zipBytes: zip.length, parseMs: Math.round(parseMs), analyticsMs: Math.round(analyticsMs), txtImportMs: Math.round(txtImportMs), txtPipelineMs: Math.round(txtImportMs + txtAnalyticsMs), zipImportMs: Math.round(zipImportMs), zipPipelineMs: Math.round(zipImportMs + zipAnalyticsMs), retainedParserReportMiB: Math.round(retainedParserReportMiB), peakRssMiB: Math.round(process.resourceUsage().maxRSS / 1024) })
} else {
  const folder = compileFeatures(), samples = []
  try {
    for (const n of [1000, 10000, 50000, 100000, 500000]) {
      const sample = await new Promise((resolve, reject) => {
        const child = fork(fileURLToPath(import.meta.url), ['--sample', folder, String(n)], { execArgv: ['--expose-gc', '--max-old-space-size=4096'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
        let value; child.on('message', data => { value = data }); child.on('error', reject); child.on('exit', code => code === 0 && value ? resolve(value) : reject(new Error('Benchmark child failed')))
      })
      samples.push(sample); process.stdout.write(JSON.stringify(sample) + '\n')
    }
    const report = { environment: { node: process.version, cpu: os.cpus()[0].model, logicalCpus: os.cpus().length, memoryGiB: os.totalmem() / 1073741824, platform: `${os.platform()} ${os.release()} ${os.arch()}` }, samples }
    if (process.argv[2]) fs.writeFileSync(path.resolve(process.argv[2]), JSON.stringify(report, null, 2) + '\n')
  } finally { fs.rmSync(folder, { recursive: true }) }
}
