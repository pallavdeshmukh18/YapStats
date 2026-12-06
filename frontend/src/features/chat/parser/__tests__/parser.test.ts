import { describe, expect, it } from 'vitest'
import type { ParserOptions } from '../../types'
import { parseWhatsAppChat } from '../index'
import { validateParseResult } from '../invariants'
import { OPTIONS, header, conversation, codes } from './helpers'

describe('input and profile validation', () => {
  it.each(['', ' \n\r\n\t'])('rejects empty input', input => {
    expect(codes(parseWhatsAppChat(input, OPTIONS))).toEqual(['EMPTY_IMPORT'])
  })
  it.each(['ordinary text', '[17/02/2026, 23:15] Aster: unsupported', '17/02/26, 9:00 AM - Aster: unsupported'])('rejects unsupported grammar', input => {
    expect(codes(parseWhatsAppChat(input, OPTIONS))).toEqual(['UNSUPPORTED_FORMAT'])
  })
  it('rejects mixed formats rather than absorbing foreign headers', () => {
    const result = parseWhatsAppChat(`${header('Aster: valid')}\n[17/02/2026, 23:15] Birch: unsupported`, OPTIONS)
    expect(result.status).toBe('failure'); expect(codes(result)).toEqual(['UNSUPPORTED_FORMAT'])
  })
  it.each([null, 123, {}, undefined])('handles invalid runtime input safely: %s', input => {
    expect(codes(parseWhatsAppChat(input as unknown as string, OPTIONS))).toEqual(['INVALID_INPUT'])
  })
  it.each([
    null, {}, { ...OPTIONS, twoDigitYear: { mode: 'confirmed-century', century: 2026 } },
    { ...OPTIONS, conversationType: { mode: 'confirmed', value: 'invented' } },
  ])('rejects invalid runtime options', input => {
    expect(codes(parseWhatsAppChat(header('Aster: sample'), input as ParserOptions))).toEqual(['INVALID_INPUT'])
  })
  it('rejects unsupported explicit options', () => {
    expect(codes(parseWhatsAppChat(header('Aster: sample'), { ...OPTIONS, timeConvention: '24-hour' }))).toEqual(['UNSUPPORTED_FORMAT'])
    expect(codes(parseWhatsAppChat(header('Aster: sample'), { ...OPTIONS, dateConvention: 'YMD' }))).toEqual(['UNSUPPORTED_FORMAT'])
  })
  it('rejects malformed Unicode, binary/UTF16-like input and archives', () => {
    expect(codes(parseWhatsAppChat(header('Aster: \uD800'), OPTIONS))).toEqual(['INVALID_INPUT'])
    expect(codes(parseWhatsAppChat('\0' + header('Aster: sample'), OPTIONS))).toEqual(['UNSUPPORTED_ENCODING'])
    expect(codes(parseWhatsAppChat('PK\u0003\u0004binary', OPTIONS))).toEqual(['UNSUPPORTED_ARCHIVE'])
  })
  it('does not invent filename, encoding or platform evidence', () => {
    const source = conversation(parseWhatsAppChat(header('Aster: sample'), OPTIONS)).source
    expect(source.filename).toBe(''); expect(source.encoding).toBe('unknown'); expect(source.platform.status).toBe('unknown')
  })
})

describe('source preservation and participant boundaries', () => {
  it.each(['\n', '\r\n', '\r'])('preserves continuations with %j endings', ending => {
    const text = [header('Aster: Start:'), 'At 10:30, text: a timestamp-like continuation.', '', 'Done.', header('Birch:'), ''].join(ending)
    const result = parseWhatsAppChat(text, OPTIONS)
    const value = conversation(result)
    expect(value.messages[0].content.text).toBe('Start:\nAt 10:30, text: a timestamp-like continuation.\n\nDone.')
    expect(value.messages[1]).toMatchObject({ category: 'participant-message', payload: { kind: 'empty' } })
    expect(value.messages[0].source.lines).toEqual({ start: 1, end: 4 })
  })
  it('normalizes only BOM/header LRM and preserves joiners/bidi content', () => {
    const body = '\u2068fiction.txt\u2069 👩\u200d🚀'
    const text = '\uFEFF\u200e' + header('Aster: ' + body)
    const result = parseWhatsAppChat(text, OPTIONS)
    expect(conversation(result).messages[0].content.text).toBe(body)
    expect(result.inspection.fileSizeBytes).toBe(new TextEncoder().encode(text).length)
  })
  it('retains duplicates, zero gaps, backward source order and actual extrema', () => {
    const result = parseWhatsAppChat([header('Aster: Repeat.'), header('Aster: Repeat.'), header('Birch: Earlier.', '8:59:59')].join('\n'), OPTIONS)
    expect(conversation(result).messages.map(message => message.id)).toEqual(['record:0', 'record:1', 'record:2'])
    expect(codes(result)).toContain('BACKWARD_TIMESTAMP')
    expect(result.diagnostics.information.find(diagnostic => diagnostic.code === 'DUPLICATE_LOOKING_RECORD')?.occurrenceCount).toBe(1)
    expect(result.diagnostics.warnings[0].metadata).toMatchObject({ deltaSeconds: -1, previousRecordIndex: 1 })
    expect(conversation(result).importedDateRange).toMatchObject({ earliest: { time: { hour: 8, minute: 59, second: 59 } } })
  })
  it('does not compare across an invalid timestamp', () => {
    const text = [header('Aster: Later.'), header('Aster: Invalid.', '13:00:00'), header('Birch: Earlier.', '8:59:59')].join('\n')
    expect(codes(parseWhatsAppChat(text, OPTIONS))).not.toContain('BACKWARD_TIMESTAMP')
  })
  it('preserves orphan and malformed lines as explicit data', () => {
    const text = ['orphan source line', header('Aster: Valid.'), '[17/02/26, 9:01:00\u202fAM Aster: Missing bracket.', header('Birch: End.')].join('\n')
    const result = parseWhatsAppChat(text, OPTIONS)
    expect(conversation(result).unassignedFragments).toEqual([{ lines: { start: 1, end: 1 }, text: 'orphan source line' }])
    expect(conversation(result).messages[1]).toMatchObject({ category: 'unknown', timestamp: { status: 'missing' }, content: { scope: 'unresolved-record' } })
    expect(validateParseResult(result)).toBe(true)
  })
  it('does not guess a new colon-bearing label; confirmation spans address retained text', () => {
    const result = parseWhatsAppChat(header('Fable: Lab: Example.'), OPTIONS)
    expect(result.status).toBe('requires-confirmation')
    const value = conversation(result)
    expect(value.participants).toHaveLength(0)
    expect(value.messages[0].category).toBe('unknown')
    if (result.status !== 'requires-confirmation') throw new Error('Expected confirmation')
    const requirement = result.confirmations.find(item => item.kind === 'sender-delimiter')
    if (!requirement || requirement.kind !== 'sender-delimiter') throw new Error('Expected sender boundary')
    expect(requirement.candidateSenderSpans.map(span => value.messages[0].content.text.slice(span.start, span.end))).toEqual(['Fable', 'Fable: Lab'])
  })
  it('preserves punctuation without merging similar labels', () => {
    const text = [header('Cedar - Lab: First.'), header('Cedar-Lab: Second.'), header('Cedar - Lab: Text: with: colons.')].join('\n')
    const value = conversation(parseWhatsAppChat(text, OPTIONS))
    expect(value.participants.map(participant => participant.originalSenderLabel)).toEqual(['Cedar - Lab', 'Cedar-Lab'])
    expect(value.messages[2].participantId).toBe(value.participants[0].id)
  })
  it('keeps type inference separate from user confirmation', () => {
    const text = [header('Aster: First.'), header('Birch: Second.')].join('\n')
    const value = conversation(parseWhatsAppChat(text, { ...OPTIONS, conversationType: { mode: 'confirmed', value: 'group' } }))
    expect(value.type).toEqual({ inference: { value: 'personal', basis: 'sender-label-count' }, confirmation: 'group' })
  })
  it('summarizes missing timezone once and freezes only owned data', () => {
    const mutableOptions = structuredClone(OPTIONS)
    const result = parseWhatsAppChat(Array.from({ length: 50 }, (_, i) => header('Aster: Line ' + i)).join('\n'), mutableOptions)
    expect(codes(result).filter(code => code === 'MISSING_TIMEZONE')).toHaveLength(1)
    expect(Object.isFrozen(result)).toBe(true)
    expect(Object.isFrozen(conversation(result).messages[0].content)).toBe(true)
    expect(Object.isFrozen(mutableOptions)).toBe(false)
  })
})

describe('runtime invariant protection', () => {
  it('detects corrupted indices, references, counts and exclusion spans', () => {
    const original = parseWhatsAppChat(header('Aster: \u200eimage omitted'), OPTIONS)
    const brokenIndex = structuredClone(original)
    Object.assign(conversation(brokenIndex).messages[0].source, { recordIndex: 9 })
    expect(validateParseResult(brokenIndex)).toBe(false)
    const brokenParticipant = structuredClone(original)
    Object.assign(conversation(brokenParticipant).messages[0], { participantId: 'participant:99' })
    expect(validateParseResult(brokenParticipant)).toBe(false)
    const brokenCounts = structuredClone(original)
    Object.assign(brokenCounts.inspection, { detectedRecords: 2 })
    expect(validateParseResult(brokenCounts)).toBe(false)
    const brokenSpan = structuredClone(original)
    Object.assign(conversation(brokenSpan).messages[0].content.exclusions[0].span, { end: 999 })
    expect(validateParseResult(brokenSpan)).toBe(false)
  })
  it('reconciles many generated synthetic messages', () => {
    const result = parseWhatsAppChat(Array.from({ length: 1000 }, (_, i) => header(`${i % 2 ? 'Aster' : 'Birch'}: Synthetic ${i}`)).join('\r\n'), OPTIONS)
    expect(result.inspection).toMatchObject({ detectedRecords: 1000, participantMessages: 1000, participantLabels: 2, unknownRecords: 0 })
    expect(validateParseResult(result)).toBe(true)
    expect(conversation(result).messages[999].content.text).toBe('Synthetic 999')
  })
})

describe('adversarial synthetic regressions', () => {
  it('retains bracketed dates without clocks as ordinary continuation text', () => {
    const result = parseWhatsAppChat(header('Aster: Notes.') + '\n[17/02/26] An ordinary dated note.', OPTIONS)
    expect(result.status).toBe('success')
    expect(conversation(result).messages[0].content.text).toBe('Notes.\n[17/02/26] An ordinary dated note.')
  })
  it('does not lose a final blank continuation line', () => {
    const result = parseWhatsAppChat(header('Aster: Notes.') + '\n\n', OPTIONS)
    expect(conversation(result).messages[0].content.text).toBe('Notes.\n')
    expect(result.inspection).toMatchObject({ physicalLines: 2, multilineRecords: 1 })
  })
  it('isolates malformed alphabetic clock fields after a supported record', () => {
    const result = parseWhatsAppChat(header('Aster: Notes.') + '\n[17/02/26, 9:xx:00\u202fAM] Aster: Broken clock.', OPTIONS)
    expect(conversation(result).messages[1]).toMatchObject({ category: 'unknown', timestamp: { status: 'missing' } })
  })
  it('keeps century and date confirmations together without synthetic years', () => {
    const result = parseWhatsAppChat(header('Aster: Notes.', '9:00:00', '03/04/26'))
    expect(result.status).toBe('requires-confirmation')
    expect(codes(result)).toContain('AMBIGUOUS_YEAR')
    expect(codes(result)).toContain('AMBIGUOUS_DATE_FORMAT')
    expect(result).not.toHaveProperty('partialConversation')
  })
  it('does not infer locale from a calendar-invalid date', () => {
    const result = parseWhatsAppChat([header('Aster: First.', '9:00:00', '03/04/26'), header('Birch: Invalid.', '9:01:00', '31/02/26')].join('\n'), { ...OPTIONS, dateConvention: 'auto' })
    expect(result.status).toBe('requires-confirmation')
    expect(codes(result)).toContain('AMBIGUOUS_DATE_FORMAT')
    expect(codes(result)).toContain('INVALID_TIMESTAMP')
  })
  it('handles many delimiter candidates without inventing a sender', () => {
    const result = parseWhatsAppChat(header('Fable: ' + 'segment: '.repeat(3000) + 'end'), OPTIONS)
    expect(result.status).toBe('requires-confirmation')
    expect(conversation(result).participants).toHaveLength(0)
    expect(validateParseResult(result)).toBe(true)
  })
  it('does not leak exception messages from hostile option objects', () => {
    const input = { get dateConvention() { throw new Error('FictionalSensitiveOption') } } as unknown as ParserOptions
    const result = parseWhatsAppChat(header('Aster: Notes.'), input)
    expect(codes(result)).toEqual(['INVALID_INPUT'])
    expect(JSON.stringify(result)).not.toContain('FictionalSensitiveOption')
  })
  it('reports false instead of throwing on malformed internal result shape', () => {
    expect(validateParseResult({} as Parameters<typeof validateParseResult>[0])).toBe(false)
  })
  it('returns invariant-valid results across deterministic synthetic variations', () => {
    const payloads = ['Notes: with: colons.', '\u200eimage omitted', '', '👩\u200d🚀 https://example.invalid', 'You deleted this message.', '\u200ehologram omitted']
    for (let trial = 0; trial < 30; trial++) {
      const lines = [header('Aster: Beginning.'), header('Birch: Beginning.')]
      for (let i = 0; i < 25; i++) {
        lines.push(header(`${i % 2 ? 'Aster' : 'Birch'}: ${payloads[(trial + i) % payloads.length]}`, `9:${String(i).padStart(2, '0')}:00`))
        if (i % 5 === 0) lines.push('A continuation: line.', '')
      }
      const result = parseWhatsAppChat(lines.join(trial % 2 ? '\n' : '\r\n'), OPTIONS)
      expect(codes(result)).not.toContain('INVARIANT_VIOLATION')
      expect(validateParseResult(result)).toBe(true)
    }
  })
})
