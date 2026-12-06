import type { DIAGNOSTIC_DEFINITIONS } from '../constants/diagnostics.constants'
import type { DiagnosticId, SourceLineRange } from './shared.types'

export type DiagnosticCode = keyof typeof DIAGNOSTIC_DEFINITIONS

/** Closed, non-sensitive metadata fields. No arbitrary text or index signature. */
export interface DiagnosticMetadata {
  readonly previousRecordIndex?: number
  readonly deltaSeconds?: number
  readonly fileSizeBytes?: number
  readonly configuredLimitBytes?: number
  readonly candidateCount?: number
  readonly precision?: 'minute' | 'second'
}

type Definitions = typeof DIAGNOSTIC_DEFINITIONS
export type Diagnostic = {
  [Code in DiagnosticCode]: {
    readonly id: DiagnosticId
    readonly code: Code
    readonly severity: Definitions[Code]['severity']
    readonly kind: Definitions[Code]['kind']
    readonly description: Definitions[Code]['description']
    readonly recordIndex?: number
    readonly lines?: SourceLineRange
    readonly occurrenceCount?: number
    readonly metadata?: DiagnosticMetadata
  }
}[DiagnosticCode]

export type InformationalDiagnostic = Extract<Diagnostic, { severity: 'info' }>
export type WarningDiagnostic = Exclude<Extract<Diagnostic, { severity: 'warning' }>, { kind: 'ambiguity' }>
export type AmbiguityDiagnostic = Extract<Diagnostic, { kind: 'ambiguity' }>
export type RecoverableDiagnostic = Extract<Diagnostic, { kind: 'recoverable' }>
export type FatalDiagnostic = Extract<Diagnostic, { severity: 'fatal' }>

export interface DiagnosticReport {
  readonly information: readonly InformationalDiagnostic[]
  readonly warnings: readonly WarningDiagnostic[]
  readonly recoverableErrors: readonly RecoverableDiagnostic[]
  readonly ambiguities: readonly AmbiguityDiagnostic[]
  readonly fatalErrors: readonly FatalDiagnostic[]
}
