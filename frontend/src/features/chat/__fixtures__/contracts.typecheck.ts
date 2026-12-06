/** Compile-only contract checks. These do not execute a parser. */
import {
  CONTRACT_VERSION, DEFAULT_PARSER_OPTIONS, DEFAULT_CONVERSATION_DYNAMICS_OPTIONS,
  DIAGNOSTIC_DEFINITIONS,
} from '../constants'
import type {
  ConversationDynamicsOptions, Diagnostic, LocalClockTime, Message, MessageContent,
  ParserOptions, ParseResult, TimeContext, ParticipantPayload, ParticipantMessageType,
  RecordCategory, SystemEvent, SystemEventType,
} from '../types'

type AssertNever<T extends never> = T
/** Keep discriminants synchronized with the single runtime vocabulary. */
export type RecordVocabularyCheck = AssertNever<
  Exclude<RecordCategory, Message['category']> | Exclude<Message['category'], RecordCategory>
>
export type ParticipantVocabularyCheck = AssertNever<
  Exclude<ParticipantMessageType, ParticipantPayload['kind']> | Exclude<ParticipantPayload['kind'], ParticipantMessageType>
>
export type EventVocabularyCheck = AssertNever<
  Exclude<SystemEventType, SystemEvent['type']> | Exclude<SystemEvent['type'], SystemEventType>
>

export const defaultOptionsCheck: ParserOptions = DEFAULT_PARSER_OPTIONS
export const dynamicsOptionsCheck: ConversationDynamicsOptions = DEFAULT_CONVERSATION_DYNAMICS_OPTIONS
export const minuteClockCheck: LocalClockTime = { hour: 9, minute: 30, precision: 'minute' }
// @ts-expect-error Minute precision must not carry fabricated seconds.
export const fabricatedSecondCheck: LocalClockTime = { hour: 9, minute: 30, precision: 'minute', second: 0 }
// @ts-expect-error Unknown timezone must not carry an absolute instant.
export const fabricatedInstantCheck: TimeContext = { status: 'unknown', instant: { status: 'resolved', value: { precision: 'second', epochMilliseconds: 0 }, utcOffsetMinutes: 0 } }

const content = { text: '', scope: 'body', exclusions: [] } as const satisfies MessageContent
const base = {
  id: 'record:0', source: { recordIndex: 0, lines: { start: 1, end: 1 } },
  timestamp: { status: 'missing' }, content,
  attributes: { url: 'absent', emoji: 'absent', editedIndicator: 'absent' }, diagnosticIds: [],
} as const

export const attributedCallCheck: Message = {
  ...base, category: 'system-event', participantId: 'participant:0',
  classification: { status: 'recognized', basis: 'supported-template' },
  event: { type: 'call', medium: 'voice', outcome: 'missed' },
}
export const senderlessEventCheck: Message = {
  ...base, category: 'system-event',
  classification: { status: 'recognized', basis: 'supported-template' },
  event: { type: 'unknown' },
}
export const participantEmptyCheck: Message = {
  ...base, category: 'participant-message', participantId: 'participant:0',
  classification: { status: 'recognized', basis: 'sender-envelope' }, payload: { kind: 'empty' },
}
// @ts-expect-error Participant-authored messages require a participant identifier.
export const absentParticipantCheck: Message = { ...base, category: 'participant-message', classification: { status: 'recognized', basis: 'sender-envelope' }, payload: { kind: 'text' } }
// @ts-expect-error Text must not carry a media subtype.
export const contradictoryPayloadCheck: Message = { ...participantEmptyCheck, payload: { kind: 'text', media: { type: 'image', availability: 'omitted' } } }

export const unknownRecordCheck: Message = {
  ...base, category: 'unknown', content: { ...content, scope: 'unresolved-record' },
  classification: { status: 'unresolved', reason: 'malformed-record' },
}

export const safeDiagnosticCheck: Diagnostic = {
  id: 'diagnostic:0', code: 'MISSING_TIMEZONE', ...DIAGNOSTIC_DEFINITIONS.MISSING_TIMEZONE,
}
// @ts-expect-error Diagnostics cannot include arbitrary private descriptions.
export const privateDiagnosticCheck: Diagnostic = { ...safeDiagnosticCheck, description: 'Unrestricted source text must not be accepted here.' }
// @ts-expect-error Diagnostic code and severity must agree.
export const wrongSeverityCheck: Diagnostic = { ...safeDiagnosticCheck, severity: 'fatal' }

const noDiagnostics = { information: [], warnings: [], recoverableErrors: [], ambiguities: [], fatalErrors: [] } as const
const inspection = { status: 'unavailable', fileSizeBytes: null, reason: 'invalid-input' } as const
export const failureCheck: ParseResult = {
  status: 'failure', inspection,
  diagnostics: { ...noDiagnostics, fatalErrors: [{ id: 'diagnostic:0', code: 'INVALID_INPUT', ...DIAGNOSTIC_DEFINITIONS.INVALID_INPUT }] },
}
// @ts-expect-error A fatal result must contain at least one fatal diagnostic.
export const emptyFailureCheck: ParseResult = { status: 'failure', inspection, diagnostics: noDiagnostics }
// @ts-expect-error Success must contain a completed conversation.
export const absentConversationCheck: ParseResult = { status: 'success', inspection, diagnostics: noDiagnostics }
// @ts-expect-error Confirmation requires both nonempty ambiguities and requirements.
export const emptyConfirmationCheck: ParseResult = { status: 'requires-confirmation', inspection, diagnostics: noDiagnostics, confirmations: [] }

export const contractVersionCheck: '1.0.0' = CONTRACT_VERSION
