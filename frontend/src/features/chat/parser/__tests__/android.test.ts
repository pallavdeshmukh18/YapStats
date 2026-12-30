import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import android from '../../__fixtures__/android-chat.txt?raw'
import { DEFAULT_PARSER_OPTIONS, SOURCE_FORMAT_IDS } from '../../constants'
import { ingestChatFile } from '../../ingestion'
import { processChatFile } from '../../../processing'
import { analyzeConversation, validateAnalyticsReport } from '../../../analytics/engine'
import { parseWhatsAppChat } from '../index'
import { validateParseResult } from '../invariants'
import { codes, conversation, header, lexical, OPTIONS } from './helpers'

const line = (body: string, clock = '9:00\u202fam', date = '17/02/26') => `${date}, ${clock} - ${body}`

describe('Android export compatibility', () => {
  it('matches an independently authored fixture ledger without inventing members from events', () => {
    const r = parseWhatsAppChat(android, OPTIONS), c = conversation(r)
    expect(r.inspection).toMatchObject({ detectedRecords: 16, physicalLines: 19, participantLabels: 2,
      participantMessages: 8, systemEvents: 7, unknownRecords: 1, mediaRecords: 1,
      emptyParticipantMessages: 1, multilineRecords: 1, unassignedLines: 0 })
    expect(c.participants.map(p => p.originalSenderLabel)).toEqual(['Aster', 'Birch'])
    expect(c.messages.map(m => m.category)).toEqual([
      'system-event', 'system-event', 'system-event', 'participant-message', 'participant-message',
      'participant-message', 'participant-message', 'participant-message', 'system-event', 'system-event',
      'system-event', 'system-event', 'unknown', 'participant-message', 'participant-message', 'participant-message',
    ])
    expect(c.messages[3].content.text).toBe('Synthetic launch checklist:\nBring a notebook.\n\nKeep 👩‍🚀 together.')
    expect(c.messages[4]).toMatchObject({ payload: { kind: 'media', media: { type: 'unspecified' } } })
    expect(c.messages[5]).toMatchObject({ payload: { kind: 'deleted' } })
    expect(c.messages[6]).toMatchObject({ payload: { kind: 'deleted' } })
    expect(c.messages[12].content.scope).toBe('unresolved-record')
    expect(c.messages[13].content.text).toBe('I added a notebook.')
    expect(c.source.format).toMatchObject({ id: SOURCE_FORMAT_IDS.ANDROID_NUMERIC, timestampPrecision: 'minute', dateConvention: 'DMY' })
    expect(c.source.platform).toEqual({ status: 'unknown' })
    expect(codes(r)).toEqual(expect.arrayContaining(['UNKNOWN_RECORD', 'DUPLICATE_LOOKING_RECORD', 'BACKWARD_TIMESTAMP']))
    expect(validateParseResult(r)).toBe(true)
    const a = analyzeConversation(c)
    expect(a.status).toBe('success')
    if (a.status !== 'success') throw Error('Expected analytics')
    expect(validateAnalyticsReport(a.report)).toBe(true)
    expect(a.report.overview.totalMessages).toBe(8)
    expect(a.report.media.total).toBe(1)
    expect(a.report.dynamics.impreciseGapsExcluded).toBeGreaterThan(0)
  })

  it.each(['am', 'AM', 'Am', 'aM', 'pm', 'PM', 'Pm', 'pM'])('accepts AM/PM casing %s', period => {
    const t = conversation(parseWhatsAppChat(line('Aster: Sample', `12:05 ${period}`), OPTIONS)).messages[0].timestamp
    expect(t).toMatchObject({ status: 'valid', local: { time: { hour: period.toLowerCase() === 'am' ? 0 : 12, minute: 5, precision: 'minute' } } })
    if (t.status === 'valid') expect(t.local.time).not.toHaveProperty('second')
  })
  it.each([' ', '\u00a0', '\u202f', ''])('accepts structural meridiem spacing %j', space => {
    expect(conversation(parseWhatsAppChat(line('Aster: Sample', `9:05${space}PM`), OPTIONS)).messages[0].timestamp).toMatchObject({ status: 'valid', local: { time: { hour: 21 } } })
  })
  it.each(['\n', '\r\n', '\r'])('preserves mixed Unicode/body content with %j boundaries', ending => {
    const text = '\uFEFF\u200e\u200f' + [line('Aster: \u2068fiction\u2069 👩‍🚀'), 'Continuation', '', line('Birch: Reply')].join(ending)
    const c = conversation(parseWhatsAppChat(text, OPTIONS))
    expect(c.messages[0].content.text).toBe('\u2068fiction\u2069 👩‍🚀\nContinuation\n')
    expect(c.messages[0].source.lines).toEqual({ start: 1, end: 3 })
  })
  it('preserves four-digit years, seconds and explicit 24-hour clock without century confirmation', () => {
    const r = parseWhatsAppChat(line('Aster: Sample', '23:05:06', '17/2/2026'), { ...DEFAULT_PARSER_OPTIONS, timeConvention: '24-hour' })
    expect(r.status).toBe('success')
    expect(conversation(r).messages[0].timestamp).toMatchObject({ status: 'valid', local: { date: { year: 2026, month: 2, day: 17 }, time: { hour: 23, second: 6, precision: 'second' } } })
    expect(conversation(r).source.format).toMatchObject({ yearResolution: { kind: 'four-digit-source' } })
  })
  it('retains minute precision in fixed-offset instant intervals', () => {
    const c = conversation(parseWhatsAppChat(line('Aster: Sample', '00:00', '1/1/1970'), {
      ...OPTIONS, timezone: { mode: 'selected', value: { kind: 'fixed-offset', offsetMinutes: 0, evidence: 'user-confirmed' } },
    }))
    expect(c.messages[0].timestamp).toMatchObject({ context: { instant: { value: { precision: 'minute', startEpochMilliseconds: 0, endEpochMillisecondsExclusive: 60000 } } } })
  })
  it('retains date/century confirmation and resolves MDY by explicit retry', () => {
    const text = line('Aster: Sample', '9:05 pm', '3/4/26')
    const first = parseWhatsAppChat(text)
    expect(first.status).toBe('requires-confirmation')
    expect(codes(first)).toEqual(expect.arrayContaining(['AMBIGUOUS_DATE_FORMAT', 'AMBIGUOUS_YEAR']))
    const second = parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'auto' })
    expect(second.status).toBe('requires-confirmation')
    const t = conversation(parseWhatsAppChat(text, { ...OPTIONS, dateConvention: 'MDY' })).messages[0].timestamp
    expect(t).toMatchObject({ status: 'valid', local: { date: { month: 3, day: 4 } } })
  })
  it.each(['13:01 am', '0:01 PM', '24:00', '9:60 pm', '9:00:60 pm'])('retains invalid clock %s', clock => {
    const r = parseWhatsAppChat(line('Aster: Sample', clock), OPTIONS)
    expect(codes(r)).toContain('INVALID_TIMESTAMP')
    expect(conversation(r).messages[0].timestamp.status).toBe('invalid')
  })
  it('rejects incompatible profile/clock overrides and mixed source profiles', () => {
    expect(codes(parseWhatsAppChat(line('Aster: Sample'), { ...OPTIONS, format: SOURCE_FORMAT_IDS.BRACKETED_NUMERIC_12H_SECONDS }))).toContain('UNSUPPORTED_FORMAT')
    expect(codes(parseWhatsAppChat(line('Aster: Sample'), { ...OPTIONS, timeConvention: '24-hour' }))).toContain('UNSUPPORTED_FORMAT')
    expect(codes(parseWhatsAppChat(line('Aster: Sample') + '\n' + header('Birch: Other'), OPTIONS))).toContain('UNSUPPORTED_FORMAT')
  })
  it('does not classify quoted phrases as metadata or infer unknown event participants', () => {
    for (const body of ['I saw <Media omitted> yesterday', 'Quote: This message was deleted', 'Aster added Birch', 'Aster pinned a message.']) {
      expect(conversation(parseWhatsAppChat(line('Cedar: ' + body) + '\n' + line('Cedar: Known'), OPTIONS)).messages[0]).toMatchObject({ category: 'participant-message', payload: { kind: 'text' } })
    }
    expect(conversation(parseWhatsAppChat(line('Unknown unverified notice'), OPTIONS)).participants).toHaveLength(0)
    expect(parseWhatsAppChat(line('Aster: Lab: Ambiguous'), OPTIONS).status).toBe('success-with-warnings')
  })
  it('isolates malformed Android headers and conflicting deleted/edit markers', () => {
    const r = parseWhatsAppChat([line('Aster: First'), '17/02/26, 9:01 am Aster: Missing hyphen', line('Aster: This message was deleted<This message was edited>')].join('\n'), OPTIONS)
    expect(conversation(r).messages).toHaveLength(3)
    expect(conversation(r).messages[1]).toMatchObject({ category: 'unknown', timestamp: { status: 'missing' } })
    expect(conversation(r).messages[2].category).toBe('unknown')
    expect(codes(r)).toContain('UNKNOWN_RECORD')
  })
  it('preserves generic media captions and excludes only the placeholder', () => {
    const r = parseWhatsAppChat(line('Aster: \u200e<Media omitted>') + '\nA synthetic caption 👩‍🚀', OPTIONS)
    expect(conversation(r).messages[0]).toMatchObject({ payload: { kind: 'media', media: { type: 'unspecified' } } })
    expect(lexical(r)).toBe('\nA synthetic caption 👩‍🚀')
  })
  it.each([
    ['Aster changed their phone number to a new number. Message or add the new number', 'security-notification'],
    ['Aster changed the group name from "Before" to "After".', 'group-metadata-changed'],
    ['Aster created group "Trip: Goa".', 'group-metadata-changed'],
    ['Aster changed the group name from Old: v1 to New: v2.', 'group-metadata-changed'],
    ["Aster changed this group's settings to allow all members to invite people to this group using a group link.", 'admin-related'],
    ['Aster turned off admin approval to join this group.', 'admin-related'],
    ['Only admins can message this group.', 'admin-related'],
    ['~\u202fBirch was added.', 'participant-joined'],
  ])('recognizes senderless event %s without creating participants', (body, type) => {
    const c = conversation(parseWhatsAppChat(line(body), OPTIONS))
    expect(c.messages[0]).toMatchObject({ category: 'system-event', event: { type } })
    expect(c.participants).toHaveLength(0)
  })
  it('recognizes multiline Android system events and keeps authored messages quoting colon events', () => {
    const text = [
      line('Aster changed the group description'),
      'Check the rules here',
      line('Cedar: Aster created group "Trip: Goa"'),
      line('Cedar: Aster changed the group name from Old: v1 to New: v2'),
      line('Cedar: Known'),
    ].join('\n')
    const c = conversation(parseWhatsAppChat(text, OPTIONS))
    expect(c.participants.map(p => p.originalSenderLabel)).toEqual(['Cedar'])
    expect(c.messages[0]).toMatchObject({ category: 'system-event', event: { type: 'group-metadata-changed' } })
    expect(c.messages[1]).toMatchObject({ category: 'participant-message', payload: { kind: 'text' } })
    expect(c.messages[2]).toMatchObject({ category: 'participant-message', payload: { kind: 'text' } })
  })
  it('processes Android through the same analytics pipeline and detects mixed ZIP candidates', async () => {
    const result = await processChatFile({ name: 'synthetic.txt', bytes: strToU8(android) }, { parser: OPTIONS })
    expect(result.status).toBe('analyzed')
    if (result.status === 'analyzed' && result.analytics.status === 'success') expect(result.analytics.report.overview.totalMessages).toBe(8)
    const archive = { name: 'synthetic.zip', bytes: zipSync({ 'android.txt': strToU8(android), 'ios.txt': strToU8(header('Cedar: Sample')) }) }
    const selection = await ingestChatFile(archive, { parser: OPTIONS })
    expect(selection.status).toBe('selection-required')
    if (selection.status === 'selection-required') expect(selection.candidates).toHaveLength(2)
  })
  it.each(['txt', 'zip'])('ingests synthetic Android %s with the existing confirmation retry', async extension => {
    const text = android.replaceAll('17/02', '03/04')
    const bytes = extension === 'zip' ? zipSync({ 'WhatsApp Chat/chat.txt': strToU8(text), 'attachment.jpg': new Uint8Array([0]) }) : strToU8(text)
    const input = { name: `synthetic.${extension}`, bytes }
    const first = await ingestChatFile(input)
    expect(first.status).toBe('requires-confirmation')
    const retry = await ingestChatFile(input, { parser: { ...OPTIONS, dateConvention: 'DMY' }, conversationId: first.conversationId })
    expect(retry.status).toBe('success-with-warnings')
    if (retry.status !== 'success-with-warnings') throw Error('Expected ingestion')
    expect(retry.parseResult.inspection).toMatchObject({ detectedRecords: 16, participantLabels: 2, mediaRecords: 1 })
  })
})
