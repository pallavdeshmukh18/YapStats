import type { DraftRecord, Header, ScanResult } from './internal.types'

// Only known STRUCTURAL positions are normalized; body Unicode is never stripped.
const HEADER = /^(\u200e?)(\[(\d{2})\/(\d{2})\/(\d{2}), (\d{1,2}):(\d{2}):(\d{2})\u202f(AM|PM)\]) (.*)$/
const BRACKETED_CANDIDATE = /^\u200e?\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:/
const OTHER_HEADER = /^\u200e?(?:\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:\d{2}[^\n]*\] |\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}:\d{2}[^\n]* - )/

export function parseHeader(line: string): Header | null {
  const match = HEADER.exec(line)
  if (!match) return null
  return {
    originalText: match[2], first: Number(match[3]), second: Number(match[4]),
    year: Number(match[5]), hour: Number(match[6]), minute: Number(match[7]),
    seconds: Number(match[8]), meridiem: match[9] as 'AM' | 'PM',
    body: match[10], leadingMark: match[1] === '\u200e',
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
    const candidate = !!header || unsupported || BRACKETED_CANDIDATE.test(value)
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
