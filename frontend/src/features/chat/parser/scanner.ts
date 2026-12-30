import type { DraftRecord, Header, ScanResult } from './internal.types'

// Only known STRUCTURAL positions are normalized; body Unicode is never stripped.
// Android's hyphen envelope and iOS's brackets are structural profiles, not proof
// of the exporting device. Preserve original timestamp lexemes and body Unicode.
const IOS = /^([\u200e\u200f]*)(\[(\d{1,2})\/(\d{1,2})\/(\d{2}), (\d{1,2}):(\d{2}):(\d{2})[ \u00a0\u202f]*([ap]m)\]) (.*)$/i
const ANDROID = /^([\u200e\u200f]*)(\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2}),[ \u00a0\u202f]+\d{1,2}:\d{2}(?::\d{2})?[ \u00a0\u202f]*(?:[ap]m)?)[ \u00a0\u202f]+-[ \u00a0\u202f](.*)$/i
const ANDROID_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2}),[ \u00a0\u202f]+(\d{1,2}):(\d{2})(?::(\d{2}))?[ \u00a0\u202f]*([ap]m)?$/i
const BRACKETED_CANDIDATE = /^[\u200e\u200f]*\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:/
const UNBRACKETED_CANDIDATE = /^[\u200e\u200f]*\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2}),[ \u00a0\u202f]+\d{1,2}:/
const OTHER_HEADER = /^[\u200e\u200f]*(?:\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:\d{2}[^\n]*\] |\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:\d{2}[^\n]* - )/

export function parseHeader(line: string): Header | null {
  const ios = IOS.exec(line)
  if (ios) return {
    originalText: ios[2], first: Number(ios[3]), second: Number(ios[4]),
    year: Number(ios[5]), yearDigits: 2, format: 'ios', hour: Number(ios[6]), minute: Number(ios[7]),
    seconds: Number(ios[8]), meridiem: ios[9].toUpperCase() as 'AM' | 'PM',
    body: ios[10], leadingMark: ios[1].includes('\u200e'),
  }
  const android = ANDROID.exec(line)
  if (!android) return null
  const parts = ANDROID_TIME.exec(android[2])!
  return {
    originalText: android[2], first: Number(parts[1]), second: Number(parts[2]),
    year: Number(parts[3]), yearDigits: parts[3].length as 2 | 4, format: 'android',
    hour: Number(parts[4]), minute: Number(parts[5]), seconds: parts[6] === undefined ? null : Number(parts[6]),
    meridiem: parts[7] ? parts[7].toUpperCase() as 'AM' | 'PM' : null,
    body: android[3], leadingMark: android[1].includes('\u200e'),
  }
}

/** One raw-text traversal: byte representation, line endings and segmentation. */
export function scanSource(text: string): ScanResult {
  const records: DraftRecord[] = []
  const preamble: string[] = []
  const lineEndings = { lf: 0, crlf: 0, cr: 0 }
  let physicalLines = 0
  let utf8Bytes = 0
  let invalidUnicode = false
  let containsNull = false
  let hasNonWhitespace = false
  let start = 0
  let current: { firstLine: string; header: Header | null; unsupported: boolean; lines: string[]; start: number; end: number } | undefined
  function flush() {
    if (current) records.push({
      firstLine: current.firstLine, header: current.header, unsupported: current.unsupported,
      lines: current.lines, sourceLines: { start: current.start, end: current.end },
    })
  }
  function line(raw: string) {
    physicalLines++
    const value = physicalLines === 1 && raw.startsWith('\uFEFF') ? raw.slice(1) : raw
    const header = parseHeader(value)
    const unsupported = !header && OTHER_HEADER.test(value)
    const candidate = !!header || unsupported || BRACKETED_CANDIDATE.test(value) || UNBRACKETED_CANDIDATE.test(value)
    if (candidate) {
      flush()
      current = { firstLine: raw, header, unsupported, lines: [], start: physicalLines, end: physicalLines }
    } else if (current) {
      current.lines.push(raw)
      current.end = physicalLines
    } else preamble.push(raw)
  }
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (!hasNonWhitespace && !/\s/u.test(text[i])) hasNonWhitespace = true
    if (code === 0) containsNull = true
    if (code < 0x80) utf8Bytes++
    else if (code < 0x800) utf8Bytes += 2
    else if (code >= 0xD800 && code <= 0xDBFF) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xDC00 && next <= 0xDFFF) { utf8Bytes += 4; i++; continue }
      invalidUnicode = true
      utf8Bytes += 3
    } else {
      if (code >= 0xDC00 && code <= 0xDFFF) invalidUnicode = true
      utf8Bytes += 3
    }
    if (code === 13 || code === 10) {
      line(text.slice(start, i))
      if (code === 13 && text.charCodeAt(i + 1) === 10) { lineEndings.crlf++; utf8Bytes++; i++ }
      else if (code === 13) lineEndings.cr++
      else lineEndings.lf++
      start = i + 1
    }
  }
  if (start < text.length) line(text.slice(start))
  flush()
  return { records, preamble, physicalLines, lineEndings, utf8Bytes, invalidUnicode, containsNull, hasNonWhitespace }
}
