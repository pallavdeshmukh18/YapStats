import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { ingestChatFile } from '../ingest'
import type { ImportOptions } from '../types'
const text = '[17/02/26, 1:00:00\u202fAM] Aster: synthetic'
const input = () => ({ name: 'safe.zip', bytes: zipSync({ 'safe.txt': strToU8(text) }) })
function central(bytes: Uint8Array) { const v = new DataView(bytes.buffer); return v.getUint32(bytes.length - 6, true) }
async function code(bytes: Uint8Array) { return (await ingestChatFile({ name: 'x.zip', bytes })).diagnostics.map(d => d.code) }
describe('archive structural and runtime validation', () => {
  it('rejects encryption, ZIP64 sentinels, symlinks and unsupported flags', async () => {
    const encrypted = input().bytes, ev = new DataView(encrypted.buffer), c = central(encrypted)
    ev.setUint16(6, 1, true); ev.setUint16(c + 8, 1, true)
    expect(await code(encrypted)).toContain('UNSUPPORTED_ARCHIVE')
    const zip64 = input().bytes; new DataView(zip64.buffer).setUint32(central(zip64) + 24, 0xffffffff, true)
    expect(await code(zip64)).toContain('UNSUPPORTED_ARCHIVE')
    const symlink = input().bytes; new DataView(symlink.buffer).setUint32(central(symlink) + 38, 0xa0000000, true)
    expect(await code(symlink)).toContain('UNSAFE_ARCHIVE_PATH')
    const flags = input().bytes, fv = new DataView(flags.buffer); fv.setUint16(6, 0x20, true); fv.setUint16(central(flags) + 8, 0x20, true)
    expect(await code(flags)).toContain('UNSUPPORTED_ARCHIVE')
  })
  it('rejects truncated and mismatched local headers', async () => {
    expect(await code(input().bytes.slice(0, 20))).toContain('INVALID_ARCHIVE')
    const bytes = input().bytes; bytes[30] = 120
    expect(await code(bytes)).toContain('INVALID_ARCHIVE')
  })
  it('returns typed failures for invalid limits and runtime options', async () => {
    for (const maxInputBytes of [0, -1, NaN, Infinity]) expect((await ingestChatFile(input(), { limits: { maxInputBytes } })).diagnostics[0].code).toBe('INVALID_INPUT')
    expect((await ingestChatFile(input(), null as unknown as ImportOptions)).status).toBe('failure')
  })
})
