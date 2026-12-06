import type { LocalDateTime, Message, ParticipantMessage } from '../chat/types'
import { isValidDate, localSeconds } from '../chat/parser/calendar'
import { ANALYTICS_MESSAGES } from './types'
import type { AnalyticsCode, AnalyticsDiagnostic, Frequency, Highlight, Leaders, MessageReference, Metric } from './types'

export const available = <T>(value: T): Metric<T> => ({ status: 'available', value })
export const unavailable = <T>(reason: Extract<Metric<T>, { status: 'unavailable' }>['reason'] = 'no-data'): Metric<T> => ({ status: 'unavailable', reason })
export const ratio = (a: number, b: number): Metric<number> => b ? available(a / b) : unavailable('zero-denominator')
export class AnalyticsFailure extends Error {
  readonly code: AnalyticsCode
  constructor(code: AnalyticsCode) { super(ANALYTICS_MESSAGES[code]); this.code = code }
}
export class Diagnostics {
  private counts = new Map<AnalyticsCode, number>()
  add(code: AnalyticsCode, count = 1) { if (count) this.counts.set(code, (this.counts.get(code) ?? 0) + count) }
  finish(): AnalyticsDiagnostic[] { return [...this.counts].map(([code, occurrences]) => ({ code, occurrences, severity: 'warning', message: ANALYTICS_MESSAGES[code] })) }
}
export function increment(map: Map<string, number>, key: string, limit = Number.MAX_SAFE_INTEGER) {
  if (!map.has(key) && map.size >= limit) throw new AnalyticsFailure('RESOURCE_LIMIT')
  map.set(key, (map.get(key) ?? 0) + 1)
}
export function frequencies(map: ReadonlyMap<string, number>, topN = Number.MAX_SAFE_INTEGER, minimum = 1): Frequency[] {
  return [...map].filter(([, count]) => count >= minimum).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, topN).map(([value, count]) => ({ value, count }))
}
export function leaders<T>(items: readonly { key: T; value: number }[]): Leaders<T> | null {
  let max = 0; const winners: T[] = []
  for (const item of items) { if (item.value > max) { max = item.value; winners.length = 0 }; if (item.value === max && max > 0) winners.push(item.key) }
  return max ? { value: max, winners } : null
}
export function updateHighlight(current: Highlight | null, value: number, example: string, limit: number): Highlight {
  if (!current || value > current.value) return { value, ties: 1, examples: [example] }
  if (value < current.value) return current
  return { value, ties: current.ties + 1, examples: current.examples.length < limit ? [...current.examples, example] : current.examples }
}
export function reference(message: Message): MessageReference { return { messageId: message.id, ...(message.participantId ? { participantId: message.participantId } : {}), local: message.timestamp.status === 'valid' ? message.timestamp.local : null } }
export function validLocal(local: LocalDateTime): boolean {
  return isValidDate(local.date.year, local.date.month, local.date.day) && Number.isInteger(local.time.hour) && local.time.hour >= 0 && local.time.hour < 24
    && Number.isInteger(local.time.minute) && local.time.minute >= 0 && local.time.minute < 60
    && (local.time.precision === 'minute' ? !('second' in local.time) : local.time.precision === 'second' && Number.isInteger(local.time.second) && local.time.second >= 0 && local.time.second < 60)
}
export const dayNumber = (local: LocalDateTime) => Math.floor(localSeconds(local) / 86400)
export const dateKey = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10)
export function parseDateKey(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value)
  if (!m || !isValidDate(Number(m[1]), Number(m[2]), Number(m[3]))) return null
  return dayNumber({ date: { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }, time: { hour: 0, minute: 0, precision: 'minute' } })
}
export const weekday = (day: number) => ((day + 4) % 7 + 7) % 7
export function availableText(message: ParticipantMessage): string {
  if (!['text', 'media', 'other'].includes(message.payload.kind)) return ''
  const chunks: string[] = []; let at = 0
  for (const exclusion of message.content.exclusions) { chunks.push(message.content.text.slice(at, exclusion.span.start)); at = exclusion.span.end }
  chunks.push(message.content.text.slice(at))
  return chunks.join('').replace(/[\u200e\u2068\u2069]/gu, '').trim()
}
