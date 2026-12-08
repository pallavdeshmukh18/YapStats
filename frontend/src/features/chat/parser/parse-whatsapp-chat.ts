import { androidEvent } from './android-events'
import { DEFAULT_PARSER_OPTIONS, CONTRACT_VERSION, PARSER_VERSION, SOURCE_FORMAT_IDS } from '../constants/parser.constants'
import type {
  ConfirmationRequirement, Conversation, ConversationId, DiagnosticId, FatalDiagnostic,
  ImportedDateRange, LocalDateTime, Message, NonEmptyReadonlyArray, ParserOptions,
  ParseResult, SourceFormatMetadata, SourceInspectionStatistics,
} from '../types'
import { localSeconds } from './calendar'
import { classifyBody } from './classification'
import { Diagnostics } from './diagnostics'
import { freezeResult } from './freeze'
import { validateParseResult } from './invariants'
import { selectedTimezone, validateOptions } from './options'
import type { ParseSourceContext } from './options'
import { discoverLabels, Participants, resolveSender } from './participants'
import { scanSource } from './scanner'
import { parseTimestamp, resolveDates } from './timestamps'

let nextImportId = 0
const UNINSPECTED_ATTRIBUTES = { url: 'not-inspected', emoji: 'not-inspected', editedIndicator: 'not-inspected' } as const

function nonempty<T>(values: readonly T[]): values is NonEmptyReadonlyArray<T> { return values.length > 0 }

function failure(code: FatalDiagnostic['code'], inspection: SourceInspectionStatistics): ParseResult {
  const diagnostics = new Diagnostics()
  diagnostics.add(code)
  const report = diagnostics.report()
  if (!nonempty(report.fatalErrors)) throw new Error('Invalid internal failure code')
  return freezeResult({ status: 'failure', inspection, diagnostics: { ...report, fatalErrors: report.fatalErrors } })
}

function checked(result: ParseResult): ParseResult {
  if (!validateParseResult(result)) return failure('INVARIANT_VIOLATION', {
    status: 'unavailable', fileSizeBytes: result.inspection.fileSizeBytes, reason: 'not-inspected',
  })
  return freezeResult(result)
}

/**
 * Parse one decoded TXT export locally. No I/O, React, DOM, network, persistence or analytics.
 * Options are explicit contracts; spread DEFAULT_PARSER_OPTIONS to override individual policies.
 * Source context is optional evidence; without it bytes describe UTF-8 re-encoding of this string,
 * encoding remains unknown, filename is empty, and an opaque process-local import ID is assigned.
 */
export function parseWhatsAppChat(
  rawText: string,
  options: ParserOptions = DEFAULT_PARSER_OPTIONS,
  source: ParseSourceContext = {},
): ParseResult {
  const unavailable = { status: 'unavailable', fileSizeBytes: null, reason: 'invalid-input' } as const
  if (typeof rawText !== 'string') return failure('INVALID_INPUT', unavailable)
  let optionError: FatalDiagnostic['code'] | null
  try { optionError = validateOptions(options, source) } catch { return failure('INVALID_INPUT', unavailable) }
  if (optionError) return failure(optionError, unavailable)
  if (rawText.startsWith('PK') && [[3, 4], [5, 6], [7, 8]].some(([a, b]) => rawText.charCodeAt(2) === a && rawText.charCodeAt(3) === b)) return failure('UNSUPPORTED_ARCHIVE', unavailable)
  const scan = scanSource(rawText)
  const fileSizeBytes = source.fileSizeBytes ?? scan.utf8Bytes
  const notInspected = {
    status: 'unavailable', fileSizeBytes, physicalLines: scan.physicalLines, reason: 'unsupported-format',
  } as const
  if (scan.invalidUnicode) return failure('INVALID_INPUT', { ...notInspected, reason: 'invalid-input' })
  if (scan.containsNull) return failure('UNSUPPORTED_ENCODING', { ...notInspected, reason: 'not-decoded' })
  if (!scan.hasNonWhitespace) return failure('EMPTY_IMPORT', { ...notInspected, reason: 'not-inspected' })
  if (!scan.records.some(record => record.header) || scan.records.some(record => record.unsupported)) return failure('UNSUPPORTED_FORMAT', notInspected)

  const headers = scan.records.flatMap(record => record.header ? [record.header] : [])
  const firstHeader = headers[0]
  const FORMAT = firstHeader.format === 'android' ? SOURCE_FORMAT_IDS.ANDROID_NUMERIC : SOURCE_FORMAT_IDS.BRACKETED_NUMERIC_12H_SECONDS
  if (headers.some(header => header.format !== firstHeader.format || header.yearDigits !== firstHeader.yearDigits
    || (header.seconds === null) !== (firstHeader.seconds === null) || (header.meridiem === null) !== (firstHeader.meridiem === null))
    || (options.format !== 'auto' && options.format !== FORMAT)
    || (options.timeConvention !== 'auto' && options.timeConvention !== (firstHeader.meridiem ? '12-hour' : '24-hour'))) return failure('UNSUPPORTED_FORMAT', notInspected)

  const diagnostics = new Diagnostics()
  const confirmations: ConfirmationRequirement[] = []
  if (options.timezone.mode === 'unspecified') diagnostics.add('MISSING_TIMEZONE')
  if (options.conversationType.mode === 'unconfirmed') diagnostics.add('CONVERSATION_TYPE_UNCONFIRMED')
  const dates = resolveDates(scan.records, options)
  if (dates.conventions.length > 1) {
    const diagnosticId = diagnostics.add('AMBIGUOUS_DATE_FORMAT')
    confirmations.push({ kind: 'date-convention', diagnosticId, candidates: dates.conventions as NonEmptyReadonlyArray<'DMY' | 'MDY'> })
  }
  if (dates.needsCentury && dates.yearToConfirm !== null) {
    const diagnosticId = diagnostics.add('AMBIGUOUS_YEAR')
    confirmations.push({ kind: 'century', diagnosticId, twoDigitYear: dates.yearToConfirm })
    const report = diagnostics.report()
    if (nonempty(report.ambiguities) && nonempty(confirmations)) return checked({
      status: 'requires-confirmation',
      inspection: { ...notInspected, reason: 'not-inspected' },
      diagnostics: { ...report, ambiguities: report.ambiguities, fatalErrors: [] }, confirmations,
    })
  }

  const participants = new Participants()
  const labels = discoverLabels(scan.records)
  const messages: Message[] = []
  let previous: { recordIndex: number; seconds: number } | null = null
  const duplicates = new Map<string, Set<string>>()
  let firstLocal: LocalDateTime | null = null
  let lastLocal: LocalDateTime | null = null
  let validTimestamps = 0
  let participantMessages = 0, systemEvents = 0, unknownRecords = 0, mediaRecords = 0, emptyParticipantMessages = 0, multilineRecords = 0, assignedLines = 0
  const unassignedFragments = scan.preamble.length ? [{
    lines: { start: 1, end: scan.preamble.length }, text: scan.preamble.join('\n'),
  }] : []
  if (scan.preamble.length) diagnostics.aggregate('UNASSIGNED_SOURCE_LINE', scan.preamble.length)

  for (const [recordIndex, record] of scan.records.entries()) {
    const timestamp = parseTimestamp(record.header, dates, options)
    const diagnosticIds: DiagnosticId[] = []
    const location = { recordIndex, lines: record.sourceLines }
    if (timestamp.status === 'invalid') diagnosticIds.push(diagnostics.add('INVALID_TIMESTAMP', location))
    if (timestamp.status === 'missing') diagnosticIds.push(diagnostics.add('MISSING_TIMESTAMP', location))
    const base = {
      id: `record:${recordIndex}` as const,
      source: { recordIndex, lines: record.sourceLines }, timestamp, diagnosticIds,
    }
    let message: Message
    if (!record.header) {
      diagnosticIds.push(diagnostics.aggregate('UNKNOWN_RECORD'))
      message = {
        ...base, category: 'unknown', classification: { status: 'unresolved', reason: 'malformed-record' },
        content: { text: [record.firstLine, ...record.lines].join('\n'), scope: 'unresolved-record', exclusions: [] },
        attributes: { ...UNINSPECTED_ATTRIBUTES },
      }
    } else {
      const sender = record.header.format === 'android' && androidEvent(record.header.body)
        ? { status: 'absent' as const } : resolveSender(record.header.body, labels)
      if (sender.status === 'ambiguous') {
        const diagnosticId = diagnostics.add('AMBIGUOUS_SENDER_DELIMITER', { ...location, metadata: { candidateCount: sender.candidates.length } })
        diagnosticIds.push(diagnosticId, diagnostics.aggregate('UNKNOWN_RECORD'))
        message = {
          ...base, category: 'unknown', classification: { status: 'unresolved', reason: 'ambiguous-sender' },
          content: { text: [record.firstLine, ...record.lines].join('\n'), scope: 'unresolved-record', exclusions: [] },
          attributes: { ...UNINSPECTED_ATTRIBUTES },
        }
      } else {
        const participant = sender.status === 'resolved' ? participants.get(sender.label) : null
        const firstBody = sender.status === 'resolved' ? record.header.body.slice(sender.bodyStart) : record.header.body
        const body = [firstBody, ...record.lines].join('\n')
        const classified = classifyBody(body, participant !== null, record.header.leadingMark, record.header.format === 'android')
        if (classified.category === 'participant-message' && participant) message = {
          ...base, category: 'participant-message', participantId: participant.id,
          classification: { status: 'recognized', basis: 'sender-envelope' },
          payload: classified.payload, content: classified.content, attributes: classified.attributes,
        }
        else if (classified.category === 'system-event') message = {
          ...base, category: 'system-event', ...(participant ? { participantId: participant.id } : {}),
          classification: { status: 'recognized', basis: 'supported-template' },
          event: classified.event, content: classified.content, attributes: classified.attributes,
        }
        else {
          diagnosticIds.push(diagnostics.aggregate('UNKNOWN_RECORD'))
          if (classified.category === 'unknown' && classified.unknownMedia) diagnosticIds.push(diagnostics.aggregate('UNKNOWN_MEDIA_PLACEHOLDER'))
          message = {
            ...base, category: 'unknown', ...(participant ? { participantId: participant.id } : {}),
            classification: { status: 'unresolved', reason: 'unsupported-record' },
            content: participant ? classified.content : {
              text: [record.firstLine, ...record.lines].join('\n'), scope: 'unresolved-record', exclusions: [],
            }, attributes: participant ? classified.attributes : { ...UNINSPECTED_ATTRIBUTES },
          }
        }
      }
    }
    if (timestamp.status === 'valid') {
      const seconds = localSeconds(timestamp.local)
      validTimestamps++
      if (!firstLocal || seconds < localSeconds(firstLocal)) firstLocal = timestamp.local
      if (!lastLocal || seconds > localSeconds(lastLocal)) lastLocal = timestamp.local
      if (previous && seconds < previous.seconds) diagnosticIds.push(diagnostics.add('BACKWARD_TIMESTAMP', {
        ...location, metadata: { previousRecordIndex: previous.recordIndex, deltaSeconds: seconds - previous.seconds },
      }))
      previous = { recordIndex, seconds }
      const key = `${seconds}/${message.participantId ?? '-'}`
      let bodies = duplicates.get(key)
      if (!bodies) { bodies = new Set(); duplicates.set(key, bodies) }
      if (bodies.has(message.content.text)) diagnosticIds.push(diagnostics.aggregate('DUPLICATE_LOOKING_RECORD'))
      else bodies.add(message.content.text)
    } else previous = null
    if (message.category === 'participant-message') {
      participantMessages++
      if (message.payload.kind === 'media') mediaRecords++
      if (message.payload.kind === 'empty') emptyParticipantMessages++
    } else if (message.category === 'system-event') systemEvents++
    else unknownRecords++
    if (record.sourceLines.end > record.sourceLines.start) multilineRecords++
    assignedLines += record.sourceLines.end - record.sourceLines.start + 1
    messages.push(message)
  }
  const inspection = {
    status: 'available', fileSizeBytes, physicalLines: scan.physicalLines, detectedRecords: messages.length,
    participantLabels: participants.values.length, participantMessages, systemEvents, unknownRecords,
    mediaRecords, emptyParticipantMessages, multilineRecords, assignedLines, unassignedLines: scan.preamble.length,
  } as const
  const importedDateRange: ImportedDateRange = firstLocal && lastLocal ? {
    status: 'available', earliest: firstLocal, latest: lastLocal,
    coverage: validTimestamps === messages.length ? 'all-records' : 'valid-timestamps-only',
  } : { status: 'none', reason: 'no-valid-timestamps' }
  const format: SourceFormatMetadata = dates.conventions.length === 1 && (firstHeader.yearDigits === 4 || options.twoDigitYear.mode === 'confirmed-century') ? {
    status: 'identified', id: FORMAT, timestampGrammar: firstHeader.format === 'android'
      ? `${dates.conventions[0]}, ${firstHeader.meridiem ? '12-hour' : '24-hour'}, ${firstHeader.seconds === null ? 'minute' : 'second'} - body`
      : dates.conventions[0] === 'DMY' ? '[DD/MM/YY, h:mm:ss<U+202F>AM|PM]' : '[MM/DD/YY, h:mm:ss<U+202F>AM|PM]',
    dateConvention: dates.conventions[0], timeConvention: firstHeader.meridiem ? '12-hour' : '24-hour',
    timestampPrecision: firstHeader.seconds === null ? 'minute' : 'second',
    yearResolution: firstHeader.yearDigits === 4 ? { kind: 'four-digit-source' }
      : { kind: 'confirmed-century', century: options.twoDigitYear.mode === 'confirmed-century' ? options.twoDigitYear.century : 0 },
  } : { status: 'unresolved', candidates: [FORMAT] }
  const conversation: Conversation = {
    id: source.conversationId ?? `conversation:import-${nextImportId++}` as ConversationId,
    type: {
      inference: participants.values.length >= 2 ? {
        value: participants.values.length === 2 ? 'personal' : 'group', basis: 'sender-label-count',
      } : null,
      confirmation: options.conversationType.mode === 'confirmed' ? options.conversationType.value : null,
    },
    participants: participants.values, messages,
    source: {
      filename: source.filename ?? '', fileSizeBytes, encoding: source.encoding ?? 'unknown',
      lineEndings: scan.lineEndings, format, timezone: selectedTimezone(options), platform: { status: 'unknown' },
      contractVersion: CONTRACT_VERSION, parserVersion: PARSER_VERSION,
    },
    importedDateRange, diagnosticIds: diagnostics.entries.map(diagnostic => diagnostic.id),
    unassignedFragments, processing: { status: 'complete' }, historyCoverage: 'unknown',
  }
  const report = diagnostics.report()
  if (nonempty(report.ambiguities) && nonempty(confirmations)) return checked({
    status: 'requires-confirmation', inspection,
    partialConversation: { ...conversation, processing: { status: 'partial', reason: 'requires-confirmation' } },
    diagnostics: { ...report, ambiguities: report.ambiguities, fatalErrors: [] }, confirmations,
  })
  const complete = { ...conversation, processing: { status: 'complete' } } as const
  if (nonempty(report.warnings)) return checked({
    status: 'success-with-warnings', inspection, conversation: complete,
    diagnostics: { ...report, ambiguities: [], fatalErrors: [], warnings: report.warnings },
  })
  if (nonempty(report.recoverableErrors)) return checked({
    status: 'success-with-warnings', inspection, conversation: complete,
    diagnostics: { ...report, ambiguities: [], fatalErrors: [], recoverableErrors: report.recoverableErrors },
  })
  return checked({
    status: 'success', inspection, conversation: complete,
    diagnostics: { information: report.information, ambiguities: [], fatalErrors: [], warnings: [], recoverableErrors: [] },
  })
}
