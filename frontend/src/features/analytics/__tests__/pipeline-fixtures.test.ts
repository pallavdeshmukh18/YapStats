import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { FIXTURE_EXPECTATIONS } from '../../chat/__fixtures__/expected-results'
import personal from '../../chat/__fixtures__/personal-chat.txt?raw'
import group from '../../chat/__fixtures__/group-chat.txt?raw'
import edge from '../../chat/__fixtures__/edge-cases.txt?raw'
import events from '../../chat/__fixtures__/hypothetical/group-events.txt?raw'
import dates from '../../chat/__fixtures__/hypothetical/ambiguous-dates.txt?raw'
import minutes from '../../chat/__fixtures__/hypothetical/minute-24h.txt?raw'
import { processChatFile } from '../../processing/pipeline'
import { chat, record, report } from './helpers'
const inputs: Record<string, string> = { 'personal-chat.txt': personal, 'group-chat.txt': group, 'edge-cases.txt': edge, 'hypothetical/group-events.txt': events, 'hypothetical/ambiguous-dates.txt': dates, 'hypothetical/minute-24h.txt': minutes }
describe('all synthetic fixtures through TXT and ZIP pipelines', () => {
  for (const fixture of FIXTURE_EXPECTATIONS) for (const zipped of [false, true]) it(`${fixture.file} ${zipped ? 'ZIP' : 'TXT'}`, async () => {
    const bytes = strToU8(inputs[fixture.file]), result = await processChatFile({ name: zipped ? 'synthetic.zip' : 'synthetic.txt', bytes: zipped ? zipSync({ 'chat.txt': bytes }) : bytes }, { parser: fixture.options, requireConversationTypeConfirmation: false })
    if (fixture.targetStatus === 'success' || fixture.targetStatus === 'success-with-warnings') {
      expect(result.status).toBe('analyzed'); if (result.status !== 'analyzed') return
      expect(result.analytics.status).toBe('success'); if (result.analytics.status !== 'success') return
      expect(result.analytics.report.overview).toMatchObject({ totalMessages: fixture.counts.participantMessages, participantCount: fixture.counts.participants, systemEvents: fixture.counts.systemEvents, mediaMessages: fixture.counts.mediaRecords })
    } else {
      expect(result.status).toBe('import-result'); if (result.status !== 'import-result') return
      expect(result.importResult.status).toBe(fixture.targetStatus)
    }
  })
  it('interrupts dynamics on unknown records and unassigned fragments', () => {
    const c = chat([record(17, '1:00:00', 'Aster', 'a'), record(17, '1:00:10', 'Birch', 'b'), record(17, '1:00:20', 'Aster', 'c')])
    const unknown = { ...c.messages[1], category: 'unknown' as const, classification: { status: 'unresolved' as const, reason: 'unsupported-record' as const }, payload: undefined, event: undefined }
    const r = report({ ...c, messages: [c.messages[0], unknown, c.messages[2]] })
    expect(r.overview).toMatchObject({ totalMessages: 2, unknownRecords: 1 }); expect(r.dynamics.turnGaps.samples).toBe(0)
    const fragmented = report({ ...c, unassignedFragments: [{ lines: { start: 2, end: 2 }, text: 'Synthetic undecidable fragment' }] })
    expect(fragmented.diagnostics.some(d => d.code === 'UNASSIGNED_LINES')).toBe(true)
    expect(fragmented.dynamics.sessions.length).toBe(2)
  })
})
