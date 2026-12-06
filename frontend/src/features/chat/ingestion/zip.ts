import { Inflate } from 'fflate'
import type { ImportControl, ImportLimits } from './types'
import { checkpoint, checkCancelled, ImportFailure } from './utils'

export interface ZipEntry { readonly id: string; readonly name: string; readonly size: number; readonly compressedSize: number; readonly crc: number; readonly method: number; readonly offset: number; readonly directory: boolean }
const fail = (code: 'INVALID_ARCHIVE' | 'UNSUPPORTED_ARCHIVE' | 'UNSAFE_ARCHIVE_PATH' | 'RESOURCE_LIMIT' = 'INVALID_ARCHIVE'): never => { throw new ImportFailure(code) }
function filename(bytes: Uint8Array, utf8: boolean): string {
  if (!utf8 && bytes.some(byte => byte > 127)) fail('UNSUPPORTED_ARCHIVE')
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return fail() }
}
function safePath(name: string): boolean {
  return name.length > 0 && !name.includes('\\') && !name.includes('\0') && !name.startsWith('/')
    && !/^[a-z]:/iu.test(name) && !name.split('/').some((part, i, parts) => part === '..' || part === '.' || (part === '' && i !== parts.length - 1))
}
/** Preflight central AND local headers before any member is inflated. No filesystem extraction. */
export function inspectZip(bytes: Uint8Array, limits: ImportLimits): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true), u32 = (at: number) => view.getUint32(at, true)
  if (bytes.length < 22) return fail()
  let end = -1
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at--) {
    if (u32(at) === 0x06054b50 && at + 22 + u16(at + 20) === bytes.length) { end = at; break }
  }
  if (end < 0) return fail()
  const count = u16(end + 10), centralSize = u32(end + 12), centralOffset = u32(end + 16)
  if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || count === 65535 || centralSize === 0xffffffff || centralOffset === 0xffffffff) return fail('UNSUPPORTED_ARCHIVE')
  if (count > limits.maxEntries) return fail('RESOURCE_LIMIT')
  if (centralOffset + centralSize !== end) return fail()
  const entries: ZipEntry[] = [], names = new Set<string>(), ranges: [number, number][] = []
  let cursor = centralOffset, total = 0
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50) return fail()
    const flags = u16(cursor + 8), method = u16(cursor + 10), crc = u32(cursor + 16), compressedSize = u32(cursor + 20), size = u32(cursor + 24)
    const nameLength = u16(cursor + 28), extraLength = u16(cursor + 30), commentLength = u16(cursor + 32), local = u32(cursor + 42)
    if (size === 0xffffffff || compressedSize === 0xffffffff || local === 0xffffffff || u16(cursor + 34)) return fail('UNSUPPORTED_ARCHIVE')
    if (flags & ~0x080e) return fail('UNSUPPORTED_ARCHIVE')
    if (cursor + 46 + nameLength + extraLength + commentLength > end) return fail()
    const rawName = bytes.subarray(cursor + 46, cursor + 46 + nameLength)
    const name = filename(rawName, Boolean(flags & 0x800)), key = name.normalize('NFC').toLowerCase()
    if (!safePath(name) || names.has(key) || ((u32(cursor + 38) >>> 16) & 0xf000) === 0xa000) return fail('UNSAFE_ARCHIVE_PATH')
    names.add(key); total += size
    if (total > limits.maxDeclaredArchiveBytes || size > Math.max(1, compressedSize) * limits.maxCompressionRatio) return fail('RESOURCE_LIMIT')
    if (local + 30 > centralOffset || u32(local) !== 0x04034b50 || u16(local + 6) !== flags || u16(local + 8) !== method) return fail()
    const localNameLength = u16(local + 26), localExtraLength = u16(local + 28), offset = local + 30 + localNameLength + localExtraLength
    if (localNameLength !== nameLength || offset + compressedSize > centralOffset) return fail()
    for (let j = 0; j < nameLength; j++) if (bytes[local + 30 + j] !== rawName[j]) return fail()
    if (!(flags & 8) && (u32(local + 14) !== crc || u32(local + 18) !== compressedSize || u32(local + 22) !== size)) return fail()
    ranges.push([local, offset + compressedSize])
    entries.push({ id: `entry:${i}`, name, size, compressedSize, crc, method, offset, directory: name.endsWith('/') })
    cursor += 46 + nameLength + extraLength + commentLength
  }
  if (cursor !== end) return fail()
  ranges.sort((a, b) => a[0] - b[0])
  for (let i = 1; i < ranges.length; i++) if (ranges[i][0] < ranges[i - 1][1]) return fail()
  return entries
}
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value >>> 0
})
export async function extractText(bytes: Uint8Array, entry: ZipEntry, limits: ImportLimits, control: ImportControl): Promise<Uint8Array> {
  if (entry.size > limits.maxTextBytes) fail('RESOURCE_LIMIT')
  if (![0, 8].includes(entry.method)) fail('UNSUPPORTED_ARCHIVE')
  const chunks: Uint8Array[] = []
  let actual = 0, crc = 0xffffffff
  function consume(chunk: Uint8Array) {
    checkCancelled(control)
    actual += chunk.length
    if (actual > entry.size || actual > limits.maxTextBytes) fail('RESOURCE_LIMIT')
    for (const byte of chunk) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
    chunks.push(chunk.slice())
  }
  try {
    const compressed = bytes.subarray(entry.offset, entry.offset + entry.compressedSize)
    if (entry.method === 0) consume(compressed)
    else {
      const stream = new Inflate(chunk => consume(chunk))
      for (let at = 0; at < compressed.length; at += 4096) {
        stream.push(compressed.subarray(at, Math.min(at + 4096, compressed.length)), at + 4096 >= compressed.length)
        if (at % (256 * 1024) === 0) await checkpoint(control)
      }
      if (!compressed.length) stream.push(new Uint8Array(), true)
    }
  } catch (error) { if (error instanceof ImportFailure) throw error; throw new ImportFailure('ARCHIVE_EXTRACTION_FAILED') }
  if (actual !== entry.size || ((crc ^ 0xffffffff) >>> 0) !== entry.crc) throw new ImportFailure('ARCHIVE_EXTRACTION_FAILED')
  const output = new Uint8Array(actual)
  let at = 0
  for (const chunk of chunks) { output.set(chunk, at); at += chunk.length }
  return output
}
