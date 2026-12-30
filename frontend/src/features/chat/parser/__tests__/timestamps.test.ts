import { describe, expect, it } from 'vitest'
import { DEFAULT_PARSER_OPTIONS } from '../../constants'
import { parseWhatsAppChat } from '../index'
import { OPTIONS, header, conversation, codes } from './helpers'

describe('timestamps, ambiguity and timezone evidence', () => {
  it('requires a century without inventing concrete candidate years', () => {
    const result = parseWhatsAppChat(header('Aster: sample'), DEFAULT_PARSER_OPTIONS)
    expect(result.status).toBe('requires-confirmation')
    expect(codes(result)).toContain('AMBIGUOUS_YEAR')
    expect(result).not.toHaveProperty('partialConversation')
    expect(result).not.toHaveProperty('conversation')
  })
  it('keeps both date interpretations and resolves through an explicit retry', () => {
    const text = header('Aster: sample', '9:00:00', '03/04/26')
    const first = parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'auto' }, { conversationId: 'conversation:retry' })
    expect(first.status).toBe('requires-confirmation')
    const timestamp = conversation(first).messages[0].timestamp
    expect(timestamp.status).toBe('ambiguous')
    if (timestamp.status === 'ambiguous') expect(timestamp.candidates.map(value => value.date)).toEqual([
      { year: 2026, month: 4, day: 3 }, { year: 2026, month: 3, day: 4 },
    ])
    const retry = parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'MDY' }, { conversationId: 'conversation:retry' })
    expect(retry.status).toBe('success')
    expect(conversation(retry).id).toBe(conversation(first).id)
    expect(conversation(retry).messages[0].id).toBe('record:0')
  })
  it('uses whole-file unambiguous date evidence', () => {
    const text = `${header('Aster: first', '9:00:00', '03/04/26')}\n${header('Birch: second', '9:00:00', '17/04/26')}`
    const result = parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'auto' })
    expect(result.status).toBe('success')
    expect(conversation(result).source.format).toMatchObject({ dateConvention: 'DMY' })
  })
  it('supports tested numeric MDY and detects contradictory locale evidence', () => {
    const first = header('Aster: sample', '9:00:00', '02/17/26')
    expect(conversation(parseWhatsAppChat(first, { ...OPTIONS, dateConvention: 'auto' })).source.format).toMatchObject({ dateConvention: 'MDY' })
    const conflict = parseWhatsAppChat(`${first}\n${header('Birch: other', '9:01:00', '18/02/26')}`, { ...OPTIONS, dateConvention: 'auto' })
    expect(conflict.status).toBe('requires-confirmation')
  })
  it.each([
    ['29/02/24', 2000, 'valid'], ['29/02/00', 2000, 'valid'], ['29/02/00', 1900, 'invalid'],
    ['29/02/26', 2000, 'invalid'], ['31/04/26', 2000, 'invalid'], ['00/02/26', 2000, 'invalid'],
  ] as const)('validates Gregorian date %s in century %s', (date, century, status) => {
    const result = parseWhatsAppChat(header('Aster: sample', '9:00:00', date), { ...OPTIONS, twoDigitYear: { mode: 'confirmed-century', century } })
    expect(conversation(result).messages[0].timestamp.status).toBe(status)
  })
  it.each(['0:00:00', '13:00:00', '9:60:00', '9:00:60'])('retains invalid clock %s with diagnostics', time => {
    const result = parseWhatsAppChat(header('Aster: sample', time), OPTIONS)
    expect(conversation(result).messages[0].timestamp.status).toBe('invalid')
    expect(codes(result)).toContain('INVALID_TIMESTAMP')
    expect(conversation(result).importedDateRange.status).toBe('none')
  })
  it.each([['AM', 0], ['PM', 12]] as const)('normalizes 12 %s correctly', (period, hour) => {
    const timestamp = conversation(parseWhatsAppChat(header('Aster: sample', '12:05:06', '17/02/26', period), OPTIONS)).messages[0].timestamp
    if (timestamp.status !== 'valid') throw new Error('Expected a valid timestamp')
    expect(timestamp.local.time).toEqual({ hour, minute: 5, second: 6, precision: 'second' })
    expect(timestamp.context).toEqual({ status: 'unknown' })
    expect(timestamp.originalText).toBe('[17/02/26, 12:05:06\u202f' + period + ']')
  })
  it('converts only explicitly selected fixed offsets using calendar arithmetic', () => {
    const result = parseWhatsAppChat(header('Aster: sample', '12:00:00', '01/01/70', 'AM'), {
      ...OPTIONS, twoDigitYear: { mode: 'confirmed-century', century: 1900 },
      timezone: { mode: 'selected', value: { kind: 'fixed-offset', offsetMinutes: 330, evidence: 'user-confirmed' } },
    })
    expect(conversation(result).messages[0].timestamp).toMatchObject({ context: { status: 'known', instant: { status: 'resolved', value: { precision: 'second', epochMilliseconds: -19800000 } } } })
    expect(codes(result)).not.toContain('MISSING_TIMEZONE')
  })
  it('retains IANA evidence without guessing DST offsets or instants', () => {
    const timestamp = conversation(parseWhatsAppChat(header('Aster: sample'), {
      ...OPTIONS, timezone: { mode: 'selected', value: { kind: 'iana', name: 'America/New_York', evidence: 'user-confirmed' } },
    })).messages[0].timestamp
    expect(timestamp).toMatchObject({ context: { status: 'known', instant: { status: 'unresolved', reason: 'not-converted' } } })
  })
  it('rejects invalid timezone options', () => {
    const result = parseWhatsAppChat(header('Aster: sample'), {
      ...OPTIONS, timezone: { mode: 'selected', value: { kind: 'iana', name: 'Not/A_Zone', evidence: 'user-confirmed' } },
    })
    expect(codes(result)).toEqual(['INVALID_TIMEZONE'])
  })
  it('accepts single-digit day and month in bracketed iOS exports', () => {
    const text = header('Aster: sample', '9:05:12', '1/17/26', 'AM')
    const result = parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'auto' })
    expect(result.status).toBe('success')
    expect(conversation(result).source.format).toMatchObject({ dateConvention: 'MDY' })
    const timestamp = conversation(result).messages[0].timestamp
    if (timestamp.status !== 'valid') throw new Error('Expected a valid timestamp')
    expect(timestamp.local.date).toEqual({ year: 2026, month: 1, day: 17 })
    expect(timestamp.originalText).toBe('[1/17/26, 9:05:12\u202fAM]')
  })
})
