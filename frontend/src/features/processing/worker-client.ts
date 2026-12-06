import { hasBytePayload } from '../chat/ingestion/utils'
import { DEFAULT_IMPORT_LIMITS } from '../chat/ingestion/types'
import type { ImportCode, ImportControl, ImportInput, ImportOptions, ImportProgress } from '../chat/ingestion/types'
import type { ConversationId } from '../chat/types'

export interface WorkerRequest { readonly bytes: Uint8Array; readonly name: string; readonly options: ImportOptions; readonly extra?: unknown }
export type WorkerReply<T> = { readonly type: 'progress'; readonly progress: ImportProgress } | { readonly type: 'result'; readonly result: T }
let sequence = 0
/** Browser transport only. Termination makes cancellation effective during synchronous parsing. */
export async function runFileWorker<T>(input: ImportInput, options: ImportOptions, control: ImportControl, createWorker: () => Worker, failure: (code: ImportCode, id: ConversationId) => T, extra?: unknown): Promise<T> {
  const id = options?.conversationId ?? `conversation:worker-${sequence++}`
  if (!options || !control) return failure('INVALID_INPUT', id)
  if (control.signal?.aborted) return failure('CANCELLED', id)
  if (typeof Worker === 'undefined') return failure('WORKER_UNAVAILABLE', id)
  let bytes: Uint8Array
  try {
    const max = options.limits?.maxInputBytes ?? DEFAULT_IMPORT_LIMITS.maxInputBytes
    const size = hasBytePayload(input) ? input.bytes.byteLength : input.size
    if (!Number.isSafeInteger(max) || max < 1 || !Number.isSafeInteger(size) || size < 0) return failure('INVALID_INPUT', id)
    if (size > max) return failure('RESOURCE_LIMIT', id)
    bytes = hasBytePayload(input) ? new Uint8Array(input.bytes) : new Uint8Array(await input.arrayBuffer())
    if (bytes.length !== size || bytes.length > max) return failure('RESOURCE_LIMIT', id)
  } catch { return failure('READ_FAILED', id) }
  if (control.signal?.aborted) return failure('CANCELLED', id)
  return new Promise<T>(resolve => {
    let worker: Worker
    let done = false
    const finish = (result: T) => {
      if (done) return
      done = true; control.signal?.removeEventListener('abort', cancel); worker?.terminate(); resolve(result)
    }
    const cancel = () => finish(failure('CANCELLED', id))
    try {
      worker = createWorker()
      worker.onmessage = (event: MessageEvent<WorkerReply<T>>) => {
        if (event.data.type === 'progress') { try { control.onProgress?.(event.data.progress) } catch { finish(failure('WORKER_FAILED', id)) } }
        else if (event.data.type === 'result') finish(event.data.result)
      }
      worker.onerror = () => finish(failure('WORKER_FAILED', id))
      worker.onmessageerror = () => finish(failure('WORKER_FAILED', id))
      control.signal?.addEventListener('abort', cancel, { once: true })
      worker.postMessage({ bytes, name: input.name, options: { ...options, conversationId: id }, extra } satisfies WorkerRequest, [bytes.buffer])
      if (control.signal?.aborted) cancel()
    } catch { finish(failure('WORKER_FAILED', id)) }
  })
}
