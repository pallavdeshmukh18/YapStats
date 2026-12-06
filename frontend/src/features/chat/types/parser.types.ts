import type { CompletedConversation, ConversationType, PartialConversation } from './conversation.types'
import type {
  AmbiguityDiagnostic, DiagnosticReport, FatalDiagnostic, RecoverableDiagnostic, WarningDiagnostic,
} from './diagnostics.types'
import type { ContentSpan, DiagnosticId, NonEmptyReadonlyArray } from './shared.types'
import type { DateConvention, SourceFormatId, SourceInspectionStatistics, TimeConvention } from './source.types'
import type { KnownTimezone } from './timestamp.types'

export interface ParserOptions {
  readonly dateConvention: 'auto' | DateConvention
  readonly timeConvention: 'auto' | TimeConvention
  readonly format: 'auto' | SourceFormatId
  readonly twoDigitYear:
    | { readonly mode: 'require-confirmation' }
    | { readonly mode: 'confirmed-century'; readonly century: number }
  readonly timezone:
    | { readonly mode: 'unspecified' }
    | { readonly mode: 'selected'; readonly value: KnownTimezone }
  readonly conversationType:
    | { readonly mode: 'unconfirmed' }
    | { readonly mode: 'confirmed'; readonly value: ConversationType }
}

/** Policy only: no session calculations or core-message coupling in this phase. */
export interface ConversationDynamicsOptions {
  /** Default is exported once; zero, negative and nonfinite values are invalid. */
  readonly sessionInactivityThresholdMs: number
}

export type ConfirmationRequirement = { readonly diagnosticId: DiagnosticId } & (
  | { readonly kind: 'date-convention'; readonly candidates: NonEmptyReadonlyArray<DateConvention> }
  | { readonly kind: 'century'; readonly twoDigitYear: number }
  | { readonly kind: 'source-format'; readonly candidates: NonEmptyReadonlyArray<SourceFormatId> }
  | { readonly kind: 'timezone-offset'; readonly recordIndex: number; readonly candidateOffsetMinutes: readonly number[] }
  | { readonly kind: 'sender-delimiter'; readonly recordIndex: number; readonly candidateSenderSpans: NonEmptyReadonlyArray<ContentSpan> }
  | { readonly kind: 'record-boundary'; readonly lineNumber: number }
)

type ResolvedReport = DiagnosticReport & {
  readonly ambiguities: readonly []
  readonly fatalErrors: readonly []
}
type CleanReport = ResolvedReport & {
  readonly warnings: readonly []
  readonly recoverableErrors: readonly []
}
type IssueReport = ResolvedReport & (
  | { readonly warnings: NonEmptyReadonlyArray<WarningDiagnostic> }
  | { readonly recoverableErrors: NonEmptyReadonlyArray<RecoverableDiagnostic> }
)
type ConfirmationReport = DiagnosticReport & {
  readonly ambiguities: NonEmptyReadonlyArray<AmbiguityDiagnostic>
  readonly fatalErrors: readonly []
}
type FailureReport = DiagnosticReport & { readonly fatalErrors: NonEmptyReadonlyArray<FatalDiagnostic> }

interface ParseResultBase {
  readonly inspection: SourceInspectionStatistics
}

export type ParseResult = ParseResultBase & (
  | {
      readonly status: 'success'
      readonly inspection: Extract<SourceInspectionStatistics, { status: 'available' }>
      readonly conversation: CompletedConversation
      readonly diagnostics: CleanReport
      readonly confirmations?: never
      readonly partialConversation?: never
    }
  | {
      readonly status: 'success-with-warnings'
      readonly inspection: Extract<SourceInspectionStatistics, { status: 'available' }>
      readonly conversation: CompletedConversation
      readonly diagnostics: IssueReport
      readonly confirmations?: never
      readonly partialConversation?: never
    }
  | {
      readonly status: 'requires-confirmation'
      readonly conversation?: never
      readonly partialConversation?: PartialConversation<'requires-confirmation'>
      readonly diagnostics: ConfirmationReport
      readonly confirmations: NonEmptyReadonlyArray<ConfirmationRequirement>
    }
  | {
      readonly status: 'failure'
      readonly conversation?: never
      readonly partialConversation?: PartialConversation<'fatal-failure'>
      readonly diagnostics: FailureReport
      readonly confirmations?: never
    }
)
