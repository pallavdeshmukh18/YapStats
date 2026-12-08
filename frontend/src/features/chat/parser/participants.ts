import { androidEvent } from './android-events'
import type { ContentSpan, Participant } from '../types'
import type { DraftRecord, SenderResolution } from './internal.types'

function validLabel(label: string): boolean {
  if (!label.trim()) return false
  for (let i = 0; i < label.length; i++) if (label.charCodeAt(i) < 32) return false
  return true
}

interface PrefixNode {
  readonly children: Map<string, PrefixNode>
  terminal: boolean
}

/** Prefix trie avoids trying/copying every label at every colon in long body text. */
export class SenderLabels {
  private readonly root: PrefixNode = { children: new Map(), terminal: false }

  add(label: string) {
    let node = this.root
    for (let i = 0; i < label.length; i++) {
      const character = label[i]
      let next = node.children.get(character)
      if (!next) { next = { children: new Map(), terminal: false }; node.children.set(character, next) }
      node = next
    }
    node.terminal = true
  }

  matchingPrefixes(body: string): number[] {
    let node = this.root
    const matches: number[] = []
    for (let i = 0; i < body.length; i++) {
      const next = node.children.get(body[i])
      if (!next) break
      node = next
      const end = i + 1
      if (node.terminal && body[end] === ':' && (end + 1 === body.length || body[end + 1] === ' ')) matches.push(end)
    }
    return matches
  }
}

/** Establish labels from unambiguous envelopes, including ones later in the file. */
export function discoverLabels(records: readonly DraftRecord[]): SenderLabels {
  const labels = new SenderLabels()
  for (const record of records) {
    if (!record.header) continue
    if (record.header.format === 'android' && androidEvent(record.header.body)) continue
    const body = record.header.body
    const first = body.indexOf(': ')
    // A terminal colon after a ': ' delimiter is body text, e.g. a checklist heading.
    const delimiter = first < 0 && body.endsWith(':') ? body.length - 1 : first
    if (delimiter < 0 || (first >= 0 && body.indexOf(': ', first + 2) >= 0)) continue
    const label = body.slice(0, delimiter)
    if (validLabel(label)) labels.add(label)
  }
  return labels
}

export function resolveSender(body: string, labels: SenderLabels): SenderResolution {
  const matches = labels.matchingPrefixes(body)
  if (matches.length > 1) return { status: 'ambiguous', candidates: [
    { start: 0, end: matches[0] }, ...matches.slice(1).map(end => ({ start: 0, end })),
  ] }
  const best = matches[0]
  if (best !== undefined) return {
    status: 'resolved', label: body.slice(0, best), bodyStart: best + (body[best + 1] === ' ' ? 2 : 1),
  }
  // Numeric spans only: do not repeatedly copy/scan growing potential label strings.
  const candidates: ContentSpan[] = []
  const firstContent = body.search(/\S/u)
  let firstControl = body.length
  for (let i = 0; i < body.length; i++) if (body.charCodeAt(i) < 32) { firstControl = i; break }
  let position = body.indexOf(': ')
  while (position >= 0) {
    if (firstContent >= 0 && position > firstContent && position <= firstControl) candidates.push({ start: 0, end: position })
    position = body.indexOf(': ', position + 2)
  }
  if (candidates.length > 1) return { status: 'ambiguous', candidates: [candidates[0], ...candidates.slice(1)] }
  return { status: 'absent' }
}

export class Participants {
  readonly values: Participant[] = []
  private readonly byLabel = new Map<string, Participant>()

  get(label: string): Participant {
    const existing = this.byLabel.get(label)
    if (existing) return existing
    const value: Participant = { id: `participant:${this.values.length}`, originalSenderLabel: label, displayName: label }
    this.values.push(value)
    this.byLabel.set(label, value)
    return value
  }
}
