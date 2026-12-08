import type { ContentSpan, SourceLineRange } from '../types'

export interface Header {
  readonly originalText: string
  readonly first: number
  readonly second: number
  readonly year: number
  readonly hour: number
  readonly minute: number
  readonly seconds: number | null
  readonly yearDigits: 2 | 4
  readonly format: 'ios' | 'android'
  readonly meridiem: 'AM' | 'PM' | null
  readonly body: string
  readonly leadingMark: boolean
}

export interface DraftRecord {
  readonly firstLine: string
  readonly header: Header | null
  readonly unsupported: boolean
  readonly lines: string[]
  readonly sourceLines: SourceLineRange
}

export interface ScanResult {
  readonly records: DraftRecord[]
  readonly preamble: string[]
  readonly physicalLines: number
  readonly lineEndings: { lf: number; crlf: number; cr: number }
  readonly utf8Bytes: number
  readonly invalidUnicode: boolean
  readonly containsNull: boolean
  readonly hasNonWhitespace: boolean
}

export type SenderResolution =
  | { readonly status: 'resolved'; readonly label: string; readonly bodyStart: number }
  | { readonly status: 'ambiguous'; readonly candidates: readonly [ContentSpan, ...ContentSpan[]] }
  | { readonly status: 'absent' }
