import type { Award, AwardId, AwardOptions, ParticipantStatistics } from '../types'

export function calculateAwards(participants: readonly ParticipantStatistics[], options: AwardOptions): Award[] {
  const result: Award[] = []
  const award = (id: AwardId, title: string, key: string, value: (p: ParticipantStatistics) => number | null, explanation: string, eligibility: string, direction: 'max' | 'min' = 'max') => {
    if (options.disabled.includes(id)) return
    const eligible = participants.filter(p => p.messages >= options.minMessages).map(p => ({ id: p.participantId, value: value(p) })).filter((p): p is { id: typeof p.id; value: number } => p.value !== null && Number.isFinite(p.value) && (direction === 'min' || p.value > 0))
    if (!eligible.length) return
    const best = direction === 'max' ? Math.max(...eligible.map(p => p.value)) : Math.min(...eligible.map(p => p.value))
    result.push({ id, title, recipients: eligible.filter(p => p.value === best).map(p => p.id), metric: { key, value: best, direction }, explanation, eligibility: `At least ${options.minMessages} authored messages; ${eligibility}` })
  }
  award('certified-yapper', 'Certified Yapper', 'messages', p => p.messages, 'Most authored message envelopes, including media, empty and deleted messages.', 'positive message count')
  award('essay-writer', 'Essay Writer', 'averageCharacters', p => p.text.messages >= options.minTextMessages && p.text.averageCharacters.status === 'available' ? p.text.averageCharacters.value : null, 'Highest average grapheme length of available text.', `${options.minTextMessages} text-bearing messages`)
  for (const [id, title, hours] of [['night-owl', 'Night Owl', options.nightHours], ['early-bird', 'Early Bird', options.earlyHours]] as const) award(id, title, 'hourlyMessages', p => { const n = hours.reduce((sum, h) => sum + p.activity.hourly[h], 0); return n >= options.minEvents ? n : null }, 'Most messages during the configured local hours.', `${options.minEvents} messages in hours ${hours.join(',')}`)
  award('conversation-starter', 'Conversation Starter', 'sessionInitiations', p => p.dynamics.sessionInitiations >= options.minEvents ? p.dynamics.sessionInitiations : null, 'Most known starts after the inactivity threshold; uncertain and initial boundaries excluded.', `${options.minEvents} known starts`)
  award('emoji-merchant', 'Emoji Merchant', 'emojiOccurrences', p => p.emoji.occurrences >= options.minEvents ? p.emoji.occurrences : null, 'Most emoji grapheme occurrences.', `${options.minEvents} occurrences`)
  award('media-dealer', 'Media Dealer', 'mediaMessages', p => p.media.total >= options.minEvents ? p.media.total : null, 'Most classified media messages.', `${options.minEvents} media messages`)
  award('link-dealer', 'Link Dealer', 'urlOccurrences', p => p.links.occurrences >= options.minEvents ? p.links.occurrences : null, 'Most valid URL occurrences, including repeated URLs.', `${options.minEvents} URL occurrences`)
  award('double-texter', 'Double Texter', 'extraMessages', p => p.dynamics.consecutive.extraMessages >= options.minEvents ? p.dynamics.consecutive.extraMessages : null, 'Most extra messages in consecutive same-sender runs within sessions.', `${options.minEvents} extra messages`)
  award('rapid-responder', 'Rapid Responder', 'medianTurnGapMs', p => p.dynamics.turnGaps.samples >= options.minGapSamples && p.dynamics.turnGaps.medianMs.status === 'available' ? p.dynamics.turnGaps.medianMs.value : null, 'Lowest median observed incoming turn gap; this does not establish replies or read time.', `${options.minGapSamples} exact turn gaps`, 'min')
  award('streak-champion', 'Streak Champion', 'longestActiveStreak', p => p.activity.daily.length >= options.minActiveDays ? p.streaks.longestDays : null, 'Longest consecutive run of local dates with authored messages.', `${options.minActiveDays} active days`)
  return result
}
