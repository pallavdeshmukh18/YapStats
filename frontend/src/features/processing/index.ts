import type { ImportControl, ImportInput, ImportOptions } from '../chat/ingestion/types'
import { diagnostic } from '../chat/ingestion/utils'
import type { AnalyticsInputOptions } from '../analytics/types'
import type { ProcessingResult } from './pipeline'
import { runFileWorker } from './worker-client'
export { processChatFile } from './pipeline'
export type { ProcessingResult } from './pipeline'
export function processChatFileInWorker(input: ImportInput, options: ImportOptions = {}, analyticsOptions: AnalyticsInputOptions = {}, control: ImportControl = {}): Promise<ProcessingResult> {
  return runFileWorker(input, options, control, () => new Worker(new URL('./process.worker.ts', import.meta.url), { type: 'module' }), (code, conversationId) => ({ status: 'import-result', importResult: { status: code === 'CANCELLED' ? 'cancelled' : 'failure', diagnostics: [diagnostic(code)], conversationId } }), analyticsOptions)
}
