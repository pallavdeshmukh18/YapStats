import { CONVERSATION_TYPES } from '../constants/message.constants'
import { DATE_CONVENTIONS, SOURCE_FORMAT_IDS, TIME_CONVENTIONS } from '../constants/parser.constants'
import type { ConversationId, FatalDiagnostic, ParserOptions } from '../types'

export interface ParseSourceContext {
  /** Optional source evidence; never inferred from content. Empty filename means unprovided. */
  readonly filename?: string
  readonly fileSizeBytes?: number
  readonly encoding?: 'utf-8'
  /** Supply this to retain the same local import identity across confirmation retries. */
  readonly conversationId?: ConversationId
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateOptions(value: unknown, source: unknown): FatalDiagnostic['code'] | null {
  if (!object(value) || !object(source)) return 'INVALID_INPUT'
  if (typeof value.dateConvention !== 'string' || !['auto', ...DATE_CONVENTIONS].includes(value.dateConvention)
    || typeof value.timeConvention !== 'string' || !['auto', ...TIME_CONVENTIONS].includes(value.timeConvention)
    || typeof value.format !== 'string') return 'INVALID_INPUT'
  if ((value.format !== 'auto' && !Object.values(SOURCE_FORMAT_IDS).includes(value.format as typeof SOURCE_FORMAT_IDS[keyof typeof SOURCE_FORMAT_IDS]))
    || value.dateConvention === 'YMD') return 'UNSUPPORTED_FORMAT'
  const year = value.twoDigitYear
  if (!object(year) || !['require-confirmation', 'confirmed-century'].includes(String(year.mode))) return 'INVALID_INPUT'
  if (year.mode === 'confirmed-century' && (typeof year.century !== 'number'
    || !Number.isInteger(year.century) || year.century < 0 || year.century > 9900 || year.century % 100 !== 0)) return 'INVALID_INPUT'
  const type = value.conversationType
  if (!object(type) || !['unconfirmed', 'confirmed'].includes(String(type.mode))) return 'INVALID_INPUT'
  if (type.mode === 'confirmed' && !CONVERSATION_TYPES.includes(type.value as typeof CONVERSATION_TYPES[number])) return 'INVALID_INPUT'
  const zone = value.timezone
  if (!object(zone) || !['unspecified', 'selected'].includes(String(zone.mode))) return 'INVALID_INPUT'
  if (zone.mode === 'selected') {
    const selected = zone.value
    if (!object(selected) || !['explicit-source', 'user-confirmed'].includes(String(selected.evidence))) return 'INVALID_TIMEZONE'
    if (selected.kind === 'fixed-offset') {
      if (typeof selected.offsetMinutes !== 'number' || !Number.isInteger(selected.offsetMinutes)
        || Math.abs(selected.offsetMinutes) >= 24 * 60) return 'INVALID_TIMEZONE'
    } else if (selected.kind === 'iana' && typeof selected.name === 'string' && selected.name.length > 0) {
      // Intl is a standard ECMAScript API, also available in Node; no browser/device zone is consulted.
      try { new Intl.DateTimeFormat('en', { timeZone: selected.name }) } catch { return 'INVALID_TIMEZONE' }
    } else return 'INVALID_TIMEZONE'
  }
  if (source.filename !== undefined && typeof source.filename !== 'string') return 'INVALID_INPUT'
  if (source.fileSizeBytes !== undefined && (typeof source.fileSizeBytes !== 'number'
    || !Number.isSafeInteger(source.fileSizeBytes) || source.fileSizeBytes < 0)) return 'INVALID_INPUT'
  if (source.encoding !== undefined && source.encoding !== 'utf-8') return 'UNSUPPORTED_ENCODING'
  if (source.conversationId !== undefined && (typeof source.conversationId !== 'string'
    || (!/^conversation:\S+$/u.test(source.conversationId) || Array.from(source.conversationId).some(character => character.charCodeAt(0) < 32)))) return 'INVALID_INPUT'
  return null
}

/** Copy option evidence so freezing a parse result cannot freeze caller-owned objects. */
export function selectedTimezone(options: ParserOptions) {
  return options.timezone.mode === 'selected' ? { ...options.timezone.value } : { kind: 'unknown' as const }
}
