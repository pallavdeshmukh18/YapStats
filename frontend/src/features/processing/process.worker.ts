import { processChatFile } from './pipeline'
import type { WorkerReply, WorkerRequest } from './worker-client'
import type { AnalyticsInputOptions } from '../analytics/types'
import type { ProcessingResult } from './pipeline'
const scope = globalThis as unknown as { onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null; postMessage: (message: WorkerReply<ProcessingResult>) => void }
scope.onmessage = async ({ data }) => {
  const result = await processChatFile({ name: data.name, bytes: data.bytes }, data.options, data.extra as AnalyticsInputOptions | undefined, { onProgress: progress => scope.postMessage({ type: 'progress', progress }) })
  scope.postMessage({ type: 'result', result })
}
