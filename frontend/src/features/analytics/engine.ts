import type { Conversation, ParticipantId, ParticipantMessage } from '../chat/types'
import { localSeconds } from '../chat/parser/calendar'
import { MEDIA_TYPES } from '../chat/constants'
import { ANALYTICS_MESSAGES } from './types'
import type { AnalyticsInputOptions, AnalyticsReport, AnalyticsResult, ParticipantStatistics, TemporalStatistics } from './types'
import { available, unavailable, availableText, AnalyticsFailure, dateKey, dayNumber, Diagnostics, ratio, reference, validLocal } from './common'
import { resolveOptions } from './options'
import { ContentAccumulator } from './modules/content'
import { TemporalAccumulator, streaks } from './modules/temporal'
import { DynamicsAccumulator } from './modules/dynamics'
import { calculateAwards } from './modules/awards'

function validateConversation(c: Conversation) {
  if (!c || c.processing?.status !== 'complete') throw new AnalyticsFailure('PARTIAL_IMPORT')
  if (!Array.isArray(c.messages) || !Array.isArray(c.participants) || !Array.isArray(c.unassignedFragments) || !c.id || !c.type) throw new AnalyticsFailure('INVALID_INPUT')
  if (!['unknown', 'user-reported-partial'].includes(c.historyCoverage) || !c.participants.every(p => /^participant:\d+$/u.test(p.id)) || !c.unassignedFragments.every(f => Number.isSafeInteger(f.lines.start) && Number.isSafeInteger(f.lines.end) && f.lines.start > 0 && f.lines.end >= f.lines.start)) throw new AnalyticsFailure('INVALID_INPUT')
  const ids = new Set(c.participants.map(p => p.id)), records = new Set<string>()
  if (ids.size !== c.participants.length) throw new AnalyticsFailure('INVALID_INPUT')
  let lastLine = 0
  for (const [index, m] of c.messages.entries()) {
    if (!m.id || records.has(m.id) || m.source.recordIndex !== index || !Number.isSafeInteger(m.source.lines.start) || !Number.isSafeInteger(m.source.lines.end) || m.source.lines.start <= lastLine || m.source.lines.end < m.source.lines.start || !m.timestamp || !m.content || typeof m.content.text !== 'string' || !Array.isArray(m.content.exclusions)) throw new AnalyticsFailure('INVALID_INPUT')
    records.add(m.id); lastLine = m.source.lines.end
    if (m.participantId && !ids.has(m.participantId)) throw new AnalyticsFailure('INVALID_INPUT')
    if (!['participant-message', 'system-event', 'unknown'].includes(m.category)) throw new AnalyticsFailure('INVALID_INPUT')
    if (m.category === 'participant-message' && (!ids.has(m.participantId) || !['text', 'media', 'deleted', 'empty', 'other'].includes(m.payload.kind) || (m.payload.kind === 'media' && !MEDIA_TYPES.includes(m.payload.media.type)))) throw new AnalyticsFailure('INVALID_INPUT')
    let end = 0
    for (const exclusion of m.content.exclusions) { const span = exclusion.span; if (!Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < end || span.end < span.start || span.end > m.content.text.length) throw new AnalyticsFailure('INVALID_INPUT'); end = span.end }
  }
}
export function analyzeConversation(conversation: Conversation, inputOptions: AnalyticsInputOptions = {}): AnalyticsResult {
  try {
    validateConversation(conversation)
    const options = resolveOptions(inputOptions); if (!options) throw new AnalyticsFailure('INVALID_INPUT')
    const diagnostics = new Diagnostics(), content = new ContentAccumulator(options), temporal = new TemporalAccumulator(options)
    const ids = conversation.participants.map(p => p.id), dynamics = new DynamicsAccumulator(options, ids)
    const people = new Map(ids.map(id => [id, { content: new ContentAccumulator(options), temporal: new TemporalAccumulator(options), messages: 0, deleted: 0, empty: 0 }]))
    const times = new Float64Array(conversation.messages.length); times.fill(NaN)
    const ordered: number[] = [], minuteBuckets = new Set<number>()
    let total = 0, deleted = 0, empty = 0, events = 0, unknown = 0, fragment = 0
    const fragments = [...conversation.unassignedFragments].sort((a, b) => a.lines.start - b.lines.start)
    for (const [index, message] of conversation.messages.entries()) {
      while (fragment < fragments.length && fragments[fragment].lines.start < message.source.lines.start) { dynamics.barrier(); fragment++ }
      if (message.category === 'system-event') { events++; continue }
      if (message.category === 'unknown') { unknown++; dynamics.barrier(); continue }
      total++; const p = people.get(message.participantId)!; p.messages++
      if (message.payload.kind === 'deleted') { deleted++; p.deleted++ }; if (message.payload.kind === 'empty') { empty++; p.empty++ }
      const valid = message.timestamp.status === 'valid' && validLocal(message.timestamp.local)
      let date: string | null = null
      if (valid && message.timestamp.status === 'valid') {
        const local = message.timestamp.local; date = dateKey(dayNumber(local)); times[index] = localSeconds(local); ordered.push(index)
        if (local.time.precision === 'minute') minuteBuckets.add(Math.floor(times[index] / 60))
        temporal.add(message, local); p.temporal.add(message, local); dynamics.add(message)
      } else { temporal.excluded++; p.temporal.excluded++; diagnostics.add('INVALID_TIMESTAMP'); dynamics.barrier() }
      const text = availableText(message); const facts = content.add(message, text, date, diagnostics); p.content.add(message, text, date, undefined, facts)
    }
    while (fragment < fragments.length) { dynamics.barrier(); fragment++ }
    // One stable chronological index; minute buckets preserve source ordering if any record lacks seconds.
    ordered.sort((a, b) => { const am = Math.floor(times[a] / 60), bm = Math.floor(times[b] / 60); return am - bm || (minuteBuckets.has(am) ? a - b : times[a] - times[b] || a - b) })
    let previous: number | undefined
    const previousPerson = new Map<ParticipantId, number>(), maxima = new Map<TemporalAccumulator, number>()
    const consider = (accumulator: TemporalAccumulator, fromIndex: number | undefined, toIndex: number) => {
      if (fromIndex === undefined) return
      const gap = (times[toIndex] - times[fromIndex]) * 1000
      if (gap < 0 || gap <= (maxima.get(accumulator) ?? -1)) return
      maxima.set(accumulator, gap)
      const from = reference(conversation.messages[fromIndex]), to = reference(conversation.messages[toIndex])
      accumulator.longestInactivity = { from, to, milliseconds: from.local!.time.precision === 'second' && to.local!.time.precision === 'second' ? available(gap) : unavailable('minute-precision') }
    }
    for (const index of ordered) { const m = conversation.messages[index] as ParticipantMessage; consider(temporal, previous, index); consider(people.get(m.participantId)!.temporal, previousPerson.get(m.participantId), index); previous = index; previousPerson.set(m.participantId, index) }
    const bounds: readonly [number, number] | null = ordered.length ? [Math.floor(temporal.firstSeconds / 86400), Math.floor(temporal.lastSeconds / 86400)] : null
    const globalActivity = temporal.finish(), globalContent = content.finish(), dynamic = dynamics.finish()
    const ranks = [...new Set([...people.values()].map(p => p.messages).filter(n => n > 0))].sort((a, b) => b - a)
    const participants: ParticipantStatistics[] = ids.map(id => { const p = people.get(id)!; return { participantId: id, messages: p.messages, contributionPercent: total ? available(p.messages / total * 100) : unavailable('zero-denominator'), deleted: p.deleted, empty: p.empty, activity: p.temporal.finish(bounds ?? undefined), ...p.content.finish(), dynamics: dynamic.participants.get(id)!, streaks: streaks(p.temporal.days.keys(), bounds, options), activityRank: p.messages ? ranks.indexOf(p.messages) + 1 : null } })
    const span = bounds ? bounds[1] - bounds[0] + 1 : 0
    const overview: AnalyticsReport['overview'] = { records: conversation.messages.length, totalMessages: total, participantCount: ids.length, authorsWithMessages: participants.filter(p => p.messages > 0).length,
      firstRecorded: conversation.messages.length ? reference(conversation.messages[0]) : null, lastRecorded: conversation.messages.length ? reference(conversation.messages[conversation.messages.length - 1]) : null,
      firstActivity: temporal.first, lastActivity: temporal.last,
      observedDurationMs: !ordered.length ? unavailable('no-valid-timestamps') : temporal.first!.local!.time.precision === 'second' && temporal.last!.local!.time.precision === 'second' ? available((temporal.lastSeconds - temporal.firstSeconds) * 1000) : unavailable('minute-precision'),
      calendarDays: span ? available(span) : unavailable('no-valid-timestamps'), activeDays: temporal.days.size, inactiveDays: span ? available(span - temporal.days.size) : unavailable('no-valid-timestamps'),
      averageMessagesPerCalendarDay: ratio(temporal.eligible, span), averageMessagesPerActiveDay: ratio(temporal.eligible, temporal.days.size), totalWords: globalContent.text.words, totalCharacters: globalContent.text.characters, averageMessageLength: globalContent.text.averageCharacters,
      mediaMessages: globalContent.media.total, deletedMessages: deleted, emptyMessages: empty, systemEvents: events, unknownRecords: unknown, historyCoverage: conversation.historyCoverage }
    diagnostics.add('UNKNOWN_RECORDS', unknown); diagnostics.add('UNASSIGNED_LINES', fragments.length); diagnostics.add('UNKNOWN_TIMEZONE', conversation.source.timezone.kind === 'unknown' ? 1 : 0); diagnostics.add('HISTORY_COVERAGE')
    diagnostics.add('BACKWARD_TIME', dynamics.backward); diagnostics.add('IMPRECISE_GAPS', dynamic.global.impreciseGapsExcluded)
    const globalStreaks = streaks(temporal.days.keys(), bounds, options, diagnostics), awards = calculateAwards(participants, options.awards)
    const records = { mostMessagesInADay: globalActivity.busiestDays, mostActiveHour: globalActivity.peakHours, longestMessage: globalContent.text.longestMessages, longestConsecutiveRun: dynamic.global.consecutive.longest, highestSessionParticipation: dynamic.highestParticipation }
    const report: AnalyticsReport = { version: '1.0', conversationId: conversation.id, conversationType: conversation.type.confirmation ?? 'unknown', options, overview, participants, temporal: globalActivity, ...globalContent, dynamics: dynamic.global, streaks: globalStreaks, records, awards, diagnostics: diagnostics.finish(),
      wrapped: { overview, timeline: { first: bounds ? dateKey(bounds[0]) : null, last: bounds ? dateKey(bounds[1]) : null, activeDays: temporal.days.size }, contributions: participants.map(p => ({ participantId: p.participantId, messages: p.messages, percent: p.contributionPercent })), peakHours: globalActivity.peakHours, busiestDays: globalActivity.busiestDays, topWords: globalContent.text.wordFrequency, topEmojis: globalContent.emoji.ranking, media: globalContent.media, links: globalContent.links, streaks: globalStreaks, records, dynamics: { sessions: dynamic.global.sessions.length, turns: dynamic.global.turns, gaps: dynamic.global.turnGaps }, awards } }
    if (!validateAnalyticsReport(report)) throw new AnalyticsFailure('INVARIANT_VIOLATION')
    return { status: 'success', report }
  } catch (error) { const code = error instanceof AnalyticsFailure ? error.code : 'INVALID_INPUT'; return { status: 'failure', diagnostics: [{ code, severity: 'fatal', message: ANALYTICS_MESSAGES[code], occurrences: 1 }] } }
}
export function validateAnalyticsReport(r: AnalyticsReport): boolean {
  try {
    const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
    const count = (n: number) => Number.isSafeInteger(n) && n >= 0
    const activity = (t: TemporalStatistics) => t.hourly.length === 24 && t.weekdays.length === 7 && t.heatmap.length === 7 && t.heatmap.every(row => row.length === 24) && [...t.hourly, ...t.weekdays, ...t.heatmap.flat()].every(count) && sum(t.hourly) === t.eligibleMessages && sum(t.weekdays) === t.eligibleMessages && sum(t.daily.map(d => d.count)) === t.eligibleMessages && sum(t.heatmap.flat()) === t.eligibleMessages
    const media = (m: AnalyticsReport['media']) => Object.values(m.byType).every(count) && sum(Object.values(m.byType)) === m.total
    const ids = new Set(r.participants.map(p => p.participantId))
    const percentages = r.participants.map(p => p.contributionPercent.status === 'available' ? p.contributionPercent.value : 0)
    return r.version === '1.0' && ids.size === r.participants.length && r.overview.participantCount === r.participants.length
      && [r.overview.totalMessages, r.overview.systemEvents, r.overview.unknownRecords, ...r.participants.map(p => p.messages)].every(count)
      && r.overview.totalMessages === sum(r.participants.map(p => p.messages)) && r.overview.records === r.overview.totalMessages + r.overview.systemEvents + r.overview.unknownRecords
      && (!r.overview.totalMessages || Math.abs(sum(percentages) - 100) < 1e-8) && percentages.every(n => Number.isFinite(n) && n >= 0 && n <= 100)
      && activity(r.temporal) && r.overview.totalMessages === r.temporal.eligibleMessages + r.temporal.excludedMessages
      && r.participants.every(p => activity(p.activity) && media(p.media) && p.media.total + p.deleted + p.empty <= p.messages && p.links.messages <= p.messages && p.text.messages <= p.messages && [p.text.words, p.text.characters, p.deleted, p.empty].every(count) && p.messages === p.activity.eligibleMessages + p.activity.excludedMessages && (!r.overview.totalMessages || (p.contributionPercent.status === 'available' && Math.abs(p.contributionPercent.value - p.messages / r.overview.totalMessages * 100) < 1e-8)))
      && media(r.media) && r.overview.mediaMessages === r.media.total && r.media.total === sum(r.participants.map(p => p.media.total))
      && r.text.words === sum(r.participants.map(p => p.text.words)) && r.text.characters === sum(r.participants.map(p => p.text.characters)) && r.emoji.occurrences === sum(r.participants.map(p => p.emoji.occurrences))
      && r.links.messages <= r.links.occurrences && r.links.unique <= r.links.occurrences && r.links.messages <= r.overview.totalMessages && r.links.occurrences === sum(r.participants.map(p => p.links.occurrences))
      && sum(r.dynamics.sessions.map(s => s.messages)) === r.dynamics.eligibleMessages && r.dynamics.sessions.every(s => s.messages === sum(Object.values(s.participantMessages)) && Object.keys(s.participantMessages).every(id => ids.has(id as ParticipantId)))
      && r.dynamics.turnGaps.samples === sum(r.participants.map(p => p.dynamics.turnGaps.samples)) && r.awards.every(a => a.recipients.length > 0 && a.recipients.every(id => ids.has(id)))
  } catch { return false }
}
