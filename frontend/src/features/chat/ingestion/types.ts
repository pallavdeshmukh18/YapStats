import type { ConfirmationRequirement, ConversationId, ParseResult, ParserOptions } from '../types'

export const IMPORT_MESSAGES = {
  INVALID_INPUT: 'The import input or options are invalid.',
  WORKER_UNAVAILABLE: 'Web Workers are unavailable in this environment.',
  WORKER_FAILED: 'The local processing worker failed.',
  EMPTY_FILE: 'The selected input is empty.',
  RESOURCE_LIMIT: 'The import exceeds a configured resource limit.',
  UNSUPPORTED_ENCODING: 'Only valid UTF-8 text is supported.',
  UNSUPPORTED_FORMAT: 'No supported chat export was identified.',
  INVALID_ARCHIVE: 'The archive is corrupt or inconsistent.',
  UNSUPPORTED_ARCHIVE: 'This archive feature or compression method is unsupported.',
  UNSAFE_ARCHIVE_PATH: 'The archive contains an unsafe or duplicate path.',
  ARCHIVE_EXTRACTION_FAILED: 'A selected archive member could not be extracted safely.',
  UNRECOGNIZED_ARCHIVE_TEXT: 'Unrecognized or unsupported archive text files were skipped.',
  UNRESOLVED_SENDERS: 'Some sender boundaries could not be resolved safely. These records are preserved without attribution and excluded from analytics. You can continue.',
  HISTORY_COVERAGE_UNKNOWN: 'An export does not establish the complete original conversation history.',
  CANCELLED: 'The import was cancelled.',
  INVARIANT_VIOLATION: 'The import result failed internal consistency validation.',
  READ_FAILED: 'The input could not be read.',
} as const
export type ImportCode = keyof typeof IMPORT_MESSAGES
export interface ImportDiagnostic {
  readonly code: ImportCode
  readonly severity: 'info' | 'warning' | 'fatal'
  readonly message: string
  readonly occurrences: number
}
export interface ImportLimits {
  readonly maxInputBytes: number
  readonly maxTextBytes: number
  readonly maxDeclaredArchiveBytes: number
  readonly maxEntries: number
  readonly maxTextCandidates: number
  readonly maxCompressionRatio: number
}
export const DEFAULT_IMPORT_LIMITS: ImportLimits = Object.freeze({
  maxInputBytes: 64 * 1024 * 1024, maxTextBytes: 64 * 1024 * 1024,
  maxDeclaredArchiveBytes: 128 * 1024 * 1024, maxEntries: 1000,
  maxTextCandidates: 16, maxCompressionRatio: 200,
})
export interface ImportOptions {
  readonly parser?: ParserOptions
  readonly limits?: Partial<ImportLimits>
  readonly selectedEntryId?: string
  readonly conversationId?: ConversationId
  readonly requireConversationTypeConfirmation?: boolean
}
export interface ImportSource { readonly name: string; readonly size: number; arrayBuffer(): Promise<ArrayBuffer> }
export type ImportInput = ImportSource | { readonly name: string; readonly bytes: Uint8Array }
export interface ImportProgress {
  readonly stage: 'reading' | 'inspecting-archive' | 'extracting' | 'decoding' | 'parsing' | 'complete'
  readonly completed: number
  readonly total: number
}
export interface ImportControl { readonly signal?: AbortSignal; readonly onProgress?: (progress: ImportProgress) => void }
export interface ArchiveCandidate { readonly id: string; readonly name: string; readonly sizeBytes: number }
export type ImportConfirmation = ConfirmationRequirement | { readonly kind: 'conversation-type'; readonly candidates: readonly ['personal', 'group', 'unknown'] }
interface Base { readonly diagnostics: readonly ImportDiagnostic[]; readonly conversationId: ConversationId }
type ParsedSuccess = Extract<ParseResult, { status: 'success' | 'success-with-warnings' }>
export type ImportResult = Base & (
  | { readonly status: 'success' | 'success-with-warnings'; readonly parseResult: ParsedSuccess }
  | { readonly status: 'requires-confirmation'; readonly parseResult: Exclude<ParseResult, { status: 'failure' }>; readonly requirements: readonly [ImportConfirmation, ...ImportConfirmation[]] }
  | { readonly status: 'selection-required'; readonly candidates: readonly [ArchiveCandidate, ArchiveCandidate, ...ArchiveCandidate[]] }
  | { readonly status: 'failure'; readonly parseResult?: Extract<ParseResult, { status: 'failure' }> }
  | { readonly status: 'cancelled' }
)
