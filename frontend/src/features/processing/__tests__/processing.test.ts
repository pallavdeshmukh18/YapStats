import { afterEach, describe, expect, it, vi } from 'vitest'
import { processChatFile, processChatFileInWorker } from '../index'
import { ingestChatInWorker } from '../../chat/ingestion/worker'
import { parserOptions, record } from '../../analytics/__tests__/helpers'
import type { WorkerReply } from '../worker-client'
import type { ProcessingResult } from '../pipeline'
const input = () => ({ name: 'synthetic.txt', bytes: new TextEncoder().encode(record(17, '1:00:00', 'Aster', 'synthetic')) })
class FakeWorker {
  static last: FakeWorker
  onmessage: ((event: MessageEvent<WorkerReply<ProcessingResult>>) => void) | null = null
  onerror: (() => void) | null = null
  request: unknown; transfer: Transferable[] = []; terminated = false
  constructor() { FakeWorker.last = this }
  postMessage(value: unknown, transfer: Transferable[]) { this.request = value; this.transfer = transfer }
  terminate() { this.terminated = true }
}
afterEach(() => vi.unstubAllGlobals())
describe('local full pipeline and browser worker transport', () => {
  it('runs ingestion through analytics without returning a second raw conversation', async () => {
    const result = await processChatFile(input(), { parser: parserOptions })
    expect(result.status).toBe('analyzed'); if (result.status !== 'analyzed') return
    expect(result.participantNames).toEqual({ 'participant:0': 'Aster' }); expect(result.analytics.status).toBe('success'); expect(JSON.stringify(result)).not.toContain('source.lines')
  })
  it('propagates unresolved confirmations instead of producing analytics', async () => {
    const result = await processChatFile(input())
    expect(result.status).toBe('import-result'); if (result.status === 'import-result') expect(result.importResult.status).toBe('requires-confirmation')
  })
  it('returns explicit unavailability outside browser worker hosts', async () => {
    vi.stubGlobal('Worker', undefined)
    const result = await ingestChatInWorker(input())
    expect(result.status).toBe('failure'); expect(result.diagnostics[0].code).toBe('WORKER_UNAVAILABLE')
  })
  it('forwards progress/results, transfers a copy and terminates after success', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const source = input(), progress = vi.fn(), promise = processChatFileInWorker(source, { parser: parserOptions }, {}, { onProgress: progress })
    const worker = FakeWorker.last, request = worker.request as { bytes: Uint8Array }
    expect(request.bytes).not.toBe(source.bytes); expect(request.bytes.buffer).not.toBe(source.bytes.buffer); expect(request.bytes).toEqual(source.bytes)
    expect(worker.transfer).toEqual([request.bytes.buffer]); expect(source.bytes.length).toBeGreaterThan(0)
    worker.onmessage!({ data: { type: 'progress', progress: { stage: 'parsing', completed: 0, total: 1 } } } as MessageEvent<WorkerReply<ProcessingResult>>)
    const expected: ProcessingResult = { status: 'analyzed', analytics: { status: 'failure', diagnostics: [] }, importDiagnostics: [] }
    worker.onmessage!({ data: { type: 'result', result: expected } } as MessageEvent<WorkerReply<ProcessingResult>>)
    expect(await promise).toBe(expected); expect(progress).toHaveBeenCalledOnce(); expect(worker.terminated).toBe(true)
  })
  it('reads native File input even when the platform exposes a bytes() method', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const source = input(), file = new File([source.bytes], 'native.txt')
    const promise = processChatFileInWorker(file)
    await new Promise(resolve => setTimeout(resolve, 0))
    const worker = FakeWorker.last, request = worker.request as { bytes: Uint8Array }
    expect(request.bytes).toEqual(source.bytes)
    const expected: ProcessingResult = { status: 'analyzed', analytics: { status: 'failure', diagnostics: [] }, importDiagnostics: [] }
    worker.onmessage!({ data: { type: 'result', result: expected } } as MessageEvent<WorkerReply<ProcessingResult>>)
    expect(await promise).toBe(expected)
  })
  it('terminates on abort, including an in-flight synchronous job', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const controller = new AbortController(), promise = processChatFileInWorker(input(), {}, {}, { signal: controller.signal })
    controller.abort(); const result = await promise
    expect(FakeWorker.last.terminated).toBe(true); expect(result.status).toBe('import-result')
    if (result.status === 'import-result') expect(result.importResult.status).toBe('cancelled')
  })
  it('handles worker errors and checks sizes before reading', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const promise = processChatFileInWorker(input()); FakeWorker.last.onerror!()
    const result = await promise
    if (result.status === 'import-result') expect(result.importResult.diagnostics[0].code).toBe('WORKER_FAILED')
    const read = vi.fn(), large = await ingestChatInWorker({ name: 'x.txt', size: 100, arrayBuffer: read }, { limits: { maxInputBytes: 1 } })
    expect(large.diagnostics[0].code).toBe('RESOURCE_LIMIT'); expect(read).not.toHaveBeenCalled()
    const mismatch = await ingestChatInWorker({ name: 'x.txt', size: 100, arrayBuffer: async () => new ArrayBuffer(1) })
    expect(mismatch.diagnostics[0].code).toBe('RESOURCE_LIMIT')
  })
})
