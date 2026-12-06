import type { ParticipantId } from './shared.types'

export interface Participant {
  readonly id: ParticipantId
  /** Exact label at the validated sender boundary; private, local-only data. */
  readonly originalSenderLabel: string
  /** Presentation may change without merging identity or changing source evidence. */
  readonly displayName: string
}
