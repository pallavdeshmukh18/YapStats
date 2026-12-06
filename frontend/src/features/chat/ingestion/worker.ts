import { runFileWorker } from '../../processing/worker-client'
import { diagnostic } from './utils'
import type { ImportControl, ImportInput, ImportOptions, ImportResult } from './types'

export function ingestChatInWorker(input: ImportInput, options: ImportOptions = {}, control: ImportControl = {}): Promise<ImportResult> {
  return runFileWorker(input, options, control, () => new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' }), (code, conversationId) => ({
    status: code === 'CANCELLED' ? 'cancelled' : 'failure', conversationId, diagnostics: [diagnostic(code)],
  }))
}
