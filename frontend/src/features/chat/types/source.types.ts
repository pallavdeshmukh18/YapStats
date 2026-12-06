import type {
  CONTRACT_VERSION, DATE_CONVENTIONS, SOURCE_FORMAT_IDS, TIME_CONVENTIONS,
} from '../constants/parser.constants'
import type { SourceLineRange } from './shared.types'
import type { TimestampPrecision, TimezoneEvidence } from './timestamp.types'

export type SourceFormatId = typeof SOURCE_FORMAT_IDS[keyof typeof SOURCE_FORMAT_IDS]
export type DateConvention = typeof DATE_CONVENTIONS[number]
export type TimeConvention = typeof TIME_CONVENTIONS[number]

export type SourceFormatMetadata =
  | {
      readonly status: 'identified'
      readonly id: SourceFormatId
      readonly timestampGrammar: string
      readonly dateConvention: DateConvention
      readonly timeConvention: TimeConvention
      readonly timestampPrecision: TimestampPrecision
      readonly yearResolution:
        | { readonly kind: 'four-digit-source' }
        | { readonly kind: 'confirmed-century'; readonly century: number }
    }
  | { readonly status: 'unresolved'; readonly candidates: readonly SourceFormatId[] }

export interface SourceMetadata {
  readonly filename: string
  readonly fileSizeBytes: number
  readonly encoding: 'utf-8' | 'utf-16le' | 'utf-16be' | 'unknown'
  /** lf/cr count bare boundaries only; CRLF is counted once in crlf. */
  readonly lineEndings: { readonly lf: number; readonly crlf: number; readonly cr: number }
  readonly format: SourceFormatMetadata
  readonly timezone: TimezoneEvidence
  readonly platform:
    | { readonly status: 'unknown' }
    | { readonly status: 'known'; readonly value: 'android' | 'ios'; readonly evidence: 'explicit-source' | 'user-confirmed' }
  readonly contractVersion: typeof CONTRACT_VERSION
  /** Null in contract-only fixtures; future implementations set their own version. */
  readonly parserVersion: string | null
}

export interface UnassignedSourceFragment {
  readonly lines: SourceLineRange
  /** Private undecidable source text, retained locally exactly once. */
  readonly text: string
}

export type SourceInspectionStatistics =
  | {
      readonly status: 'unavailable'
      readonly fileSizeBytes: number | null
      readonly physicalLines?: number
      readonly reason: 'not-inspected' | 'not-decoded' | 'unsupported-format' | 'invalid-input'
    }
  | {
      readonly status: 'available'
      readonly fileSizeBytes: number
      readonly physicalLines: number
      readonly detectedRecords: number
      readonly participantLabels: number
      readonly participantMessages: number
      readonly systemEvents: number
      readonly unknownRecords: number
      readonly mediaRecords: number
      readonly emptyParticipantMessages: number
      readonly multilineRecords: number
      readonly assignedLines: number
      readonly unassignedLines: number
    }
