import { describe, expect, it } from 'vitest'
import { calculateAwards } from '../modules/awards'
import { DEFAULT_ANALYTICS_OPTIONS } from '../options'
import { AWARD_IDS } from '../types'
import { available } from '../common'
import { chat, record, report } from './helpers'
const permissive = { ...DEFAULT_ANALYTICS_OPTIONS.awards, minMessages: 1, minTextMessages: 1, minEvents: 1, minGapSamples: 1, minActiveDays: 1 }
describe('all eleven deterministic awards', () => {
  it('requires evidence and honors ties without arbitrary winners', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'same'), record(17, '1:00:10', 'Birch', 'same')]))
    expect(r.awards).toEqual([])
    const awards = calculateAwards(r.participants, permissive)
    expect(awards.find(a => a.id === 'certified-yapper')?.recipients).toEqual(['participant:0', 'participant:1'])
    expect(awards.find(a => a.id === 'rapid-responder')?.recipients).toEqual(['participant:1'])
    expect(awards.some(a => a.id === 'media-dealer')).toBe(false)
  })
  it('covers every award with exact supporting metrics and eligibility', () => {
    const r = report(chat([record(17, '1:00:00', 'Aster', 'same')]))
    const p = r.participants[0]
    const enriched = { ...p, messages: 30, text: { ...p.text, messages: 20, averageCharacters: available(20) }, emoji: { ...p.emoji, occurrences: 7 }, media: { ...p.media, total: 5 }, links: { ...p.links, messages: 1, occurrences: 9 }, activity: { ...p.activity, hourly: Array.from({ length: 24 }, () => 3) }, dynamics: { ...p.dynamics, sessionInitiations: 4, turnGaps: { ...p.dynamics.turnGaps, samples: 6, medianMs: available(0) }, consecutive: { ...p.dynamics.consecutive, extraMessages: 8 } } }
    const awards = calculateAwards([enriched], permissive)
    expect(awards.map(a => a.id)).toEqual(AWARD_IDS)
    expect(awards.every(a => a.explanation && a.eligibility && a.recipients.length === 1)).toBe(true)
    expect(awards.find(a => a.id === 'link-dealer')?.metric.value).toBe(9)
    expect(awards.find(a => a.id === 'rapid-responder')?.metric.value).toBe(0)
    expect(calculateAwards([enriched], { ...permissive, disabled: [...AWARD_IDS] })).toEqual([])
  })
})
