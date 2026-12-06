import type { CONVERSATION_TYPES } from '../constants/message.constants'
import type { Message } from './message.types'
import type { Participant } from './participant.types'
import type { ConversationId, DiagnosticId } from './shared.types'
import type { SourceMetadata, UnassignedSourceFragment } from './source.types'
import type { LocalDateTime } from './timestamp.types'

export type ConversationType = typeof CONVERSATION_TYPES[number]

export interface ConversationTypeAssessment {
  readonly inference: {
    readonly value: Exclude<ConversationType, 'unknown'>
    readonly basis: 'sender-label-count' | 'recognized-system-event'
  } | null
  /** Null means unconfirmed; 'unknown' means user deliberately kept it unknown. */
  readonly confirmation: ConversationType | null
}

export type ImportedDateRange =
  | { readonly status: 'none'; readonly reason: 'no-valid-timestamps' }
  | {
      readonly status: 'available'
      readonly earliest: LocalDateTime
      readonly latest: LocalDateTime
      readonly coverage: 'all-records' | 'valid-timestamps-only'
    }

export type ProcessingState =
  | { readonly status: 'complete' }
  | { readonly status: 'partial'; readonly reason: 'requires-confirmation' | 'fatal-failure' }

export interface Conversation {
  readonly id: ConversationId
  readonly type: ConversationTypeAssessment
  readonly participants: readonly Participant[]
  /** Always source order; never silently sorted or deduplicated. */
  readonly messages: readonly Message[]
  readonly source: SourceMetadata
  readonly importedDateRange: ImportedDateRange
  /** IDs resolve in the owning ParseResult's single diagnostic registry. */
  readonly diagnosticIds: readonly DiagnosticId[]
  readonly unassignedFragments: readonly UnassignedSourceFragment[]
  /** Processing completeness is independent of original WhatsApp history coverage. */
  readonly processing: ProcessingState
  readonly historyCoverage: 'unknown' | 'user-reported-partial'
}

export type CompletedConversation = Conversation & { readonly processing: { readonly status: 'complete' } }
type PartialReason = Extract<ProcessingState, { status: 'partial' }>['reason']
export type PartialConversation<Reason extends PartialReason = PartialReason> = Conversation & {
  readonly processing: { readonly status: 'partial'; readonly reason: Reason }
}
