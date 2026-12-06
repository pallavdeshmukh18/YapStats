import type { ParticipantId } from '../chat/types'
import type { AnalyticsReport } from './types'
import { validateAnalyticsReport } from './engine'

export interface FeatureOptions {
  summary: { length?: 'short' | 'standard' }
  participants: { focus?: 'activity' | 'sharing' | 'balanced' }
  awards: { count?: number }
  roast: { intensity?: 'gentle' | 'playful'; format?: 'brief' | 'report' }
  lore: { maxThemes?: number }
  wrapped: { maxSlides?: number; style?: 'warm' | 'playful' }
}
export type AIFeature = keyof FeatureOptions
export interface AIConsent { readonly aiProcessing: boolean; readonly shareExcerpts: boolean }
export interface AIExcerpt { readonly participantId: ParticipantId; readonly text: string }
export interface AIRequest<F extends AIFeature = AIFeature> {
  readonly version: '1.0'; readonly consent: { readonly aiProcessing: true; readonly shareExcerpts: boolean }
  readonly conversation: { readonly type: AnalyticsReport['conversationType']; readonly participants: readonly { readonly id: string }[]
    readonly statistics: { readonly totalMessages: number; readonly participantCounts: readonly { readonly participantId: string; readonly messageCount: number }[]; readonly activeDays?: number; readonly mediaMessages: number; readonly linkMessages: number }
    readonly excerpts: readonly { readonly id: string; readonly participantId: string; readonly text: string }[] }
  readonly options: FeatureOptions[F]
}
export type AIAdapterResult<F extends AIFeature = AIFeature> = { readonly status: 'ready'; readonly feature: F; readonly request: AIRequest<F>; readonly byteLength: number; readonly evidenceReferences: readonly string[]; readonly localParticipantMap: Readonly<Record<string, ParticipantId>> }
  | { readonly status: 'failure'; readonly code: 'CONSENT_REQUIRED' | 'EXCERPT_CONSENT_REQUIRED' | 'INVALID_REPORT' | 'INVALID_OPTIONS' | 'INVALID_EXCERPTS' | 'PAYLOAD_LIMIT' }
const defaults = { summary: { length: 'standard' }, participants: { focus: 'balanced' }, awards: { count: 3 }, roast: { intensity: 'gentle', format: 'brief' }, lore: { maxThemes: 3 }, wrapped: { maxSlides: 6, style: 'warm' } } as const
function validOptions(feature: AIFeature, options: Record<string, unknown>) {
  if (!Object.keys(options).every(key => Object.hasOwn(defaults[feature], key))) return false
  const integer = (key: string, max: number) => Number.isInteger(options[key]) && Number(options[key]) >= 1 && Number(options[key]) <= max
  switch (feature) {
    case 'summary': return ['short', 'standard'].includes(String(options.length))
    case 'participants': return ['activity', 'sharing', 'balanced'].includes(String(options.focus))
    case 'awards': return integer('count', 10)
    case 'roast': return ['gentle', 'playful'].includes(String(options.intensity)) && ['brief', 'report'].includes(String(options.format))
    case 'lore': return integer('maxThemes', 8)
    case 'wrapped': return integer('maxSlides', 10) && ['warm', 'playful'].includes(String(options.style))
  }
}
/** Builds a local request only. Never fetches, selects excerpts, or includes source labels. */
export function createAIPayload<F extends AIFeature>(report: AnalyticsReport, feature: F, consent: AIConsent, configuration: { readonly options?: FeatureOptions[F]; readonly excerpts?: readonly AIExcerpt[]; readonly maxBytes?: number } = {}): AIAdapterResult<F> {
  try {
    if (consent?.aiProcessing !== true) return { status: 'failure', code: 'CONSENT_REQUIRED' }
    if (typeof consent.shareExcerpts !== 'boolean') return { status: 'failure', code: 'INVALID_OPTIONS' }
    if (!Object.hasOwn(defaults, feature)) return { status: 'failure', code: 'INVALID_OPTIONS' }
    if (!validateAnalyticsReport(report) || report.participants.length < 1 || report.participants.length > 100 || (report.conversationType === 'personal' && report.participants.length > 2) || !['personal', 'group', 'unknown'].includes(report.conversationType)) return { status: 'failure', code: 'INVALID_REPORT' }
    const options = { ...defaults[feature], ...configuration.options }
    if (!validOptions(feature, options)) return { status: 'failure', code: 'INVALID_OPTIONS' }
    const excerpts = configuration.excerpts ?? []
    if (excerpts.length && !consent.shareExcerpts) return { status: 'failure', code: 'EXCERPT_CONSENT_REQUIRED' }
    const map = new Map(report.participants.map((p, i) => [p.participantId, `p${i + 1}`]))
    if (map.size !== report.participants.length || excerpts.length > 20 || excerpts.some(e => !map.has(e.participantId) || typeof e.text !== 'string' || !e.text.trim() || e.text.length > 1000)) return { status: 'failure', code: 'INVALID_EXCERPTS' }
    const statistics = { totalMessages: report.overview.totalMessages, participantCounts: report.participants.map(p => ({ participantId: map.get(p.participantId)!, messageCount: p.messages })), ...(report.temporal.excludedMessages === 0 ? { activeDays: report.overview.activeDays } : {}), mediaMessages: report.media.total, linkMessages: report.links.messages }
    if ([statistics.totalMessages, statistics.mediaMessages, statistics.linkMessages, ...statistics.participantCounts.map(p => p.messageCount)].some(n => !Number.isSafeInteger(n) || n < 0) || (statistics.activeDays !== undefined && (!Number.isSafeInteger(statistics.activeDays) || statistics.activeDays > statistics.totalMessages))) return { status: 'failure', code: 'INVALID_REPORT' }
    const request: AIRequest<F> = { version: '1.0', consent: { aiProcessing: true, shareExcerpts: consent.shareExcerpts }, conversation: { type: report.conversationType, participants: [...map.values()].map(id => ({ id })), statistics, excerpts: excerpts.map((e, i) => ({ id: `e${i + 1}`, participantId: map.get(e.participantId)!, text: e.text })) }, options }
    const byteLength = new TextEncoder().encode(JSON.stringify(request)).length, max = configuration.maxBytes ?? 65536
    if (!Number.isSafeInteger(max) || max < 1 || byteLength > max) return { status: 'failure', code: 'PAYLOAD_LIMIT' }
    return { status: 'ready', feature, request, byteLength, localParticipantMap: Object.fromEntries([...map].map(([local, anonymous]) => [anonymous, local])), evidenceReferences: ['stats.totalMessages', ...statistics.participantCounts.map(p => `stats.participantCounts.${p.participantId}`), ...(statistics.activeDays !== undefined ? ['stats.activeDays'] : []), 'stats.mediaMessages', 'stats.linkMessages', ...request.conversation.excerpts.map(e => `excerpts.${e.id}`)] }
  } catch { return { status: 'failure', code: 'INVALID_REPORT' } }
}
