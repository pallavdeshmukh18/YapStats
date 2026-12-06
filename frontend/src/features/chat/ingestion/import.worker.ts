import { ingestChatFile } from './ingest'
import type { WorkerReply, WorkerRequest } from '../../processing/worker-client'
import type { ImportResult } from './types'
const scope = globalThis as unknown as { onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null; postMessage(reply: WorkerReply<ImportResult>): void }
scope.onmessage = async ({ data }) => {
  const result = await ingestChatFile({ name: data.name, bytes: data.bytes }, data.options, { onProgress: progress => scope.postMessage({ type: 'progress', progress }) })
  scope.postMessage({ type: 'result', result })
}
