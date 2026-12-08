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
const { zipSync } = require('fflate')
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
  // Optional local Android reference. Never required in CI or copied into fixtures.
  const androidFile = path.resolve(frontendRoot, '..', 'android_grp.txt')
  if (fs.existsSync(androidFile)) {
    const bytes = new Uint8Array(fs.readFileSync(androidFile)), before = hash(bytes)
    const parser = { ...DEFAULT_PARSER_OPTIONS, twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: 'group' } }
    const headers = [...new TextDecoder().decode(bytes).matchAll(/^(\d{2})\/(\d{2})\/(\d{2}), (\d{1,2}):(\d{2})\u202f(am|pm) - /gm)]
    if (headers.length !== 30590) throw new Error('Independent Android header count discrepancy')
    const txt = await ingestChatFile({ name: 'local-reference.txt', bytes }, { parser })
    const zip = await ingestChatFile({ name: 'local-reference.zip', bytes: zipSync({ 'local-reference.txt': bytes }) }, { parser })
    for (const result of [txt, zip]) {
      if (result.status !== 'success-with-warnings' || result.parseResult.status !== 'success-with-warnings') throw new Error('Android import did not complete safely')
      const r = result.parseResult, c = r.conversation, i = r.inspection
      if (!c || i.status !== 'available') throw new Error('Android inspection missing')
      const actual = [i.detectedRecords, i.participantLabels, i.participantMessages, i.systemEvents, i.mediaRecords, i.multilineRecords, i.unknownRecords, i.emptyParticipantMessages]
      if (JSON.stringify(actual) !== JSON.stringify([30590, 157, 30280, 307, 1461, 1084, 3, 362])) throw new Error('Android baseline discrepancy')
      if (r.diagnostics.warnings.filter(d => d.code === 'AMBIGUOUS_SENDER_DELIMITER').length !== 2 || r.diagnostics.ambiguities.length) throw new Error('Android sender warning baseline changed')
      if (!result.diagnostics.some(d => d.code === 'UNRESOLVED_SENDERS' && d.occurrences === 2)) throw new Error('Android warning not surfaced')
      const analytics = analyzeConversation(c)
      if (analytics.status !== 'success' || !validateAnalyticsReport(analytics.report) || analytics.report.overview.totalMessages !== 30280 || analytics.report.overview.unknownRecords !== 3) throw new Error('Android analytics exclusion discrepancy')
      for (const [index, m] of c.messages.entries()) {
        const h = headers[index], t = m.timestamp
        if (t.status !== 'valid' || t.originalText !== h[0].slice(0, -3) || t.local.date.year !== 2000 + Number(h[3])
          || t.local.date.month !== Number(h[2]) || t.local.date.day !== Number(h[1])
          || t.local.time.hour !== Number(h[4]) % 12 + (h[6] === 'pm' ? 12 : 0) || t.local.time.minute !== Number(h[5])) throw new Error('Independent Android timestamp discrepancy')
      }
      if (c.messages.some(m => m.timestamp.status !== 'valid' || m.timestamp.local.time.precision !== 'minute')) throw new Error('Android timestamp baseline discrepancy')
      if (c.messages.filter(m => m.category === 'participant-message' && m.payload.kind === 'deleted').length !== 699) throw new Error('Android deletion baseline discrepancy')
    }
    if (JSON.stringify(txt.parseResult) !== JSON.stringify({ ...zip.parseResult, conversation: { ...zip.parseResult.conversation, id: txt.parseResult.conversation.id } })) throw new Error('Android TXT/ZIP parser parity discrepancy')
    if (hash(fs.readFileSync(androidFile)) !== before) throw new Error('Android reference changed')
    console.log(JSON.stringify({ dataset: 'android', status: 'success-with-warnings', records: 30590, participants: 157, authored: 30280, systemEvents: 307, unknown: 3, media: 1461, deleted: 699, multiline: 1084, empty: 362, validMinuteTimestamps: 30590, unresolvedSenders: 2, analyticsValid: true, txtZipParity: true, originalUnchanged: true }))
  }
} finally { fs.rmSync(folder, { recursive: true }) }
