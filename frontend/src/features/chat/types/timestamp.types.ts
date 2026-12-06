import type { TIMESTAMP_PRECISIONS } from '../constants/parser.constants'
import type { NonEmptyReadonlyArray } from './shared.types'

export type TimestampPrecision = typeof TIMESTAMP_PRECISIONS[number]

/** Validated Gregorian date; calendar constraints require runtime validation later. */
export interface LocalCalendarDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

export type LocalClockTime = {
  readonly hour: number
  readonly minute: number
} & (
  | { readonly precision: 'minute'; readonly second?: never }
  | { readonly precision: 'second'; readonly second: number }
)

export interface LocalDateTime {
  readonly date: LocalCalendarDate
  readonly time: LocalClockTime
}

export type KnownTimezone = (
  | { readonly kind: 'iana'; readonly name: string }
  | { readonly kind: 'fixed-offset'; readonly offsetMinutes: number }
) & { readonly evidence: 'explicit-source' | 'user-confirmed' }

export type TimezoneEvidence = { readonly kind: 'unknown' } | KnownTimezone

export type AbsoluteTimeValue =
  | { readonly precision: 'second'; readonly epochMilliseconds: number }
  | { readonly precision: 'minute'; readonly startEpochMilliseconds: number; readonly endEpochMillisecondsExclusive: number }

export type InstantResolution =
  | { readonly status: 'resolved'; readonly value: AbsoluteTimeValue; readonly utcOffsetMinutes: number }
  | { readonly status: 'unresolved'; readonly reason: 'not-converted' | 'ambiguous-offset' | 'nonexistent-local-time' }

/** A missing zone cannot carry an invented absolute instant. */
export type TimeContext =
  | { readonly status: 'unknown'; readonly timezone?: never; readonly instant?: never }
  | { readonly status: 'known'; readonly timezone: KnownTimezone; readonly instant: InstantResolution }

export type MessageTimestamp =
  | {
      readonly status: 'valid'
      /** Exact source timestamp lexeme, including brackets/spacing, excluding leading LRM. */
      readonly originalText: string
      readonly local: LocalDateTime
      readonly context: TimeContext
    }
  | {
      readonly status: 'ambiguous'
      readonly originalText: string
      readonly reason: 'date-convention' | 'century'
      readonly candidates: NonEmptyReadonlyArray<LocalDateTime>
      readonly local?: never
      readonly context?: never
    }
  | { readonly status: 'invalid'; readonly originalText: string; readonly local?: never; readonly context?: never }
  | { readonly status: 'missing'; readonly originalText?: never; readonly local?: never; readonly context?: never }
