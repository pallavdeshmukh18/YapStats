import { DEFAULT_PARSER_OPTIONS } from '../constants'
import { parseWhatsAppChat } from '../parser'
import { validateParseResult } from '../parser/invariants'
import type { ConversationId } from '../types'
import { DEFAULT_IMPORT_LIMITS } from './types'
import type { ArchiveCandidate, ImportConfirmation, ImportControl, ImportInput, ImportOptions, ImportResult } from './types'
import { checkpoint, checkCancelled, decodeText, diagnostic, hasBytePayload, hasChatHeader, ImportFailure, validateLimits } from './utils'
import { extractText, inspectZip } from './zip'

let nextImport = 0
export async function ingestChatFile(input: ImportInput, options: ImportOptions = {}, control: ImportControl = {}): Promise<ImportResult> {
  const conversationId: ConversationId = options?.conversationId ?? `conversation:import-file-${nextImport++}`
  const diagnostics: ImportResult['diagnostics'][number][] = []
  const limits = { ...DEFAULT_IMPORT_LIMITS, ...options?.limits }
  const progress = (stage: Parameters<NonNullable<ImportControl['onProgress']>>[0]['stage'], completed = 0, total = 1) => {
    checkCancelled(control)
    control.onProgress?.({ stage, completed, total })
  }
  try {
    if (!options || typeof options !== 'object' || !control || typeof control !== 'object') throw new ImportFailure('INVALID_INPUT')
    validateLimits(limits)
    if (!input || typeof input.name !== 'string') throw new ImportFailure('INVALID_INPUT')
    checkCancelled(control)
    const size = hasBytePayload(input) ? input.bytes.byteLength : input.size
    if (!Number.isSafeInteger(size) || size < 0) throw new ImportFailure('INVALID_INPUT')
    if (size > limits.maxInputBytes) throw new ImportFailure('RESOURCE_LIMIT')
    if (!size) throw new ImportFailure('EMPTY_FILE')
    progress('reading')
    let bytes: Uint8Array
    try { bytes = hasBytePayload(input) ? input.bytes : new Uint8Array(await input.arrayBuffer()) } catch { throw new ImportFailure('READ_FAILED') }
    checkCancelled(control)
    if (bytes.length !== size || bytes.length > limits.maxInputBytes) throw new ImportFailure('RESOURCE_LIMIT')
    await checkpoint(control)
    let name = input.name, text: string
    const zip = bytes[0] === 80 && bytes[1] === 75 && [3, 5, 7].includes(bytes[2])
    if (zip || /\.zip$/iu.test(name)) {
      progress('inspecting-archive')
      const entries = inspectZip(bytes, limits)
      const candidates = entries.filter(entry => !entry.directory && /\.txt$/iu.test(entry.name) && !entry.name.split('/').some(part => part.startsWith('.') || part === '__MACOSX'))
      if (candidates.length > limits.maxTextCandidates) throw new ImportFailure('RESOURCE_LIMIT')
      if (options.selectedEntryId) {
        const chosen = candidates.find(entry => entry.id === options.selectedEntryId)
        if (!chosen) throw new ImportFailure('INVALID_INPUT')
        progress('extracting')
        bytes = await extractText(bytes, chosen, limits, control); name = chosen.name; text = decodeText(bytes)
      } else {
        const valid: ArchiveCandidate[] = []
        let chosenBytes: Uint8Array | undefined, chosenText: string | undefined
        let skipped = 0
        for (const [i, candidate] of candidates.entries()) {
          progress('extracting', i, candidates.length)
          const extracted = await extractText(bytes, candidate, limits, control)
          let candidateText: string
          try { candidateText = decodeText(extracted) } catch (error) { if (error instanceof ImportFailure && error.code === 'UNSUPPORTED_ENCODING') { skipped++; continue }; throw error }
          if (!hasChatHeader(candidateText)) { skipped++; continue }
          valid.push({ id: candidate.id, name: candidate.name, sizeBytes: extracted.length })
          if (valid.length === 1) { chosenBytes = extracted; chosenText = candidateText }
          else { chosenBytes = undefined; chosenText = undefined }
          await checkpoint(control)
        }
        if (skipped) diagnostics.push(diagnostic('UNRECOGNIZED_ARCHIVE_TEXT', 'warning', skipped))
        if (valid.length > 1) return { status: 'selection-required', candidates: [valid[0], valid[1], ...valid.slice(2)], diagnostics, conversationId }
        if (!valid.length || !chosenBytes || chosenText === undefined) throw new ImportFailure('UNSUPPORTED_FORMAT')
        bytes = chosenBytes; text = chosenText; name = valid[0].name
      }
    } else {
      if (!/\.txt$/iu.test(name)) throw new ImportFailure('UNSUPPORTED_FORMAT')
      if (bytes.length > limits.maxTextBytes) throw new ImportFailure('RESOURCE_LIMIT')
      progress('decoding'); text = decodeText(bytes)
    }
    if (!text.trim()) throw new ImportFailure('EMPTY_FILE')
    if (!hasChatHeader(text)) throw new ImportFailure('UNSUPPORTED_FORMAT')
    await checkpoint(control)
    progress('parsing'); checkCancelled(control)
    const parseResult = parseWhatsAppChat(text, options.parser ?? DEFAULT_PARSER_OPTIONS, { filename: name, fileSizeBytes: bytes.length, encoding: 'utf-8', conversationId })
    checkCancelled(control)
    if (!validateParseResult(parseResult)) throw new ImportFailure('INVARIANT_VIOLATION')
    if (parseResult.status === 'failure') return { status: 'failure', parseResult, diagnostics, conversationId }
    const requirements: ImportConfirmation[] = parseResult.status === 'requires-confirmation' ? [...parseResult.confirmations] : []
    if ((options.requireConversationTypeConfirmation ?? false) && (options.parser ?? DEFAULT_PARSER_OPTIONS).conversationType.mode !== 'confirmed') requirements.push({ kind: 'conversation-type', candidates: ['personal', 'group', 'unknown'] })
    if (requirements.length) return { status: 'requires-confirmation', parseResult, requirements: [requirements[0], ...requirements.slice(1)], diagnostics, conversationId }
    if (parseResult.status === 'requires-confirmation') throw new ImportFailure('INVARIANT_VIOLATION')
    const unresolvedSenders = parseResult.diagnostics.warnings.filter(d => d.code === 'AMBIGUOUS_SENDER_DELIMITER').length
    if (unresolvedSenders) diagnostics.push(diagnostic('UNRESOLVED_SENDERS', 'warning', unresolvedSenders))
    diagnostics.push(diagnostic('HISTORY_COVERAGE_UNKNOWN', 'warning'))
    progress('complete', 1, 1)
    return { status: 'success-with-warnings', parseResult, diagnostics, conversationId }
  } catch (error) {
    const code = error instanceof ImportFailure ? error.code : 'INVALID_INPUT'
    return { status: code === 'CANCELLED' ? 'cancelled' : 'failure', diagnostics: [...diagnostics, diagnostic(code)], conversationId }
  }
}
