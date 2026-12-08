import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseWhatsAppChat } from '../index'
import { resolveSender, SenderLabels } from '../participants'
import { processChatFile } from '../../../processing'
import { conversation, OPTIONS } from './helpers'

const row = (body: string, date = '17/02/26') => `${date}, 9:00 am - ${body}`
const source = [row('Aster: Established'), row('Birch: Also established'), row('Fable: Lab: Unresolved one'), row('Fable: Lab: Unresolved one')].join('\n')

describe('safe sender resolution and non-blocking exclusions', () => {
  it('resolves a unique established label from later records at an exact delimiter boundary', () => {
    const r = parseWhatsAppChat([row('Aster: Topic: Value'), row('Aster: Establish label')].join('\n'), OPTIONS)
    expect(r.status).toBe('success')
    expect(conversation(r).messages[0]).toMatchObject({ category: 'participant-message', participantId: 'participant:0', content: { text: 'Topic: Value' } })
  })
  it('does not prefer a longer identity when two established prefixes are valid', () => {
    const labels = new SenderLabels()
    labels.add('Aster'); labels.add('Aster: Lab')
    expect(resolveSender('Aster: Lab: Sample', labels)).toEqual({ status: 'ambiguous', candidates: [{ start: 0, end: 5 }, { start: 0, end: 10 }] })
    expect(resolveSender('Aster-X: Topic: Value', labels).status).toBe('ambiguous')
    expect(resolveSender('Aster:No boundary', labels).status).toBe('absent')
    expect(resolveSender('Aster:', labels)).toEqual({ status: 'resolved', label: 'Aster', bodyStart: 6 })
  })
  it('does not turn repetition or formatting similarity into identity evidence', () => {
    const r = parseWhatsAppChat(source, OPTIONS), c = conversation(r)
    expect(r.status).toBe('success-with-warnings')
    expect(c.participants).toHaveLength(2)
    for (const m of c.messages.slice(2)) {
      expect(m).toMatchObject({ category: 'unknown', classification: { reason: 'ambiguous-sender' }, content: { text: row('Fable: Lab: Unresolved one'), scope: 'unresolved-record' } })
      expect(m).not.toHaveProperty('participantId')
      expect(m.diagnosticIds.length).toBeGreaterThan(0)
    }
    expect(r.diagnostics.warnings.filter(d => d.code === 'AMBIGUOUS_SENDER_DELIMITER')).toHaveLength(2)
    expect(r.diagnostics.ambiguities).toHaveLength(0)
    expect(r).not.toHaveProperty('confirmations')
  })
  it('still blocks genuine date ambiguity with sender warnings preserved', () => {
    const r = parseWhatsAppChat(source.replaceAll('17/02', '03/04'), { ...OPTIONS, dateConvention: 'auto' })
    expect(r.status).toBe('requires-confirmation')
    if (r.status !== 'requires-confirmation') throw Error('Expected date confirmation')
    expect(r.confirmations.map(q => q.kind)).toEqual(['date-convention'])
    expect(r.diagnostics.warnings.filter(d => d.code === 'AMBIGUOUS_SENDER_DELIMITER')).toHaveLength(2)
    expect(r.partialConversation?.messages).toHaveLength(4)
  })
  it.each(['txt', 'zip'])('completes %s processing with visible warning and unattributed records excluded', async extension => {
    const bytes = extension === 'zip' ? zipSync({ 'chat.txt': strToU8(source) }) : strToU8(source)
    const r = await processChatFile({ name: `synthetic.${extension}`, bytes }, { parser: OPTIONS })
    expect(r.status).toBe('analyzed')
    if (r.status !== 'analyzed' || r.analytics.status !== 'success') throw Error('Expected analytics')
    expect(r.analytics.report.overview).toMatchObject({ records: 4, participantCount: 2, totalMessages: 2, unknownRecords: 2 })
    expect(r.importDiagnostics).toContainEqual(expect.objectContaining({ code: 'UNRESOLVED_SENDERS', severity: 'warning', occurrences: 2 }))
    expect(r.participantNames).toEqual({ 'participant:0': 'Aster', 'participant:1': 'Birch' })
  })
})
