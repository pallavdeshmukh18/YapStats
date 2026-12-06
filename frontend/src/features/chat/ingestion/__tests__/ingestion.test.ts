import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { DEFAULT_PARSER_OPTIONS } from '../../constants'
import { ingestChatFile } from '../index'
import type { ImportOptions } from '../types'

const text = '[17/02/26, 9:00:00\u202fAM] Aster: Synthetic hello.\r\n[17/02/26, 9:01:00\u202fAM] Birch: Synthetic reply.'
const options: ImportOptions = { parser: { ...DEFAULT_PARSER_OPTIONS, twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: 'personal' } } }
const file = (bytes = strToU8(text), name = 'synthetic.txt') => ({ name, bytes })
const code = (result: Awaited<ReturnType<typeof ingestChatFile>>) => result.diagnostics.map(d => d.code)
const archive = (files: Record<string, string>) => file(zipSync(Object.fromEntries(Object.entries(files).map(([name, value]) => [name, strToU8(value)]))), 'synthetic.zip')

describe('local TXT import', () => {
  it('reconciles UTF-8 file bytes, BOM, progress and parser source provenance', async () => {
    const stages: string[] = []
    const input = file(strToU8('\uFEFF' + text))
    const result = await ingestChatFile(input, options, { onProgress: progress => stages.push(progress.stage) })
    expect(result.status).toBe('success-with-warnings')
    if (result.status !== 'success-with-warnings') throw new Error('Expected import')
    expect(result.parseResult.inspection).toMatchObject({ detectedRecords: 2, participantLabels: 2, fileSizeBytes: input.bytes.length })
    expect(result.parseResult.conversation.source.encoding).toBe('utf-8')
    expect(stages).toContain('complete')
    expect(code(result)).toContain('HISTORY_COVERAGE_UNKNOWN')
  })
  it('accepts a portable File/Blob-like source', async () => {
    const bytes = strToU8(text)
    const result = await ingestChatFile({ name: 'chat.txt', size: bytes.length, arrayBuffer: async () => bytes.slice().buffer }, options)
    expect(result.status).toBe('success-with-warnings')
  })
  it('distinguishes modern File.bytes() from a Uint8Array payload', async () => {
    const bytes = strToU8(text), read = async () => bytes.slice().buffer
    const source = { name: 'native.txt', size: bytes.length, arrayBuffer: read, bytes: async () => bytes }
    expect((await ingestChatFile(source, options)).status).toBe('success-with-warnings')
    expect((await ingestChatFile(new File([bytes], 'native.txt'), options)).status).toBe('success-with-warnings')
  })
  it.each([new Uint8Array(), strToU8('   ')])('rejects empty input', async bytes => {
    expect(code(await ingestChatFile(file(bytes), options))).toContain('EMPTY_FILE')
  })
  it.each([new Uint8Array([255, 254, 65, 0]), new Uint8Array([0xc3, 0x28]), new Uint8Array([65, 0])])('rejects unsupported/invalid encoding', async bytes => {
    expect(code(await ingestChatFile(file(bytes), options))).toContain('UNSUPPORTED_ENCODING')
  })
  it('rejects unsupported content and extensions', async () => {
    expect(code(await ingestChatFile(file(strToU8('not a chat')), options))).toContain('UNSUPPORTED_FORMAT')
    expect(code(await ingestChatFile(file(strToU8(text), 'image.jpg'), options))).toContain('UNSUPPORTED_FORMAT')
  })
  it('enforces source and decoded-text bounds without truncation', async () => {
    expect(code(await ingestChatFile(file(), { ...options, limits: { maxInputBytes: 10 } }))).toContain('RESOURCE_LIMIT')
    expect(code(await ingestChatFile(file(), { ...options, limits: { maxTextBytes: 10 } }))).toContain('RESOURCE_LIMIT')
  })
  it('reports read failures without exception content', async () => {
    const result = await ingestChatFile({ name: 'chat.txt', size: 100, arrayBuffer: async () => { throw new Error('FictionalPrivateSentinel') } }, options)
    expect(code(result)).toContain('READ_FAILED'); expect(JSON.stringify(result)).not.toContain('FictionalPrivateSentinel')
  })
  it('supports confirmation retries for date order, century and conversation type', async () => {
    const first = await ingestChatFile(file(strToU8(text.replaceAll('17/02', '03/04'))), { requireConversationTypeConfirmation: true })
    expect(first.status).toBe('requires-confirmation')
    if (first.status !== 'requires-confirmation') throw new Error('Expected confirmation')
    expect(first.requirements.map(item => item.kind)).toEqual(expect.arrayContaining(['century', 'date-convention', 'conversation-type']))
    const retry = await ingestChatFile(file(strToU8(text.replaceAll('17/02', '03/04'))), { ...options, parser: { ...options.parser!, dateConvention: 'DMY' }, conversationId: first.conversationId })
    expect(retry.status).toBe('success-with-warnings'); expect(retry.conversationId).toBe(first.conversationId)
  })
  it('keeps generic import available without type confirmation under Phase 1.2', async () => {
    const parser = { ...options.parser!, conversationType: { mode: 'unconfirmed' as const } }
    expect((await ingestChatFile(file(), { parser })).status).toBe('success-with-warnings')
    expect((await ingestChatFile(file(), { parser, requireConversationTypeConfirmation: true })).status).toBe('requires-confirmation')
  })
  it('cancels before reading and between stages', async () => {
    const controller = new AbortController(); controller.abort()
    expect((await ingestChatFile(file(), options, { signal: controller.signal })).status).toBe('cancelled')
    const second = new AbortController()
    const result = await ingestChatFile(file(), options, { signal: second.signal, onProgress: p => { if (p.stage === 'parsing') second.abort() } })
    expect(result.status).toBe('cancelled')
  })
})

describe('bounded ZIP extraction', () => {
  it('selects supported chat text and skips unrelated text/media without extracting media', async () => {
    const result = await ingestChatFile(archive({ '_chat.txt': text, 'README.txt': 'ordinary notes', 'photo.jpg': 'not a chat' }), options)
    expect(result.status).toBe('success-with-warnings'); expect(code(result)).toContain('UNRECOGNIZED_ARCHIVE_TEXT')
  })
  it('requires explicit selection among multiple valid chat files', async () => {
    const input = archive({ 'one/_chat.txt': text, 'two/_chat.txt': text })
    const selection = await ingestChatFile(input, options)
    expect(selection.status).toBe('selection-required')
    if (selection.status !== 'selection-required') throw new Error('Expected selection')
    expect(selection.candidates).toHaveLength(2)
    const chosen = await ingestChatFile(input, { ...options, selectedEntryId: selection.candidates[1].id })
    expect(chosen.status).toBe('success-with-warnings')
    if (chosen.status === 'success-with-warnings') expect(chosen.parseResult.conversation.source.filename).toBe('two/_chat.txt')
  })
  it('detects ZIP content despite a TXT filename and supports stored members', async () => {
    const input = file(zipSync({ '_chat.txt': [strToU8(text), { level: 0 }] }), 'renamed.txt')
    expect((await ingestChatFile(input, options)).status).toBe('success-with-warnings')
  })
  it.each(['../escape.txt', '/absolute.txt', 'C:/drive.txt', 'folder\\escape.txt'])('rejects unsafe member path %s', async name => {
    expect(code(await ingestChatFile(archive({ [name]: text }), options))).toContain('UNSAFE_ARCHIVE_PATH')
  })
  it('rejects canonical path collisions', async () => {
    expect(code(await ingestChatFile(archive({ '_chat.txt': text, '_CHAT.txt': text }), options))).toContain('UNSAFE_ARCHIVE_PATH')
  })
  it('rejects excessive entries and candidate counts', async () => {
    const input = archive({ 'a.txt': text, 'b.txt': text, 'c.txt': text })
    expect(code(await ingestChatFile(input, { ...options, limits: { maxEntries: 2, maxTextCandidates: 2 } }))).toContain('RESOURCE_LIMIT')
    expect(code(await ingestChatFile(input, { ...options, limits: { maxTextCandidates: 2 } }))).toContain('RESOURCE_LIMIT')
  })
  it('rejects compression bombs and excessive declared expansion', async () => {
    expect(code(await ingestChatFile(archive({ 'unneeded.bin': '0'.repeat(1000000), '_chat.txt': text }), options))).toContain('RESOURCE_LIMIT')
    expect(code(await ingestChatFile(archive({ '_chat.txt': text }), { ...options, limits: { maxDeclaredArchiveBytes: 10 } }))).toContain('RESOURCE_LIMIT')
  })
  it('rejects corrupt archives and checksum mismatches', async () => {
    expect(code(await ingestChatFile(file(new Uint8Array([80, 75, 3, 4, 1]), 'bad.zip'), options))).toContain('INVALID_ARCHIVE')
    const bytes = zipSync({ '_chat.txt': [strToU8(text), { level: 0 }] })
    const view = new DataView(bytes.buffer); const offset = 30 + view.getUint16(26, true) + view.getUint16(28, true)
    bytes[offset] ^= 1
    expect(code(await ingestChatFile(file(bytes, 'bad.zip'), options))).toContain('ARCHIVE_EXTRACTION_FAILED')
  })
  it('does not trust forged tiny decompressed sizes', async () => {
    const bytes = zipSync({ '_chat.txt': strToU8(text.repeat(100)) })
    const view = new DataView(bytes.buffer)
    for (let i = 0; i < bytes.length - 46; i++) if (view.getUint32(i, true) === 0x02014b50) { view.setUint32(i + 24, 1, true); break }
    view.setUint32(22, 1, true)
    expect(code(await ingestChatFile(file(bytes, 'forged.zip'), options))).toContain('RESOURCE_LIMIT')
  })
  it('rejects an absent selection and archives without a supported chat', async () => {
    expect(code(await ingestChatFile(archive({ '_chat.txt': text }), { ...options, selectedEntryId: 'entry:99' }))).toContain('INVALID_INPUT')
    expect(code(await ingestChatFile(archive({ 'README.txt': 'ordinary prose' }), options))).toContain('UNSUPPORTED_FORMAT')
  })
})
