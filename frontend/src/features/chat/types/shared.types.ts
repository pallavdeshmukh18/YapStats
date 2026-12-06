/** IDs are local references, not hashes of private text or global identities. */
export type ConversationId = `conversation:${string}`
export type MessageId = `record:${number}`
export type ParticipantId = `participant:${number}`
export type DiagnosticId = `diagnostic:${number}`
export type NonEmptyReadonlyArray<T> = readonly [T, ...T[]]

/** One-based, inclusive physical source line numbers. */
export interface SourceLineRange {
  readonly start: number
  readonly end: number
}

/** Zero-based UTF-16 offsets into content.text; end is exclusive. */
export interface ContentSpan {
  readonly start: number
  readonly end: number
}
