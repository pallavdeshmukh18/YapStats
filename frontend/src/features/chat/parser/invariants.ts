import { DIAGNOSTIC_DEFINITIONS } from '../constants/diagnostics.constants'
import { MEDIA_TYPES, PARTICIPANT_MESSAGE_TYPES, SYSTEM_EVENT_TYPES } from '../constants/message.constants'
import type { Diagnostic, LocalDateTime, Message, ParseResult, TimeContext, TimezoneEvidence } from '../types'
import { isValidDate, localSeconds } from './calendar'

function integer(value: number, minimum = 0): boolean {
  return Number.isSafeInteger(value) && value >= minimum
}

function validLocal(value: LocalDateTime): boolean {
  const { date, time } = value
  return isValidDate(date.year, date.month, date.day)
    && integer(time.hour) && time.hour < 24 && integer(time.minute) && time.minute < 60
    && (time.precision === 'minute' ? !('second' in time)
      : time.precision === 'second' && integer(time.second) && time.second < 60)
}

function sameZone(a: TimezoneEvidence, b: TimezoneEvidence): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'unknown' || b.kind === 'unknown') return true
  if (a.evidence !== b.evidence) return false
  return a.kind === 'iana' && b.kind === 'iana' ? a.name === b.name
    : a.kind === 'fixed-offset' && b.kind === 'fixed-offset' && a.offsetMinutes === b.offsetMinutes
}

function validContext(context: TimeContext, local: LocalDateTime, sourceZone: TimezoneEvidence): boolean {
  if (context.status === 'unknown') return sourceZone.kind === 'unknown' && !('timezone' in context) && !('instant' in context)
  if (!sameZone(context.timezone, sourceZone)) return false
  if (context.instant.status === 'unresolved') return true
  const { value, utcOffsetMinutes } = context.instant
  if (!Number.isInteger(utcOffsetMinutes) || Math.abs(utcOffsetMinutes) >= 1440 || value.precision !== local.time.precision) return false
  if (context.timezone.kind === 'fixed-offset' && context.timezone.offsetMinutes !== utcOffsetMinutes) return false
  const milliseconds = (localSeconds(local) - utcOffsetMinutes * 60) * 1000
  return value.precision === 'second' ? value.epochMilliseconds === milliseconds
    : value.startEpochMilliseconds === milliseconds && value.endEpochMillisecondsExclusive === milliseconds + 60000
}

function validMessage(message: Message, participants: ReadonlySet<string>, registry: ReadonlyMap<string, Diagnostic>, sourceZone: TimezoneEvidence): boolean {
  if (!message.diagnosticIds.every(id => registry.has(id))) return false
  if (new Set(message.diagnosticIds).size !== message.diagnosticIds.length) return false
  if (message.participantId !== undefined && !participants.has(message.participantId)) return false
  if (!Object.values(message.attributes).every(value => ['present', 'absent', 'not-inspected'].includes(value))) return false
  if (!['body', 'unresolved-record'].includes(message.content.scope)) return false
  let previousEnd = 0
  const checkEmpty = message.category === 'participant-message' && message.payload.kind === 'empty'
  let substantive = false
  for (const exclusion of message.content.exclusions) {
    const { start, end } = exclusion.span
    if (!integer(start) || !integer(end) || end <= start || start < previousEnd || end > message.content.text.length) return false
    if (checkEmpty && !substantive && message.content.text.slice(previousEnd, start).trim() !== '') substantive = true
    previousEnd = end
  }
  if (checkEmpty && !substantive && message.content.text.slice(previousEnd).trim() !== '') substantive = true
  if (message.category === 'participant-message') {
    if (!participants.has(message.participantId) || message.classification.status !== 'recognized' || 'event' in message) return false
    if (!PARTICIPANT_MESSAGE_TYPES.includes(message.payload.kind)) return false
    if (message.payload.kind === 'media') {
      if (!message.payload.media || !MEDIA_TYPES.includes(message.payload.media.type)
        || !['omitted', 'referenced', 'unknown'].includes(message.payload.media.availability)) return false
    } else if ('media' in message.payload) return false
    if (message.payload.kind === 'empty' && substantive) return false
  } else if (message.category === 'system-event') {
    if ('payload' in message || message.classification.basis !== 'supported-template' || !SYSTEM_EVENT_TYPES.includes(message.event.type)) return false
  } else if (message.category === 'unknown') {
    if ('event' in message || 'payload' in message || message.classification.status !== 'unresolved'
      || !message.diagnosticIds.some(id => registry.get(id)?.code === 'UNKNOWN_RECORD')) return false
  } else return false
  const timestamp = message.timestamp
  if (timestamp.status === 'valid') return timestamp.originalText.length > 0 && validLocal(timestamp.local) && validContext(timestamp.context, timestamp.local, sourceZone)
  if (timestamp.status === 'ambiguous') return timestamp.originalText.length > 0 && timestamp.candidates.length > 0
    && timestamp.candidates.every(validLocal) && !('local' in timestamp) && !('context' in timestamp)
  if (timestamp.status === 'invalid') return timestamp.originalText.length > 0 && !('local' in timestamp) && !('context' in timestamp)
  return timestamp.status === 'missing' && !('originalText' in timestamp) && !('local' in timestamp) && !('context' in timestamp)
}

/** Linear consistency checks on owned normalized output; never expose data in exceptions. */
function validateResult(result: ParseResult): boolean {
  const report = result.diagnostics
  if (!report.information.every(diagnostic => diagnostic.severity === 'info')
    || !report.warnings.every((diagnostic: Diagnostic) => diagnostic.severity === 'warning' && diagnostic.kind !== 'ambiguity')
    || !report.recoverableErrors.every(diagnostic => diagnostic.kind === 'recoverable')
    || !report.ambiguities.every(diagnostic => diagnostic.kind === 'ambiguity')
    || !report.fatalErrors.every(diagnostic => diagnostic.severity === 'fatal')) return false
  const entries = [...report.information, ...report.warnings, ...report.recoverableErrors, ...report.ambiguities, ...report.fatalErrors]
  const registry = new Map(entries.map(diagnostic => [diagnostic.id, diagnostic]))
  if (registry.size !== entries.length) return false
  for (let i = 0; i < entries.length; i++) if (!registry.has(`diagnostic:${i}`)) return false
  for (const diagnostic of entries) {
    const definition = DIAGNOSTIC_DEFINITIONS[diagnostic.code]
    if (!definition || diagnostic.severity !== definition.severity || diagnostic.kind !== definition.kind
      || diagnostic.description !== definition.description || !/^diagnostic:\d+$/u.test(diagnostic.id)) return false
    if (diagnostic.occurrenceCount !== undefined && !integer(diagnostic.occurrenceCount, 1)) return false
    if (diagnostic.recordIndex !== undefined && !integer(diagnostic.recordIndex)) return false
    if (diagnostic.lines && (!integer(diagnostic.lines.start, 1) || !integer(diagnostic.lines.end, diagnostic.lines.start))) return false
    if (diagnostic.metadata && Object.values(diagnostic.metadata).some(value => typeof value === 'number' && !Number.isFinite(value))) return false
    if (diagnostic.metadata && Object.entries(diagnostic.metadata).some(([key, value]) => key === 'precision'
      ? value !== 'minute' && value !== 'second'
      : !['previousRecordIndex', 'deltaSeconds', 'fileSizeBytes', 'configuredLimitBytes', 'candidateCount'].includes(key) || typeof value !== 'number')) return false
  }
  if (result.status === 'failure') {
    if (!report.fatalErrors.length || 'conversation' in result || 'confirmations' in result) return false
  } else if (result.status === 'requires-confirmation') {
    if (!report.ambiguities.length || !result.confirmations.length || report.fatalErrors.length || 'conversation' in result) return false
    const resolved = new Set<string>()
    for (const requirement of result.confirmations) {
      if (registry.get(requirement.diagnosticId)?.kind !== 'ambiguity') return false
      resolved.add(requirement.diagnosticId)
    }
    if (report.ambiguities.some(diagnostic => !resolved.has(diagnostic.id))) return false
  } else {
    if (report.ambiguities.length || report.fatalErrors.length || result.inspection.status !== 'available') return false
    if (result.status === 'success' && (report.warnings.length || report.recoverableErrors.length)) return false
    if (result.status === 'success-with-warnings' && !report.warnings.length && !report.recoverableErrors.length) return false
  }
  const conversation = 'conversation' in result ? result.conversation : result.partialConversation
  if (!conversation) return result.status === 'failure' || result.status === 'requires-confirmation'
  if (result.inspection.status !== 'available') return false
  if (result.status === 'requires-confirmation' || result.status === 'failure') {
    const expected = result.status === 'failure' ? 'fatal-failure' : 'requires-confirmation'
    if (conversation.processing.status !== 'partial' || conversation.processing.reason !== expected) return false
  } else if (conversation.processing.status !== 'complete') return false
  const stats = result.inspection
  if (Object.values(stats).some(value => typeof value === 'number' && !integer(value))) return false
  if (conversation.historyCoverage !== 'unknown' && conversation.historyCoverage !== 'user-reported-partial') return false
  if (Object.values(conversation.source.lineEndings).some(value => !integer(value))) return false
  if (new Set(conversation.diagnosticIds).size !== entries.length || !conversation.diagnosticIds.every(id => registry.has(id))) return false
  const participantIds = new Set(conversation.participants.map(participant => participant.id))
  if (participantIds.size !== conversation.participants.length || conversation.participants.some((participant, i) => participant.id !== `participant:${i}`)) return false
  if (new Set(conversation.participants.map(participant => participant.originalSenderLabel)).size !== conversation.participants.length) return false
  let authored = 0, events = 0, unknown = 0, media = 0, empty = 0, multiline = 0, assigned = 0, validTimes = 0
  let earliest: LocalDateTime | null = null, latest: LocalDateTime | null = null
  for (const [i, message] of conversation.messages.entries()) {
    if (message.id !== `record:${i}` || message.source.recordIndex !== i
      || !validMessage(message, participantIds, registry, conversation.source.timezone)) return false
    const { start, end } = message.source.lines
    if (!integer(start, 1) || !integer(end, start)) return false
    if (i > 0 && start <= conversation.messages[i - 1].source.lines.end) return false
    for (const id of message.diagnosticIds) {
      const diagnostic = registry.get(id)!
      if (diagnostic.recordIndex !== undefined && diagnostic.recordIndex !== i) return false
    }
    assigned += end - start + 1
    if (end > start) multiline++
    if (message.category === 'participant-message') {
      authored++
      if (message.payload.kind === 'media') media++
      if (message.payload.kind === 'empty') empty++
    } else if (message.category === 'system-event') events++
    else unknown++
    if (message.timestamp.status === 'valid') {
      const local = message.timestamp.local
      validTimes++
      if (!earliest || localSeconds(local) < localSeconds(earliest)) earliest = local
      if (!latest || localSeconds(local) > localSeconds(latest)) latest = local
    }
  }
  // Merge the already ordered message/fragment ranges, verifying exact line coverage.
  let record = 0, fragment = 0, covered = 0, unassigned = 0
  while (record < conversation.messages.length || fragment < conversation.unassignedFragments.length) {
    const a = conversation.messages[record]?.source.lines
    const b = conversation.unassignedFragments[fragment]?.lines
    const useRecord = a && (!b || a.start < b.start)
    const range = useRecord ? a : b
    if (!range || range.start !== covered + 1 || !integer(range.end, range.start)) return false
    covered = range.end
    if (useRecord) record++
    else { unassigned += range.end - range.start + 1; fragment++ }
  }
  if (covered !== stats.physicalLines || assigned !== stats.assignedLines || unassigned !== stats.unassignedLines
    || conversation.messages.length !== stats.detectedRecords || participantIds.size !== stats.participantLabels
    || authored !== stats.participantMessages || events !== stats.systemEvents || unknown !== stats.unknownRecords
    || media !== stats.mediaRecords || empty !== stats.emptyParticipantMessages || multiline !== stats.multilineRecords
    || stats.fileSizeBytes !== conversation.source.fileSizeBytes) return false
  const range = conversation.importedDateRange
  if (!earliest || !latest) return range.status === 'none'
  return range.status === 'available' && validLocal(range.earliest) && validLocal(range.latest)
    && localSeconds(range.earliest) === localSeconds(earliest) && localSeconds(range.latest) === localSeconds(latest)
    && range.coverage === (validTimes === conversation.messages.length ? 'all-records' : 'valid-timestamps-only')
}

/** Internal validation failures become a safe fatal result, never leaked exception text. */
export function validateParseResult(result: ParseResult): boolean {
  try { return validateResult(result) } catch { return false }
}
