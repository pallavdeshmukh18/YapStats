import { parseHeader } from '../parser/scanner'
import { IMPORT_MESSAGES } from './types'
import type { ImportCode, ImportControl, ImportDiagnostic, ImportInput, ImportLimits } from './types'

export class ImportFailure extends Error {
  readonly code: ImportCode
  constructor(code: ImportCode) { super(IMPORT_MESSAGES[code]); this.code = code }
}
export function checkCancelled(control: ImportControl) {
  if (control.signal?.aborted) throw new ImportFailure('CANCELLED')
}
export async function checkpoint(control: ImportControl) {
  checkCancelled(control)
  await new Promise<void>(resolve => setTimeout(resolve, 0))
  checkCancelled(control)
}
export function diagnostic(code: ImportCode, severity: ImportDiagnostic['severity'] = 'fatal', occurrences = 1): ImportDiagnostic {
  return { code, severity, message: IMPORT_MESSAGES[code], occurrences }
}
export function validateLimits(limits: ImportLimits) {
  if (Object.values(limits).some(value => !Number.isSafeInteger(value) || value < 1)
    || limits.maxTextCandidates > limits.maxEntries) throw new ImportFailure('INVALID_INPUT')
}
export function decodeText(bytes: Uint8Array): string {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff) || bytes.includes(0)) throw new ImportFailure('UNSUPPORTED_ENCODING')
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { throw new ImportFailure('UNSUPPORTED_ENCODING') }
}
// Header evidence only; actual segmentation/calendar/sender validation stays in the parser.
export function hasChatHeader(text: string): boolean {
  // Reuse the parser's grammar for both TXT preflight and ZIP candidate selection.
  // Stop at the first header without allocating a full-file line array.
  const lines = /[^\r\n]+/gu
  let line: RegExpExecArray | null
  while ((line = lines.exec(text))) {
    if (parseHeader(line.index === 0 ? line[0].replace(/^\uFEFF/u, '') : line[0])) return true
  }
  return false
}

/** File/Blob also have a bytes() method; only a Uint8Array property is a byte payload. */
export function hasBytePayload(input: ImportInput): input is { readonly name: string; readonly bytes: Uint8Array } {
  return typeof input === 'object' && input !== null && 'bytes' in input && input.bytes instanceof Uint8Array
}
