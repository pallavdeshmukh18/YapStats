import { ingestChatFile } from '../chat/ingestion/ingest'
import type { ImportControl, ImportInput, ImportOptions, ImportResult } from '../chat/ingestion/types'
import { analyzeConversation } from '../analytics/engine'
import type { AnalyticsInputOptions, AnalyticsResult } from '../analytics/types'

export type ProcessingResult = { readonly status: 'analyzed'; readonly analytics: AnalyticsResult; readonly importDiagnostics: ImportResult['diagnostics']; readonly participantNames?: Readonly<Record<string, string>> }
  | { readonly status: 'import-result'; readonly importResult: ImportResult }
/** Return analytics and local display names without duplicating the raw message graph. Names never enter the analytics report or AI payload. */
export async function processChatFile(input: ImportInput, options: ImportOptions = {}, analyticsOptions: AnalyticsInputOptions = {}, control: ImportControl = {}): Promise<ProcessingResult> {
  const result = await ingestChatFile(input, options, control)
  if (result.status !== 'success' && result.status !== 'success-with-warnings') return { status: 'import-result', importResult: result }
  return { status: 'analyzed', analytics: analyzeConversation(result.parseResult.conversation, analyticsOptions), importDiagnostics: result.diagnostics, participantNames: Object.fromEntries(result.parseResult.conversation.participants.map(p => [p.id, p.displayName])) }
}
