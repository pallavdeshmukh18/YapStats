import type {
  DateConvention, LocalDateTime, MessageTimestamp, ParserOptions,
  TimeContext,
} from '../types'
import { isValidDate, localSeconds } from './calendar'
import type { DraftRecord, Header } from './internal.types'
import { selectedTimezone } from './options'

type SupportedDateConvention = Extract<DateConvention, 'DMY' | 'MDY'>
export interface DateResolution {
  readonly conventions: readonly SupportedDateConvention[]
  readonly needsCentury: boolean
  readonly yearToConfirm: number | null
}

function clockValid(header: Header): boolean {
  return (header.meridiem ? header.hour >= 1 && header.hour <= 12 : header.hour >= 0 && header.hour <= 23)
    && header.minute <= 59 && (header.seconds === null || header.seconds <= 59)
}

export function candidate(header: Header, order: SupportedDateConvention, century: number): LocalDateTime | null {
  const year = header.yearDigits === 4 ? header.year : century + header.year
  const month = order === 'DMY' ? header.second : header.first
  const day = order === 'DMY' ? header.first : header.second
  if (!clockValid(header) || !isValidDate(year, month, day)) return null
  return {
    date: { year, month, day },
    time: { hour: header.meridiem ? header.hour % 12 + (header.meridiem === 'PM' ? 12 : 0) : header.hour, minute: header.minute,
      ...(header.seconds === null ? { precision: 'minute' as const } : { second: header.seconds, precision: 'second' as const }) },
  }
}

export function resolveDates(records: readonly DraftRecord[], options: ParserOptions): DateResolution {
  let dmyOnly = false
  let mdyOnly = false
  let possible = false
  let yearToConfirm: number | null = null
  // A leap century is used ONLY to test calendar possibility without a confirmed century.
  // It is never stored in a timestamp or returned as a candidate year.
  const century = options.twoDigitYear.mode === 'confirmed-century' ? options.twoDigitYear.century : 2000
  for (const record of records) {
    if (!record.header) continue
    const dmy = candidate(record.header, 'DMY', century)
    const mdy = candidate(record.header, 'MDY', century)
    if (dmy || mdy) { possible = true; if (record.header.yearDigits === 2) yearToConfirm ??= record.header.year }
    if (dmy && !mdy) dmyOnly = true
    if (mdy && !dmy) mdyOnly = true
  }
  const override = options.dateConvention === 'DMY' || options.dateConvention === 'MDY' ? options.dateConvention : null
  const conventions: readonly SupportedDateConvention[] = override ? [override]
    : dmyOnly && !mdyOnly ? ['DMY'] : mdyOnly && !dmyOnly ? ['MDY'] : possible ? ['DMY', 'MDY'] : []
  return { conventions, needsCentury: yearToConfirm !== null && options.twoDigitYear.mode === 'require-confirmation', yearToConfirm }
}

function context(local: LocalDateTime, options: ParserOptions): TimeContext {
  const timezone = selectedTimezone(options)
  if (timezone.kind === 'unknown') return { status: 'unknown' }
  if (timezone.kind === 'iana') return { status: 'known', timezone, instant: { status: 'unresolved', reason: 'not-converted' } }
  return {
    status: 'known', timezone,
    instant: {
      status: 'resolved', utcOffsetMinutes: timezone.offsetMinutes,
      value: local.time.precision === 'second'
        ? { precision: 'second', epochMilliseconds: (localSeconds(local) - timezone.offsetMinutes * 60) * 1000 }
        : { precision: 'minute', startEpochMilliseconds: (localSeconds(local) - timezone.offsetMinutes * 60) * 1000, endEpochMillisecondsExclusive: (localSeconds(local) - timezone.offsetMinutes * 60) * 1000 + 60000 },
    },
  }
}

export function parseTimestamp(header: Header | null, dates: DateResolution, options: ParserOptions): MessageTimestamp {
  if (!header) return { status: 'missing' }
  if (header.yearDigits === 2 && options.twoDigitYear.mode !== 'confirmed-century') return { status: 'invalid', originalText: header.originalText }
  const century = options.twoDigitYear.mode === 'confirmed-century' ? options.twoDigitYear.century : 0
  const locals = dates.conventions.flatMap(order => {
    const local = candidate(header, order, century)
    return local ? [local] : []
  })
  if (!locals.length) return { status: 'invalid', originalText: header.originalText }
  if (dates.conventions.length > 1) return {
    status: 'ambiguous', originalText: header.originalText, reason: 'date-convention',
    candidates: [locals[0], ...locals.slice(1)],
  }
  return { status: 'valid', originalText: header.originalText, local: locals[0], context: context(locals[0], options) }
}
