import type { ConversationId, ConversationType, LocalDateTime, MediaType, MessageId, ParticipantId } from '../chat/types'

export type Metric<T> = { readonly status: 'available'; readonly value: T } | { readonly status: 'unavailable'; readonly reason: 'no-data' | 'zero-denominator' | 'no-valid-timestamps' | 'minute-precision' | 'reference-outside-export' }
export interface Frequency { readonly value: string; readonly count: number }
export interface Leaders<T> { readonly value: number; readonly winners: readonly T[] }
export interface MessageReference { readonly messageId: MessageId; readonly participantId?: ParticipantId; readonly local: LocalDateTime | null }
export interface Highlight { readonly value: number; readonly ties: number; readonly examples: readonly string[] }
export interface TextStatistics {
  readonly messages: number; readonly words: number; readonly characters: number
  readonly averageWords: Metric<number>; readonly averageCharacters: Metric<number>; readonly vocabularySize: number
  readonly wordFrequency: readonly Frequency[]; readonly bigrams: readonly Frequency[]; readonly trigrams: readonly Frequency[]
  readonly expressions: readonly Frequency[]; readonly questionMarks: number; readonly exclamationMarks: number
  readonly longestMessages: Highlight | null
}
export interface EmojiStatistics { readonly occurrences: number; readonly unique: number; readonly messages: number; readonly ranking: readonly Frequency[]; readonly daily: readonly Frequency[] }
export interface MediaStatistics { readonly total: number; readonly byType: Readonly<Record<MediaType, number>>; readonly daily: readonly Frequency[] }
export interface LinkStatistics { readonly messages: number; readonly occurrences: number; readonly unique: number; readonly domains: readonly Frequency[]; readonly urls: readonly Frequency[] }
export interface DailyActivity { readonly date: string; readonly count: number; readonly first: MessageReference; readonly last: MessageReference }
export interface TemporalStatistics {
  readonly eligibleMessages: number; readonly excludedMessages: number
  readonly hourly: readonly number[]; readonly weekdays: readonly number[]; readonly heatmap: readonly (readonly number[])[]
  readonly daily: readonly DailyActivity[]; readonly weekly: readonly Frequency[]; readonly monthly: readonly Frequency[]; readonly yearly: readonly Frequency[]
  readonly peakHours: Leaders<number> | null; readonly peakWeekdays: Leaders<number> | null
  readonly busiestDays: Leaders<string> | null; readonly busiestWeeks: Leaders<string> | null; readonly busiestMonths: Leaders<string> | null
  readonly trends: readonly { readonly date: string; readonly count: number; readonly delta: number | null; readonly percentChange: number | null }[]
  readonly longestInactivity: { readonly milliseconds: Metric<number>; readonly from: MessageReference; readonly to: MessageReference } | null
}
export interface GapStatistics {
  readonly samples: number; readonly meanMs: Metric<number>; readonly medianMs: Metric<number>; readonly p90Ms: Metric<number>; readonly p95Ms: Metric<number>
  readonly minimumMs: Metric<number>; readonly maximumMs: Metric<number>
  readonly histogram: readonly { readonly fromMs: number; readonly toMs: number | null; readonly count: number }[]
}
export interface CountDistribution { readonly samples: number; readonly mean: Metric<number>; readonly median: Metric<number>; readonly minimum: Metric<number>; readonly maximum: Metric<number> }
export interface SessionStatistics {
  readonly id: string; readonly messages: number; readonly first: MessageReference; readonly last: MessageReference
  readonly durationMs: Metric<number>; readonly leftCensored: boolean; readonly rightCensored: boolean
  readonly initiator: ParticipantId | null; readonly participantMessages: Readonly<Record<string, number>>
}
export interface RunStatistics { readonly runs: number; readonly multiMessageRuns: number; readonly extraMessages: number; readonly longest: Highlight | null }
export interface ParticipantDynamics { readonly sessionInitiations: number; readonly sessionParticipations: number; readonly turnGaps: GapStatistics; readonly consecutive: RunStatistics }
export interface DynamicsStatistics {
  readonly eligibleMessages: number; readonly sessions: readonly SessionStatistics[]; readonly turns: number
  readonly turnGaps: GapStatistics; readonly sessionDurations: GapStatistics; readonly messagesPerSession: CountDistribution
  readonly uncertaintyBoundaries: number; readonly impreciseGapsExcluded: number
  readonly consecutive: RunStatistics
}
export interface StreakStatistics {
  readonly referenceDate: string | null; readonly current: Metric<number>; readonly longestDays: number
  readonly longestRanges: readonly { readonly start: string; readonly end: string }[]
  readonly longestInactiveDays: Metric<number>
}
export interface ParticipantStatistics {
  readonly participantId: ParticipantId; readonly messages: number; readonly contributionPercent: Metric<number>
  readonly deleted: number; readonly empty: number; readonly activity: TemporalStatistics
  readonly text: TextStatistics; readonly emoji: EmojiStatistics; readonly media: MediaStatistics; readonly links: LinkStatistics
  readonly dynamics: ParticipantDynamics; readonly streaks: StreakStatistics; readonly activityRank: number | null
}
export interface OverviewStatistics {
  readonly records: number; readonly totalMessages: number; readonly participantCount: number; readonly authorsWithMessages: number
  readonly firstRecorded: MessageReference | null; readonly lastRecorded: MessageReference | null
  readonly firstActivity: MessageReference | null; readonly lastActivity: MessageReference | null
  readonly observedDurationMs: Metric<number>; readonly calendarDays: Metric<number>; readonly activeDays: number; readonly inactiveDays: Metric<number>
  readonly averageMessagesPerCalendarDay: Metric<number>; readonly averageMessagesPerActiveDay: Metric<number>
  readonly totalWords: number; readonly totalCharacters: number; readonly averageMessageLength: Metric<number>
  readonly mediaMessages: number; readonly deletedMessages: number; readonly emptyMessages: number
  readonly systemEvents: number; readonly unknownRecords: number
  readonly historyCoverage: 'unknown' | 'user-reported-partial'
}
export const AWARD_IDS = ['certified-yapper', 'essay-writer', 'night-owl', 'early-bird', 'conversation-starter', 'emoji-merchant', 'media-dealer', 'link-dealer', 'double-texter', 'rapid-responder', 'streak-champion'] as const
export type AwardId = typeof AWARD_IDS[number]
export interface Award {
  readonly id: AwardId; readonly title: string; readonly recipients: readonly ParticipantId[]
  readonly metric: { readonly key: string; readonly value: number; readonly direction: 'max' | 'min' }
  readonly explanation: string; readonly eligibility: string
}
export interface AwardOptions {
  readonly minMessages: number; readonly minTextMessages: number; readonly minEvents: number; readonly minGapSamples: number; readonly minActiveDays: number
  readonly nightHours: readonly number[]; readonly earlyHours: readonly number[]; readonly disabled: readonly AwardId[]
}
export interface AnalyticsOptions {
  readonly referenceDate: string | 'last-recorded-day'; readonly sessionInactivityThresholdMs: number; readonly weekStartsOn: 0 | 1
  readonly stopwords: readonly string[]; readonly caseNormalization: 'lower' | 'preserve'; readonly includeNumbers: boolean
  readonly topN: number; readonly maxDistinctTerms: number; readonly maxCalendarDays: number
  readonly awards: AwardOptions
}
export type AnalyticsInputOptions = Partial<Omit<AnalyticsOptions, 'awards'>> & { readonly awards?: Partial<AwardOptions> }
export const ANALYTICS_MESSAGES = {
  INVALID_INPUT: 'The conversation or analytics options are invalid.',
  PARTIAL_IMPORT: 'Confirm or complete the import before calculating analytics.',
  INVALID_TIMESTAMP: 'Records without valid resolved local timestamps are excluded from activity metrics.',
  UNKNOWN_RECORDS: 'Unknown records are preserved and excluded from authored-message totals.',
  UNASSIGNED_LINES: 'Unassigned source fragments limit coverage and interrupt conversational dynamics.',
  UNKNOWN_TIMEZONE: 'Durations and gaps use recorded local wall time; the source timezone is unknown.',
  HISTORY_COVERAGE: 'Statistics describe an observed export window, not complete original chat history.',
  BACKWARD_TIME: 'Backward or overlapping-precision timestamps interrupt conversational dynamics.',
  IMPRECISE_GAPS: 'Minute-precision or uncertain intervals are excluded from point turn-gap estimates.',
  INVALID_URL: 'Invalid URL candidates were excluded from URL statistics.',
  REFERENCE_OUTSIDE_EXPORT: 'The streak reference date lies outside the observed activity window.',
  RESOURCE_LIMIT: 'Analytics exceed a configured resource limit.',
  INVARIANT_VIOLATION: 'Analytics failed internal reconciliation checks.',
} as const
export type AnalyticsCode = keyof typeof ANALYTICS_MESSAGES
export interface AnalyticsDiagnostic { readonly code: AnalyticsCode; readonly severity: 'warning' | 'fatal'; readonly message: string; readonly occurrences: number }
export interface WrappedStatistics {
  readonly overview: OverviewStatistics
  readonly timeline: { readonly first: string | null; readonly last: string | null; readonly activeDays: number }
  readonly contributions: readonly { readonly participantId: ParticipantId; readonly messages: number; readonly percent: Metric<number> }[]
  readonly peakHours: Leaders<number> | null; readonly busiestDays: Leaders<string> | null
  readonly topWords: readonly Frequency[]; readonly topEmojis: readonly Frequency[]
  readonly media: MediaStatistics; readonly links: LinkStatistics; readonly streaks: StreakStatistics
  readonly records: AnalyticsRecords; readonly dynamics: { readonly sessions: number; readonly turns: number; readonly gaps: GapStatistics }
  readonly awards: readonly Award[]
}
export interface AnalyticsRecords {
  readonly mostMessagesInADay: Leaders<string> | null; readonly mostActiveHour: Leaders<number> | null
  readonly longestMessage: Highlight | null; readonly longestConsecutiveRun: Highlight | null
  readonly highestSessionParticipation: Highlight | null
}
export interface AnalyticsReport {
  readonly version: '1.0'; readonly conversationId: ConversationId; readonly conversationType: ConversationType; readonly options: AnalyticsOptions
  readonly overview: OverviewStatistics; readonly participants: readonly ParticipantStatistics[]; readonly temporal: TemporalStatistics
  readonly text: TextStatistics; readonly emoji: EmojiStatistics; readonly media: MediaStatistics; readonly links: LinkStatistics
  readonly dynamics: DynamicsStatistics; readonly streaks: StreakStatistics; readonly records: AnalyticsRecords
  readonly awards: readonly Award[]; readonly wrapped: WrappedStatistics; readonly diagnostics: readonly AnalyticsDiagnostic[]
}
export type AnalyticsResult = { readonly status: 'success'; readonly report: AnalyticsReport } | { readonly status: 'failure'; readonly diagnostics: readonly AnalyticsDiagnostic[] }
