import type {
  MEDIA_TYPES, PARTICIPANT_MESSAGE_TYPES, RECORD_CATEGORIES, SYSTEM_EVENT_TYPES,
} from '../constants/message.constants'
import type {
  ContentSpan, DiagnosticId, MessageId, ParticipantId, SourceLineRange,
} from './shared.types'
import type { MessageTimestamp } from './timestamp.types'

export type RecordCategory = typeof RECORD_CATEGORIES[number]
export type ParticipantMessageType = typeof PARTICIPANT_MESSAGE_TYPES[number]
export type MediaType = typeof MEDIA_TYPES[number]
export type SystemEventType = typeof SYSTEM_EVENT_TYPES[number]
export type DetectionStatus = 'present' | 'absent' | 'not-inspected'

export interface ContentExclusion {
  readonly span: ContentSpan
  readonly reason: 'media-placeholder' | 'deleted-placeholder' | 'edited-indicator'
    | 'attachment-metadata' | 'structural-formatting' | 'event-template'
}

export interface MessageContent {
  /** Body once, with CRLF normalized to LF; do not trim blank lines or joiners. */
  readonly text: string
  /** Unresolved records retain their entire undecidable record text here instead. */
  readonly scope: 'body' | 'unresolved-record'
  /** Nonoverlapping spans excluded from future lexical analytics, no copied strings. */
  readonly exclusions: readonly ContentExclusion[]
}

export interface MessageAttributes {
  readonly url: DetectionStatus
  readonly emoji: DetectionStatus
  readonly editedIndicator: DetectionStatus
  // Multiline derives from source.lines; empty derives from payload.kind.
  // Media omission derives from payload.media.availability.
}

export interface MediaClassification {
  readonly type: MediaType
  readonly availability: 'omitted' | 'referenced' | 'unknown'
}

export type ParticipantPayload =
  | { readonly kind: 'text'; readonly media?: never }
  | { readonly kind: 'media'; readonly media: MediaClassification }
  | { readonly kind: 'deleted'; readonly media?: never }
  | { readonly kind: 'empty'; readonly media?: never }
  | { readonly kind: 'other'; readonly media?: never }

export type SystemEvent =
  | { readonly type: 'call'; readonly medium: 'voice' | 'video' | 'unknown'; readonly outcome: 'missed' | 'unknown' }
  | { readonly type: Exclude<SystemEventType, 'call'> }

export interface MessageSource {
  /** Zero-based index across ALL detected records, including events and unknowns. */
  readonly recordIndex: number
  readonly lines: SourceLineRange
}

interface MessageBase {
  readonly id: MessageId
  readonly source: MessageSource
  readonly timestamp: MessageTimestamp
  readonly content: MessageContent
  readonly attributes: MessageAttributes
  readonly diagnosticIds: readonly DiagnosticId[]
}

export type RecognizedClassification = {
  readonly status: 'recognized'
  readonly basis: 'sender-envelope' | 'supported-template'
}

export type ParticipantMessage = MessageBase & {
  readonly category: 'participant-message'
  readonly participantId: ParticipantId
  readonly classification: RecognizedClassification
  readonly payload: ParticipantPayload
  readonly event?: never
}

export type SystemMessage = MessageBase & {
  readonly category: 'system-event'
  readonly participantId?: ParticipantId
  readonly classification: { readonly status: 'recognized'; readonly basis: 'supported-template' }
  readonly event: SystemEvent
  readonly payload?: never
}

export type UnknownMessage = MessageBase & {
  readonly category: 'unknown'
  /** Only present when attribution itself is unambiguous. */
  readonly participantId?: ParticipantId
  readonly classification: {
    readonly status: 'unresolved'
    readonly reason: 'ambiguous-sender' | 'ambiguous-boundary' | 'unsupported-record' | 'malformed-record'
  }
  readonly payload?: never
  readonly event?: never
}

export type Message = ParticipantMessage | SystemMessage | UnknownMessage
