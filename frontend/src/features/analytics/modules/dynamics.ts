import type { ParticipantId, ParticipantMessage } from '../../chat/types'
import { localSeconds } from '../../chat/parser/calendar'
import { available, unavailable, reference, updateHighlight } from '../common'
import type { AnalyticsOptions, CountDistribution, DynamicsStatistics, GapStatistics, Highlight, ParticipantDynamics, RunStatistics, SessionStatistics } from '../types'

export function distribution(values: readonly number[]): CountDistribution {
  const sorted = [...values].sort((a, b) => a - b), n = sorted.length
  const metric = (value: number) => n ? available(value) : unavailable<number>()
  return { samples: n, mean: metric(values.reduce((a, b) => a + b, 0) / n), median: metric(n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2), minimum: metric(sorted[0]), maximum: metric(sorted[n - 1]) }
}
export function gapStatistics(values: readonly number[]): GapStatistics {
  const d = distribution(values), sorted = [...values].sort((a, b) => a - b), edges = [0, 1000, 10000, 60000, 300000, 1800000, 21600000]
  return { samples: d.samples, meanMs: d.mean, medianMs: d.median, minimumMs: d.minimum, maximumMs: d.maximum,
    p90Ms: sorted.length ? available(sorted[Math.ceil(sorted.length * .9) - 1]) : unavailable(), p95Ms: sorted.length ? available(sorted[Math.ceil(sorted.length * .95) - 1]) : unavailable(),
    histogram: edges.map((fromMs, i) => ({ fromMs, toMs: edges[i + 1] ?? null, count: values.filter(value => value >= fromMs && (edges[i + 1] === undefined || value < edges[i + 1])).length })) }
}
type MutableRun = { runs: number; multiMessageRuns: number; extraMessages: number; longest: Highlight | null }
const runState = (): MutableRun => ({ runs: 0, multiMessageRuns: 0, extraMessages: 0, longest: null })
type Session = Omit<SessionStatistics, 'messages' | 'last' | 'durationMs' | 'rightCensored'> & { messages: number; last: SessionStatistics['last']; durationMs: SessionStatistics['durationMs']; rightCensored: boolean; participantMessages: Record<string, number> }
export class DynamicsAccumulator {
  readonly sessions: Session[] = []; readonly gaps: number[] = []; readonly runs = runState()
  readonly participants = new Map<ParticipantId, { gaps: number[]; initiations: number; participations: number; runs: MutableRun }>()
  eligible = 0; turns = 0; uncertainty = 0; backward = 0; imprecise = 0; highestParticipation: Highlight | null = null
  private previous: ParticipantMessage | null = null; private current: Session | null = null
  private runLength = 0; private runId = ''; private runParticipant: ParticipantId | null = null
  readonly options: AnalyticsOptions
  constructor(options: AnalyticsOptions, ids: readonly ParticipantId[]) { this.options = options; for (const id of ids) this.participants.set(id, { gaps: [], initiations: 0, participations: 0, runs: runState() }) }
  private finishRun() {
    if (!this.runLength || !this.runParticipant) return
    for (const state of [this.runs, this.participants.get(this.runParticipant)!.runs]) {
      state.runs++; state.multiMessageRuns += Number(this.runLength > 1); state.extraMessages += this.runLength - 1
      state.longest = updateHighlight(state.longest, this.runLength, this.runId, this.options.topN)
    }
    this.runLength = 0
  }
  barrier() { if (this.previous) { this.uncertainty++; this.finishRun(); if (this.current) this.current.rightCensored = true }; this.previous = null; this.current = null }
  add(message: ParticipantMessage) {
    this.eligible++
    const previous = this.previous, local = message.timestamp.status === 'valid' ? message.timestamp.local : null
    if (!local) return
    const time = localSeconds(local) * 1000
    let newSession = !previous, knownStart = false, gap = 0, exact = false
    if (previous && previous.timestamp.status === 'valid') {
      gap = time - localSeconds(previous.timestamp.local) * 1000
      exact = local.time.precision === 'second' && previous.timestamp.local.time.precision === 'second'
      const minGap = gap - (previous.timestamp.local.time.precision === 'minute' ? 59999 : 0)
      const maxGap = gap + (local.time.precision === 'minute' ? 59999 : 0)
      if (gap < 0 || minGap < 0 || (minGap < this.options.sessionInactivityThresholdMs && maxGap >= this.options.sessionInactivityThresholdMs)) {
        this.backward++; this.barrier(); newSession = true
      } else if (minGap >= this.options.sessionInactivityThresholdMs) { newSession = true; knownStart = true; if (this.current) this.current.rightCensored = false }
    }
    if (newSession) {
      this.finishRun()
      this.current = { id: `session:${this.sessions.length + 1}`, messages: 0, first: reference(message), last: reference(message), durationMs: unavailable(), leftCensored: !knownStart, rightCensored: true, initiator: knownStart ? message.participantId : null, participantMessages: Object.create(null) as Record<string, number> }
      this.sessions.push(this.current)
      if (knownStart) this.participants.get(message.participantId)!.initiations++
    }
    const session = this.current!
    if (!(message.participantId in session.participantMessages)) this.participants.get(message.participantId)!.participations++
    session.participantMessages[message.participantId] = (session.participantMessages[message.participantId] ?? 0) + 1
    session.messages++; session.last = reference(message)
    session.durationMs = session.first.local!.time.precision === 'second' && local.time.precision === 'second' ? available(time - localSeconds(session.first.local!) * 1000) : unavailable('minute-precision')
    if (newSession || previous?.participantId !== message.participantId) {
      this.finishRun(); this.turns++; this.runParticipant = message.participantId; this.runId = message.id
      if (!newSession && previous) {
        if (exact) { this.gaps.push(gap); this.participants.get(message.participantId)!.gaps.push(gap) } else this.imprecise++
      }
    }
    this.runLength++; this.previous = message
  }
  finish(): { global: DynamicsStatistics; participants: Map<ParticipantId, ParticipantDynamics>; highestParticipation: Highlight | null } {
    this.finishRun()
    for (const session of this.sessions) for (const [id, count] of Object.entries(session.participantMessages)) this.highestParticipation = updateHighlight(this.highestParticipation, count, `${session.id}/${id}`, this.options.topN)
    const durations = this.sessions.flatMap(s => s.durationMs.status === 'available' ? [s.durationMs.value] : [])
    return { global: { eligibleMessages: this.eligible, sessions: this.sessions, turns: this.turns, turnGaps: gapStatistics(this.gaps), sessionDurations: gapStatistics(durations), messagesPerSession: distribution(this.sessions.map(s => s.messages)), uncertaintyBoundaries: this.uncertainty, impreciseGapsExcluded: this.imprecise, consecutive: this.runs as RunStatistics },
      participants: new Map([...this.participants].map(([id, p]) => [id, { sessionInitiations: p.initiations, sessionParticipations: p.participations, turnGaps: gapStatistics(p.gaps), consecutive: p.runs }])), highestParticipation: this.highestParticipation }
  }
}
