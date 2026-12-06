import { DEFAULT_PARSER_OPTIONS } from '../constants'
import type {
  DiagnosticCode, MediaType, ParserOptions, ParticipantMessageType, SourceLineRange,
  SystemEventType,
} from '../types'

type ExpectedRecord = {
  readonly index: number
  readonly lines: SourceLineRange
  readonly timestamp: 'valid' | 'ambiguous' | 'invalid' | 'missing'
} & (
  | {
      readonly category: 'participant-message'
      readonly sender: string
      readonly kind: ParticipantMessageType
      readonly media?: MediaType
    }
  | { readonly category: 'system-event'; readonly sender?: string; readonly event: SystemEventType }
  | { readonly category: 'unknown'; readonly sender?: string }
)

interface ExpectedCounts {
  readonly physicalLines: number
  readonly records: number
  readonly participants: number
  readonly participantMessages: number
  readonly systemEvents: number
  readonly mediaRecords: number
  readonly unknownRecords: number
  readonly emptyMessages: number
  readonly multilineRecords: number
  readonly unassignedLines: number
}

type FixtureExpectation = {
  readonly file: string
  readonly evidence: 'observed-grammar-synthetic' | 'adversarial-synthetic' | 'hypothetical-compatibility'
  readonly options: ParserOptions
  readonly diagnosticCodes: readonly DiagnosticCode[]
} & (
  | {
      readonly targetStatus: 'success' | 'success-with-warnings' | 'requires-confirmation'
      readonly counts: ExpectedCounts
      readonly records: readonly ExpectedRecord[]
    }
  | {
      readonly targetStatus: 'failure'
      readonly counts: null
      readonly records: null
      readonly syntheticEnvelopeCount: number
    }
)

/** Manually authored acceptance targets, NOT outputs of a parser or passing tests. */
export const FIXTURE_EXPECTATIONS = [
  {
    file: 'personal-chat.txt',
    evidence: 'observed-grammar-synthetic',
    options: {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: 'confirmed-century', century: 2000 },
      conversationType: { mode: 'confirmed', value: 'personal' },
    },
    targetStatus: 'success',
    diagnosticCodes: ['MISSING_TIMEZONE'],
    counts: {
      physicalLines: 19, records: 16, participants: 2, participantMessages: 14,
      systemEvents: 2, mediaRecords: 7, unknownRecords: 0, emptyMessages: 1,
      multilineRecords: 1, unassignedLines: 0,
    },
    records: [
      { index: 0, lines: { start: 1, end: 1 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 1, lines: { start: 2, end: 2 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'text' },
      { index: 2, lines: { start: 3, end: 6 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 3, lines: { start: 7, end: 7 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'media', media: 'image' },
      { index: 4, lines: { start: 8, end: 8 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'media', media: 'video' },
      { index: 5, lines: { start: 9, end: 9 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'media', media: 'audio' },
      { index: 6, lines: { start: 10, end: 10 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'media', media: 'video-note' },
      { index: 7, lines: { start: 11, end: 11 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'media', media: 'sticker' },
      { index: 8, lines: { start: 12, end: 12 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'media', media: 'gif' },
      { index: 9, lines: { start: 13, end: 13 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'media', media: 'document' },
      { index: 10, lines: { start: 14, end: 14 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'deleted' },
      { index: 11, lines: { start: 15, end: 15 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'empty' },
      { index: 12, lines: { start: 16, end: 16 }, timestamp: 'valid', category: 'system-event', sender: 'Birch', event: 'call' },
      { index: 13, lines: { start: 17, end: 17 }, timestamp: 'valid', category: 'system-event', sender: 'Aster', event: 'call' },
      { index: 14, lines: { start: 18, end: 18 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'text' },
      { index: 15, lines: { start: 19, end: 19 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
    ],
  },
  {
    file: 'group-chat.txt',
    evidence: 'observed-grammar-synthetic',
    options: {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: 'confirmed-century', century: 2000 },
      conversationType: { mode: 'confirmed', value: 'group' },
    },
    targetStatus: 'success',
    diagnosticCodes: ['MISSING_TIMEZONE'],
    counts: {
      physicalLines: 12, records: 9, participants: 3, participantMessages: 9,
      systemEvents: 0, mediaRecords: 3, unknownRecords: 0, emptyMessages: 1,
      multilineRecords: 1, unassignedLines: 0,
    },
    records: [
      { index: 0, lines: { start: 1, end: 1 }, timestamp: 'valid', category: 'participant-message', sender: 'Cedar - Lab', kind: 'text' },
      { index: 1, lines: { start: 2, end: 2 }, timestamp: 'valid', category: 'participant-message', sender: 'Dune (Design)', kind: 'text' },
      { index: 2, lines: { start: 3, end: 6 }, timestamp: 'valid', category: 'participant-message', sender: 'Elm.Team', kind: 'text' },
      { index: 3, lines: { start: 7, end: 7 }, timestamp: 'valid', category: 'participant-message', sender: 'Elm.Team', kind: 'media', media: 'image' },
      { index: 4, lines: { start: 8, end: 8 }, timestamp: 'valid', category: 'participant-message', sender: 'Cedar - Lab', kind: 'media', media: 'sticker' },
      { index: 5, lines: { start: 9, end: 9 }, timestamp: 'valid', category: 'participant-message', sender: 'Elm.Team', kind: 'deleted' },
      { index: 6, lines: { start: 10, end: 10 }, timestamp: 'valid', category: 'participant-message', sender: 'Dune (Design)', kind: 'empty' },
      { index: 7, lines: { start: 11, end: 11 }, timestamp: 'valid', category: 'participant-message', sender: 'Elm.Team', kind: 'media', media: 'document' },
      { index: 8, lines: { start: 12, end: 12 }, timestamp: 'valid', category: 'participant-message', sender: 'Cedar - Lab', kind: 'text' },
    ],
  },
  {
    file: 'edge-cases.txt',
    evidence: 'adversarial-synthetic',
    options: {
      ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY',
      twoDigitYear: { mode: 'confirmed-century', century: 2000 },
      conversationType: { mode: 'confirmed', value: 'unknown' },
    },
    targetStatus: 'requires-confirmation',
    diagnosticCodes: [
      'MISSING_TIMEZONE', 'UNASSIGNED_SOURCE_LINE', 'DUPLICATE_LOOKING_RECORD',
      'BACKWARD_TIMESTAMP', 'AMBIGUOUS_SENDER_DELIMITER', 'UNKNOWN_RECORD',
      'UNKNOWN_MEDIA_PLACEHOLDER', 'INVALID_TIMESTAMP', 'MISSING_TIMESTAMP',
    ],
    counts: {
      physicalLines: 13, records: 10, participants: 2, participantMessages: 7,
      systemEvents: 0, mediaRecords: 0, unknownRecords: 3, emptyMessages: 1,
      multilineRecords: 1, unassignedLines: 1,
    },
    records: [
      { index: 0, lines: { start: 2, end: 4 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 1, lines: { start: 5, end: 5 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 2, lines: { start: 6, end: 6 }, timestamp: 'valid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 3, lines: { start: 7, end: 7 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'text' },
      { index: 4, lines: { start: 8, end: 8 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'empty' },
      { index: 5, lines: { start: 9, end: 9 }, timestamp: 'valid', category: 'unknown' },
      { index: 6, lines: { start: 10, end: 10 }, timestamp: 'valid', category: 'unknown', sender: 'Aster' },
      { index: 7, lines: { start: 11, end: 11 }, timestamp: 'invalid', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 8, lines: { start: 12, end: 12 }, timestamp: 'missing', category: 'unknown' },
      { index: 9, lines: { start: 13, end: 13 }, timestamp: 'valid', category: 'participant-message', sender: 'Birch', kind: 'text' },
    ],
  },
  {
    file: 'hypothetical/group-events.txt',
    evidence: 'hypothetical-compatibility',
    options: {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: 'confirmed-century', century: 2000 },
      conversationType: { mode: 'confirmed', value: 'group' },
    },
    targetStatus: 'success-with-warnings',
    diagnosticCodes: ['MISSING_TIMEZONE', 'UNKNOWN_RECORD'],
    counts: {
      physicalLines: 8, records: 8, participants: 2, participantMessages: 2,
      systemEvents: 0, mediaRecords: 0, unknownRecords: 6, emptyMessages: 0,
      multilineRecords: 0, unassignedLines: 0,
    },
    records: [
      { index: 0, lines: { start: 1, end: 1 }, timestamp: 'valid', category: 'participant-message', sender: 'Cedar - Lab', kind: 'text' },
      { index: 1, lines: { start: 2, end: 2 }, timestamp: 'valid', category: 'participant-message', sender: 'Dune (Design)', kind: 'text' },
      { index: 2, lines: { start: 3, end: 3 }, timestamp: 'valid', category: 'unknown' },
      { index: 3, lines: { start: 4, end: 4 }, timestamp: 'valid', category: 'unknown' },
      { index: 4, lines: { start: 5, end: 5 }, timestamp: 'valid', category: 'unknown' },
      { index: 5, lines: { start: 6, end: 6 }, timestamp: 'valid', category: 'unknown' },
      { index: 6, lines: { start: 7, end: 7 }, timestamp: 'valid', category: 'unknown' },
      { index: 7, lines: { start: 8, end: 8 }, timestamp: 'valid', category: 'unknown' },
    ],
  },
  {
    file: 'hypothetical/ambiguous-dates.txt',
    evidence: 'hypothetical-compatibility',
    options: {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: 'confirmed-century', century: 2000 },
      conversationType: { mode: 'confirmed', value: 'unknown' },
    },
    targetStatus: 'requires-confirmation',
    diagnosticCodes: ['MISSING_TIMEZONE', 'AMBIGUOUS_DATE_FORMAT'],
    counts: {
      physicalLines: 2, records: 2, participants: 2, participantMessages: 2,
      systemEvents: 0, mediaRecords: 0, unknownRecords: 0, emptyMessages: 0,
      multilineRecords: 0, unassignedLines: 0,
    },
    records: [
      { index: 0, lines: { start: 1, end: 1 }, timestamp: 'ambiguous', category: 'participant-message', sender: 'Aster', kind: 'text' },
      { index: 1, lines: { start: 2, end: 2 }, timestamp: 'ambiguous', category: 'participant-message', sender: 'Birch', kind: 'text' },
    ],
  },
  {
    file: 'hypothetical/minute-24h.txt',
    evidence: 'hypothetical-compatibility',
    options: { ...DEFAULT_PARSER_OPTIONS },
    targetStatus: 'failure',
    diagnosticCodes: ['UNSUPPORTED_FORMAT'],
    counts: null,
    records: null,
    syntheticEnvelopeCount: 2,
  },
] as const satisfies readonly FixtureExpectation[]
