import { describe, expect, it } from 'vitest'
import { FIXTURE_EXPECTATIONS } from '../../__fixtures__/expected-results'
import { parseWhatsAppChat } from '../index'
import { validateParseResult } from '../invariants'
import personal from '../../__fixtures__/personal-chat.txt?raw'
import group from '../../__fixtures__/group-chat.txt?raw'
import edge from '../../__fixtures__/edge-cases.txt?raw'
import groupEvents from '../../__fixtures__/hypothetical/group-events.txt?raw'
import ambiguousDates from '../../__fixtures__/hypothetical/ambiguous-dates.txt?raw'
import minuteClock from '../../__fixtures__/hypothetical/minute-24h.txt?raw'

const INPUTS = {
  'personal-chat.txt': personal, 'group-chat.txt': group, 'edge-cases.txt': edge,
  'hypothetical/group-events.txt': groupEvents, 'hypothetical/ambiguous-dates.txt': ambiguousDates,
  'hypothetical/minute-24h.txt': minuteClock,
} as const

describe('manually authored Phase 1.2 acceptance targets', () => {
  for (const fixture of FIXTURE_EXPECTATIONS) {
    it(fixture.file, () => {
      const input = INPUTS[fixture.file]
      const result = parseWhatsAppChat(input, fixture.options, {
        filename: fixture.file, fileSizeBytes: new TextEncoder().encode(input).length, encoding: 'utf-8', conversationId: 'conversation:fixture',
      })
      expect(result.status).toBe(fixture.targetStatus)
      const codes = Object.values(result.diagnostics).flat().map(diagnostic => diagnostic.code).sort()
      expect(codes).toEqual([...fixture.diagnosticCodes].sort())
      expect(validateParseResult(result)).toBe(true)
      if (fixture.targetStatus === 'failure') {
        expect(result.inspection.status).toBe('unavailable')
        return
      }
      const conversation = result.status === 'success' || result.status === 'success-with-warnings'
        ? result.conversation : result.partialConversation
      if (!conversation || result.inspection.status !== 'available') throw new Error('Expected inspected fixture')
      const stats = result.inspection
      expect({
        physicalLines: stats.physicalLines, records: stats.detectedRecords, participants: stats.participantLabels,
        participantMessages: stats.participantMessages, systemEvents: stats.systemEvents,
        mediaRecords: stats.mediaRecords, unknownRecords: stats.unknownRecords,
        emptyMessages: stats.emptyParticipantMessages, multilineRecords: stats.multilineRecords, unassignedLines: stats.unassignedLines,
      }).toEqual(fixture.counts)
      for (const expected of fixture.records) {
        const message = conversation.messages[expected.index]
        expect(message.source).toEqual({ recordIndex: expected.index, lines: expected.lines })
        expect(message.timestamp.status).toBe(expected.timestamp)
        expect(message.category).toBe(expected.category)
        const sender = conversation.participants.find(participant => participant.id === message.participantId)
        expect(sender?.originalSenderLabel).toBe('sender' in expected ? expected.sender : undefined)
        if (message.category === 'participant-message' && expected.category === 'participant-message') {
          expect(message.payload.kind).toBe(expected.kind)
          if (message.payload.kind === 'media') expect(message.payload.media.type).toBe('media' in expected ? expected.media : undefined)
        }
        if (message.category === 'system-event' && expected.category === 'system-event') expect(message.event.type).toBe(expected.event)
      }
    })
  }
})
