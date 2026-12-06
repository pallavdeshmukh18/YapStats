import { describe, expect, it } from 'vitest'
import { analyzeConversation, validateAnalyticsReport } from '../engine'
import { availableText } from '../common'
import { extractUrls, graphemeCount } from '../modules/content'
import { gapStatistics } from '../modules/dynamics'
import { chat, clone, record, report } from './helpers'
import type { Conversation, Message } from '../../chat/types'

const base = () => chat([
  record(17, '1:00:00', 'Aster', 'Hello dost! Hello dost! 👩🏽‍💻 🇮🇳 1️⃣'),
  record(17, '1:00:10', 'Aster', 'https://example.com/a https://EXAMPLE.com/a'),
  record(17, '1:00:30', 'Birch', 'Hello दोस्त?'),
  record(17, '7:00:30', 'Birch', 'image omitted'),
  record(19, '8:00:00', 'Aster', 'Synthetic final.'),
])
describe('overview, per participant, text, emoji, links, temporal and Wrapped', () => {
  it('matches manually calculated totals, ties and distributions', () => {
    const r = report(base())
    expect(r.overview).toMatchObject({ records: 5, totalMessages: 5, participantCount: 2, activeDays: 2, inactiveDays: { value: 1 }, calendarDays: { value: 3 }, totalWords: 8, mediaMessages: 1 })
    expect(r.participants.map(p => [p.messages, p.contributionPercent, p.activityRank])).toEqual([[3, { status: 'available', value: 60 }, 1], [2, { status: 'available', value: 40 }, 2]])
    expect(r.links).toMatchObject({ messages: 1, occurrences: 2, unique: 1, domains: [{ value: 'example.com', count: 2 }] })
    expect(r.media.byType.image).toBe(1)
    expect(r.emoji).toMatchObject({ occurrences: 3, unique: 3, messages: 1 })
    expect(r.text.wordFrequency).toContainEqual({ value: 'hello', count: 3 })
    expect(r.text.bigrams).toContainEqual({ value: 'hello dost', count: 2 })
    expect(r.text.questionMarks).toBe(1); expect(r.text.exclamationMarks).toBe(2)
    expect(r.temporal.hourly[1]).toBe(3); expect(r.temporal.heatmap.flat().reduce((a, b) => a + b)).toBe(5)
    expect(r.temporal.trends.map(d => d.count)).toEqual([4, 0, 1])
    expect(r.temporal.trends[2].percentChange).toBeNull()
    expect(r.wrapped.overview).toBe(r.overview); expect(r.wrapped.records).toBe(r.records)
    expect(validateAnalyticsReport(r)).toBe(true)
  })
  it('filters configurable Hinglish stopwords without joining across omitted words', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'Yaar tum kaise ho? yaar tum kaise ho!')]), { stopwords: ['yaar', 'tum'] })
    expect(r.text.words).toBe(8); expect(r.text.wordFrequency.map(w => w.value)).toEqual(['ho', 'kaise'])
    expect(r.text.bigrams).toEqual([{ value: 'kaise ho', count: 2 }]); expect(r.text.trigrams).toEqual([])
  })
  it('counts repeated expressions, NFC, case controls and numeric options', () => {
    const c = chat([record(17, '1:00:00', 'Aster', 'CAFÉ 123'), record(17, '1:01:00', 'Birch', 'cafe\u0301 123')])
    expect(report(c).text.expressions).toEqual([{ value: 'café 123', count: 2 }])
    expect(report(c).text.words).toBe(2); expect(report(c, { includeNumbers: true }).text.words).toBe(4)
    expect(report(c, { caseNormalization: 'preserve' }).text.vocabularySize).toBe(2)
  })
  it('counts grapheme clusters and exact emoji variants', () => {
    expect(graphemeCount('👩🏽‍💻🇮🇳1️⃣a\u0301')).toBe(4)
    const r = report(chat([record(17, '1:00:00', 'Aster', '👍 👍🏽 👍🏽 ❤️ 👨‍👩‍👧‍👦 🇺🇸')]))
    expect(r.emoji).toMatchObject({ occurrences: 6, unique: 5, messages: 1 })
    expect(r.emoji.ranking[0]).toEqual({ value: '👍🏽', count: 2 })
  })
  it('normalizes valid URLs without erasing queries, paths, or URL multiplicity', () => {
    expect(extractUrls('See (https://EXAMPLE.com/a?q=1). www.example.com https://x.test/a_(b) https://user:pass@x.test')).toEqual(['https://example.com/a?q=1', 'https://www.example.com/', 'https://x.test/a_(b)'])
    const r = report(chat([record(17, '1:00:00', 'Aster', 'https:// https://example.com/?x=?')]))
    expect(r.links.occurrences).toBe(1); expect(r.text.questionMarks).toBe(0)
    expect(r.diagnostics.some(d => d.code === 'INVALID_URL')).toBe(true)
  })
  it('excludes unavailable contents and metadata but keeps authored counts', () => {
    const c = chat([record(17, '1:00:00', 'Aster', 'image omitted'), record(17, '1:01:00', 'Birch', 'This message was deleted.'), record(17, '1:02:00', 'Aster', ''), '[17/02/26, 1:03:00\u202fAM] Missed voice call, Click to call back'])
    const r = report(c)
    expect(r.overview).toMatchObject({ totalMessages: 3, deletedMessages: 1, emptyMessages: 1, systemEvents: 1, totalWords: 0 })
    expect(r.text.averageCharacters.status).toBe('unavailable'); expect(availableText(c.messages[0] as Extract<Message, { category: 'participant-message' }>)).toBe('')
  })
  it('supports empty and single-message conversations without fake zero metrics', () => {
    const c = base(), r = report(clone(c, []))
    expect(r.overview.totalMessages).toBe(0); expect(r.overview.averageMessageLength.status).toBe('unavailable')
    expect(r.temporal.peakHours).toBeNull(); expect(r.awards).toEqual([]); expect(r.dynamics.sessions).toEqual([])
    const single = report(chat([record(17, '1:00:00', 'Aster', 'hello')]))
    expect(single.overview.observedDurationMs).toEqual({ status: 'available', value: 0 }); expect(single.dynamics.turnGaps.samples).toBe(0)
  })
  it('preserves duplicate-looking records and tied activity ranks', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'same'), record(17, '1:00:00', 'Aster', 'same'), record(17, '1:00:00', 'Birch', 'same'), record(17, '1:00:00', 'Birch', 'same')]))
    expect(r.overview.totalMessages).toBe(4); expect(r.participants.map(p => p.activityRank)).toEqual([1, 1]); expect(r.records.longestMessage?.ties).toBe(4)
  })
  it('reports longest within-day inactivity and calendar bucket boundaries', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'a'), record(17, '5:00:00', 'Birch', 'b')]))
    expect(r.temporal.longestInactivity?.milliseconds).toEqual({ status: 'available', value: 14400000 })
    expect(r.temporal.weekly).toEqual([{ value: '2026-02-16', count: 2 }])
    expect(r.temporal.monthly).toEqual([{ value: '2026-02', count: 2 }]); expect(r.temporal.yearly[0].value).toBe('2026')
  })
})
describe('sessions, precision, turns, streaks and validation', () => {
  it('excludes threshold-equality cross-session gaps and initial initiations', () => {
    const r = report(base())
    expect(r.dynamics.sessions.map(s => s.messages)).toEqual([3, 1, 1])
    expect(r.dynamics.sessions.map(s => s.leftCensored)).toEqual([true, false, false])
    expect(r.dynamics.turns).toBe(4); expect(r.dynamics.turnGaps).toMatchObject({ samples: 1, medianMs: { value: 20000 }, meanMs: { value: 20000 } })
    expect(r.dynamics.consecutive).toMatchObject({ runs: 4, multiMessageRuns: 1, extraMessages: 1, longest: { value: 2 } })
    expect(r.participants.map(p => p.dynamics.sessionInitiations)).toEqual([1, 1])
    expect(r.dynamics.messagesPerSession.mean).toEqual({ status: 'available', value: 5 / 3 })
  })
  it('computes percentiles and half-open histogram bins including true zero', () => {
    const g = gapStatistics([0, 1000, 2000, 3000])
    expect(g.medianMs).toEqual({ status: 'available', value: 1500 }); expect(g.p90Ms).toEqual({ status: 'available', value: 3000 })
    expect(g.histogram[0].count).toBe(1); expect(g.histogram[1].count).toBe(3)
  })
  it('uses chronological activity but interrupts source-ordered dynamics on backward time', () => {
    const r = report(chat([record(18, '1:00:00', 'Aster', 'a'), record(17, '1:00:00', 'Birch', 'b')]))
    expect(r.overview.firstRecorded?.local?.date.day).toBe(18); expect(r.overview.firstActivity?.local?.date.day).toBe(17)
    expect(r.dynamics.sessions).toHaveLength(2); expect(r.dynamics.turnGaps.samples).toBe(0); expect(r.dynamics.sessions.every(s => s.initiator === null)).toBe(true)
  })
  it('handles invalid and ambiguous timestamps without excluding authored envelopes', () => {
    const c = base()
    for (const timestamp of [{ status: 'invalid', originalText: 'bad' }, { status: 'ambiguous', originalText: 'date', reason: 'date-convention', candidates: [c.messages[0].timestamp.status === 'valid' ? c.messages[0].timestamp.local : null] }]) {
      const changed = clone(c, c.messages.map((m, i) => i === 1 ? { ...m, timestamp } as Message : m))
      const r = report(changed); expect(r.overview.totalMessages).toBe(5); expect(r.temporal.excludedMessages).toBe(1); expect(r.dynamics.turnGaps.samples).toBe(0)
    }
  })
  it('does not fabricate seconds for minute timestamps or threshold uncertainty', () => {
    const c = chat([record(17, '1:00:00', 'Aster', 'a'), record(17, '1:01:00', 'Birch', 'b')])
    const messages = c.messages.map(m => m.timestamp.status === 'valid' ? { ...m, timestamp: { ...m.timestamp, local: { ...m.timestamp.local, time: { hour: m.timestamp.local.time.hour, minute: m.timestamp.local.time.minute, precision: 'minute' as const } } } } : m)
    const r = report(clone(c, messages)); expect(r.dynamics.impreciseGapsExcluded).toBe(1); expect(r.dynamics.turnGaps.samples).toBe(0); expect(r.overview.observedDurationMs.status).toBe('unavailable')
    expect(report(clone(c, messages), { sessionInactivityThresholdMs: 60000 }).dynamics.sessions).toHaveLength(2)
  })
  it('uses explicit streak reference and includes participant edge inactivity', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'a'), record(18, '1:00:00', 'Aster', 'b'), record(20, '1:00:00', 'Birch', 'c')]))
    expect(r.streaks.longestDays).toBe(2); expect(r.streaks.current).toEqual({ status: 'available', value: 1 })
    expect(r.participants[0].streaks.current).toEqual({ status: 'available', value: 0 }); expect(r.participants[0].streaks.longestInactiveDays).toEqual({ status: 'available', value: 2 })
    expect(report(base(), { referenceDate: '2026-02-18' }).streaks.current).toEqual({ status: 'available', value: 0 })
    expect(report(base(), { referenceDate: '2026-02-20' }).streaks.current.status).toBe('unavailable')
  })
  it('rejects partial conversations and unsafe resource/options/runtime inputs', () => {
    expect(analyzeConversation({ ...base(), processing: { status: 'partial', reason: 'requires-confirmation' } }).status).toBe('failure')
    for (const options of [{ topN: 0 }, { referenceDate: '2026-02-30' }, { maxDistinctTerms: 1 }, { maxCalendarDays: 1 }]) expect(analyzeConversation(base(), options).status).toBe('failure')
    expect(analyzeConversation(null as unknown as Conversation).status).toBe('failure')
    expect(analyzeConversation({ ...base(), participants: [] }).status).toBe('failure')
  })
  it('does not mutate frozen parser records or report private content in diagnostics', () => {
    const c = base(), before = JSON.stringify(c); report(c); expect(JSON.stringify(c)).toBe(before)
    expect(JSON.stringify(report(c).diagnostics)).not.toContain('Aster')
    expect(report({ ...c, type: { ...c.type, confirmation: null } }).conversationType).toBe('unknown')
    const r = report(c); expect(validateAnalyticsReport({ ...r, overview: { ...r.overview, totalMessages: 999 } })).toBe(false)
  })
})
