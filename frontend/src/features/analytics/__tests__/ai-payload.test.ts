import { describe, expect, it } from 'vitest'
import { requestSchema, evidenceCatalog } from '../../../../../backend/src/validators/ai.schemas.js'
import { createAIPayload } from '../ai-payload'
import type { AIFeature } from '../ai-payload'
import { chat, record, report } from './helpers'
const synthetic = () => report(chat([record(17, '1:00:00', 'FictionalPrivateLabel', 'FictionalSecretBody https://example.com'), record(17, '1:00:10', 'Birch', 'Hello')]))
const consent = { aiProcessing: true, shareExcerpts: false }
describe('versioned AI payload adapter (actual backend schemas, no network)', () => {
  it.each<AIFeature>(['summary', 'participants', 'awards', 'roast', 'lore', 'wrapped'])('matches %s request and evidence contracts', feature => {
    const result = createAIPayload(synthetic(), feature, consent)
    expect(result.status).toBe('ready'); if (result.status !== 'ready') throw new Error('Expected local payload')
    expect(requestSchema(feature).safeParse(result.request).success).toBe(true)
    expect(result.evidenceReferences).toEqual(evidenceCatalog(result.request).map(e => e.id))
    expect(JSON.stringify(result.request)).not.toMatch(/FictionalPrivateLabel|FictionalSecretBody|record:|conversation:|participant:/u)
    expect(result.request.conversation.statistics).toEqual({ totalMessages: 2, participantCounts: [{ participantId: 'p1', messageCount: 1 }, { participantId: 'p2', messageCount: 1 }], activeDays: 1, mediaMessages: 0, linkMessages: 1 })
    expect(result.localParticipantMap).toEqual({ p1: 'participant:0', p2: 'participant:1' })
  })
  it('requires explicit consent and separately consented caller-selected excerpts', () => {
    const r = synthetic(), excerpts = [{ participantId: r.participants[0].participantId, text: 'Synthetic excerpt' }]
    expect(createAIPayload(r, 'summary', { ...consent, aiProcessing: false })).toEqual({ status: 'failure', code: 'CONSENT_REQUIRED' })
    expect(createAIPayload(r, 'summary', consent, { excerpts })).toEqual({ status: 'failure', code: 'EXCERPT_CONSENT_REQUIRED' })
    const result = createAIPayload(r, 'summary', { ...consent, shareExcerpts: true }, { excerpts })
    expect(result.status).toBe('ready'); if (result.status !== 'ready') return
    expect(requestSchema('summary').safeParse(result.request).success).toBe(true); expect(result.evidenceReferences.at(-1)).toBe('excerpts.e1')
  })
  it('enforces feature, excerpt, participant and UTF-8 payload limits without truncation', () => {
    const r = synthetic()
    expect(createAIPayload(r, 'awards', consent, { options: { count: 11 } }).status).toBe('failure')
    expect(createAIPayload(r, 'summary', consent, { maxBytes: 10 })).toEqual({ status: 'failure', code: 'PAYLOAD_LIMIT' })
    expect(createAIPayload(r, 'summary', { ...consent, shareExcerpts: true }, { excerpts: [{ participantId: 'participant:99', text: 'No reference' }] }).status).toBe('failure')
    expect(createAIPayload(r, 'summary', { ...consent, shareExcerpts: true }, { excerpts: [{ participantId: 'participant:0', text: 'x'.repeat(1001) }] }).status).toBe('failure')
    expect(createAIPayload({ ...r, media: { ...r.media, total: 999 } }, 'summary', consent).status).toBe('failure')
    expect(createAIPayload(r, 'summary', consent, { options: { constructor: 'unknown' } as never }).status).toBe('failure')
    expect(createAIPayload({ ...r, participants: [] }, 'summary', consent).status).toBe('failure')
  })
})
