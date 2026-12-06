// Reads private reference exports locally, prints numeric aggregates only. Never writes the sources.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import { compileFeatures, frontendRoot } from './compile.mjs'
const folder = compileFeatures(), require = createRequire(frontendRoot + '/package.json')
const { ingestChatFile } = require(folder + '/features/chat/ingestion/ingest.js')
const { analyzeConversation, validateAnalyticsReport } = require(folder + '/features/analytics/engine.js')
const { DEFAULT_PARSER_OPTIONS } = require(folder + '/features/chat/constants/index.js')
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
try {
  for (const [name, type, expected] of [['personal', 'personal', [6690, 2, 6688, 2, 634, 33]], ['group', 'group', [4976, 4, 4976, 0, 622, 106]]]) {
    const filename = path.resolve(frontendRoot, '..', name + '.txt'), bytes = new Uint8Array(fs.readFileSync(filename)), before = hash(bytes)
    const start = performance.now(), result = await ingestChatFile({ name: 'local-reference.txt', bytes }, { parser: { ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY', twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: type } } })
    if (!['success', 'success-with-warnings'].includes(result.status)) throw new Error('Reference import failed')
    const importMs = performance.now() - start, inspection = result.parseResult.inspection
    const actual = [inspection.detectedRecords, inspection.participantLabels, inspection.participantMessages, inspection.systemEvents, inspection.mediaRecords, inspection.multilineRecords]
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Reference parser baseline discrepancy')
    const analyticsStart = performance.now(), analytics = analyzeConversation(result.parseResult.conversation), analyticsMs = performance.now() - analyticsStart
    if (analytics.status !== 'success' || !validateAnalyticsReport(analytics.report)) throw new Error('Reference analytics reconciliation failed')
    const r = analytics.report
    if (r.overview.totalMessages !== expected[2] || r.media.total !== expected[4]) throw new Error('Reference analytics baseline discrepancy')
    if (hash(fs.readFileSync(filename)) !== before) throw new Error('Reference changed')
    // Strict allowlist: no participant IDs/names, content, dates, rankings, URLs, paths or raw diagnostics.
    console.log(JSON.stringify({ dataset: name, records: actual[0], participants: actual[1], authored: actual[2], systemEvents: actual[3], media: actual[4], multiline: actual[5], empty: r.overview.emptyMessages, unknown: r.overview.unknownRecords, temporalEligible: r.temporal.eligibleMessages, temporalExcluded: r.temporal.excludedMessages, textMessages: r.text.messages, words: r.text.words, graphemes: r.text.characters, emojiOccurrences: r.emoji.occurrences, linkMessages: r.links.messages, urlOccurrences: r.links.occurrences, sessions: r.dynamics.sessions.length, turns: r.dynamics.turns, exactTurnGaps: r.dynamics.turnGaps.samples, impreciseGaps: r.dynamics.impreciseGapsExcluded, uncertaintyBoundaries: r.dynamics.uncertaintyBoundaries, invariantValid: true, originalUnchanged: true, importMs: Math.round(importMs), analyticsMs: Math.round(analyticsMs) }))
  }
} finally { fs.rmSync(folder, { recursive: true }) }
