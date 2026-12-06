import { DIAGNOSTIC_DEFINITIONS } from '../constants/diagnostics.constants'
import type {
  AmbiguityDiagnostic, Diagnostic, DiagnosticCode, DiagnosticId, DiagnosticMetadata,
  DiagnosticReport, FatalDiagnostic, InformationalDiagnostic, RecoverableDiagnostic,
  SourceLineRange, WarningDiagnostic,
} from '../types'

type DiagnosticLocation = {
  readonly recordIndex?: number
  readonly lines?: SourceLineRange
  readonly metadata?: DiagnosticMetadata
  readonly occurrenceCount?: number
}

/** One registry; descriptions never interpolate input, exception strings or labels. */
export class Diagnostics {
  readonly entries: Diagnostic[] = []
  private readonly summaries = new Map<DiagnosticCode, DiagnosticId>()

  add(code: DiagnosticCode, location: DiagnosticLocation = {}): DiagnosticId {
    const id: DiagnosticId = `diagnostic:${this.entries.length}`
    // The runtime definition and code share a key; TS cannot correlate a dynamic mapped-union lookup.
    this.entries.push({ id, code, ...DIAGNOSTIC_DEFINITIONS[code], ...location } as Diagnostic)
    return id
  }

  aggregate(code: DiagnosticCode, occurrences = 1): DiagnosticId {
    const existing = this.summaries.get(code)
    if (existing) {
      const index = Number(existing.slice('diagnostic:'.length))
      const entry = this.entries[index]
      this.entries[index] = { ...entry, occurrenceCount: (entry.occurrenceCount ?? 1) + occurrences }
      return existing
    }
    const id = this.add(code, { occurrenceCount: occurrences })
    this.summaries.set(code, id)
    return id
  }

  report(): DiagnosticReport {
    return {
      information: this.entries.filter((d): d is InformationalDiagnostic => d.severity === 'info'),
      warnings: this.entries.filter((d): d is WarningDiagnostic => d.severity === 'warning' && d.kind !== 'ambiguity'),
      recoverableErrors: this.entries.filter((d): d is RecoverableDiagnostic => d.kind === 'recoverable'),
      ambiguities: this.entries.filter((d): d is AmbiguityDiagnostic => d.kind === 'ambiguity'),
      fatalErrors: this.entries.filter((d): d is FatalDiagnostic => d.severity === 'fatal'),
    }
  }
}
