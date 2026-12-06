import type { LocalDateTime, ParticipantMessage } from '../../chat/types'
import { localSeconds } from '../../chat/parser/calendar'
import { available, dateKey, dayNumber, frequencies, increment, leaders, parseDateKey, unavailable, weekday, Diagnostics, AnalyticsFailure, reference } from '../common'
import type { AnalyticsOptions, DailyActivity, MessageReference, StreakStatistics, TemporalStatistics } from '../types'

export class TemporalAccumulator {
  readonly hourly = Array<number>(24).fill(0); readonly weekdays = Array<number>(7).fill(0)
  readonly heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  readonly days = new Map<number, DailyActivity>(); readonly weeks = new Map<string, number>(); readonly months = new Map<string, number>(); readonly years = new Map<string, number>()
  longestInactivity: TemporalStatistics['longestInactivity'] = null
  first: MessageReference | null = null; last: MessageReference | null = null
  firstSeconds = Infinity; lastSeconds = -Infinity; eligible = 0; excluded = 0
  readonly options: AnalyticsOptions
  constructor(options: AnalyticsOptions) { this.options = options }
  add(message: ParticipantMessage, local: LocalDateTime) {
    const seconds = localSeconds(local), day = dayNumber(local), date = dateKey(day), dow = weekday(day), ref = reference(message)
    this.eligible++; this.hourly[local.time.hour]++; this.weekdays[dow]++; this.heatmap[dow][local.time.hour]++
    if (seconds < this.firstSeconds) { this.firstSeconds = seconds; this.first = ref }
    if (seconds >= this.lastSeconds) { this.lastSeconds = seconds; this.last = ref }
    const existing = this.days.get(day)
    this.days.set(day, { date, count: (existing?.count ?? 0) + 1,
      first: !existing || seconds < localSeconds(existing.first.local!) ? ref : existing.first,
      last: !existing || seconds >= localSeconds(existing.last.local!) ? ref : existing.last,
    })
    const weekDay = day - ((dow - this.options.weekStartsOn + 7) % 7)
    increment(this.weeks, dateKey(weekDay)); increment(this.months, date.slice(0, 7)); increment(this.years, date.slice(0, 4))
  }
  finish(bounds?: readonly [number, number]): TemporalStatistics {
    const days = [...this.days.keys()].sort((a, b) => a - b)
    const first = bounds?.[0] ?? days[0], last = bounds?.[1] ?? days.at(-1)
    const trends: TemporalStatistics['trends'][number][] = []
    if (first !== undefined && last !== undefined) {
      if (last - first + 1 > this.options.maxCalendarDays) throw new AnalyticsFailure('RESOURCE_LIMIT')
      let previous: number | null = null
      for (let day = first; day <= last; day++) {
        const count = this.days.get(day)?.count ?? 0
        trends.push({ date: dateKey(day), count, delta: previous === null ? null : count - previous, percentChange: previous ? (count - previous) / previous * 100 : null })
        previous = count
      }
    }
    return { eligibleMessages: this.eligible, excludedMessages: this.excluded, hourly: this.hourly, weekdays: this.weekdays, heatmap: this.heatmap,
      daily: days.map(day => this.days.get(day)!), weekly: frequencies(this.weeks).sort((a, b) => a.value < b.value ? -1 : 1), monthly: frequencies(this.months).sort((a, b) => a.value < b.value ? -1 : 1), yearly: frequencies(this.years).sort((a, b) => a.value < b.value ? -1 : 1),
      peakHours: leaders(this.hourly.map((value, key) => ({ key, value }))), peakWeekdays: leaders(this.weekdays.map((value, key) => ({ key, value }))),
      busiestDays: leaders(days.map(day => ({ key: dateKey(day), value: this.days.get(day)!.count }))), busiestWeeks: leaders([...this.weeks].map(([key, value]) => ({ key, value }))), busiestMonths: leaders([...this.months].map(([key, value]) => ({ key, value }))),
      trends, longestInactivity: this.longestInactivity,
    }
  }
}

export function streaks(daysInput: Iterable<number>, bounds: readonly [number, number] | null, options: AnalyticsOptions, diagnostics?: Diagnostics): StreakStatistics {
  const days = [...daysInput].sort((a, b) => a - b), set = new Set(days)
  const ref = options.referenceDate === 'last-recorded-day' ? bounds?.[1] ?? null : parseDateKey(options.referenceDate)
  if (options.referenceDate !== 'last-recorded-day' && ref === null) throw new AnalyticsFailure('INVALID_INPUT')
  let longest = 0, run = 0, start = 0, longestInactive = 0
  const ranges: { start: string; end: string }[] = []
  for (let i = 0; i < days.length; i++) {
    if (i && days[i] === days[i - 1] + 1) run++
    else { run = 1; start = days[i]; if (i) longestInactive = Math.max(longestInactive, days[i] - days[i - 1] - 1) }
    if (run > longest) { longest = run; ranges.length = 0 }
    if (run === longest) { if (ranges.at(-1)?.start === dateKey(start)) ranges.pop(); ranges.push({ start: dateKey(start), end: dateKey(days[i]) }) }
  }
  if (bounds) longestInactive = days.length ? Math.max(longestInactive, days[0] - bounds[0], bounds[1] - days[days.length - 1]) : bounds[1] - bounds[0] + 1
  let current = 0
  const outside = ref !== null && bounds !== null && (ref < bounds[0] || ref > bounds[1])
  if (outside) diagnostics?.add('REFERENCE_OUTSIDE_EXPORT')
  if (ref !== null && !outside && bounds) while (set.has(ref - current)) current++
  return { referenceDate: ref === null ? null : dateKey(ref), current: !bounds || ref === null ? unavailable('no-valid-timestamps') : outside ? unavailable('reference-outside-export') : available(current),
    longestDays: longest, longestRanges: ranges, longestInactiveDays: bounds ? available(longestInactive) : unavailable('no-valid-timestamps') }
}
