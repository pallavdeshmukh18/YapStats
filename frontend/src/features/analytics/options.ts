import { DEFAULT_SESSION_INACTIVITY_THRESHOLD_MS } from '../chat/constants'
import type { AnalyticsInputOptions, AnalyticsOptions } from './types'
import { AWARD_IDS } from './types'

export const DEFAULT_ANALYTICS_OPTIONS: AnalyticsOptions = {
  referenceDate: 'last-recorded-day', sessionInactivityThresholdMs: DEFAULT_SESSION_INACTIVITY_THRESHOLD_MS,
  weekStartsOn: 1, stopwords: [], caseNormalization: 'lower', includeNumbers: false,
  topN: 50, maxDistinctTerms: 1000000, maxCalendarDays: 36600,
  awards: { minMessages: 20, minTextMessages: 10, minEvents: 3, minGapSamples: 5, minActiveDays: 3, nightHours: [0, 1, 2, 3, 4], earlyHours: [5, 6, 7, 8], disabled: [] },
}
export function resolveOptions(input: AnalyticsInputOptions): AnalyticsOptions | null {
  if (!input || typeof input !== 'object') return null
  const result = { ...DEFAULT_ANALYTICS_OPTIONS, ...input, awards: { ...DEFAULT_ANALYTICS_OPTIONS.awards, ...input.awards } }
  if (!Number.isFinite(result.sessionInactivityThresholdMs) || result.sessionInactivityThresholdMs <= 0
    || ![0, 1].includes(result.weekStartsOn) || !['lower', 'preserve'].includes(result.caseNormalization)
    || typeof result.includeNumbers !== 'boolean' || typeof result.referenceDate !== 'string'
    || !Array.isArray(result.stopwords) || result.stopwords.some(word => typeof word !== 'string')) return null
  for (const n of [result.topN, result.maxDistinctTerms, result.maxCalendarDays, result.awards.minMessages, result.awards.minTextMessages, result.awards.minEvents, result.awards.minGapSamples, result.awards.minActiveDays]) if (!Number.isSafeInteger(n) || n < 1) return null
  if (result.topN > 1000 || result.maxCalendarDays > 3652059) return null
  for (const hours of [result.awards.nightHours, result.awards.earlyHours]) if (!Array.isArray(hours) || hours.some(h => !Number.isInteger(h) || h < 0 || h > 23)) return null
  if (!Array.isArray(result.awards.disabled) || result.awards.disabled.some(id => !AWARD_IDS.includes(id))) return null
  return { ...result, stopwords: [...result.stopwords], awards: { ...result.awards, nightHours: [...result.awards.nightHours], earlyHours: [...result.awards.earlyHours], disabled: [...result.awards.disabled] } }
}
