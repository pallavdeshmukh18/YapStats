import { androidEvent } from './android-events'
import type { ContentExclusion, MediaType, MessageAttributes, MessageContent, ParticipantPayload, SystemEvent } from '../types'

const TYPED_MEDIA: Readonly<Record<string, MediaType>> = {
  image: 'image', video: 'video', audio: 'audio', 'video note': 'video-note',
  sticker: 'sticker', GIF: 'gif', document: 'document',
}
const EDITED = /\u200e?<This message was edited>\u200e?$/u
const DELETED = /^(?:You deleted this message\.|This message was deleted\.)$/u
const CALL = /^Missed (voice|video) call, (?:Click|Tap) to call back$/u
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\ufe0f?\u20e3/u
const URL = /https?:\/\/\S+|www\.\S+/iu

export type BodyClassification = {
  readonly content: MessageContent
  readonly attributes: MessageAttributes
} & (
  | { readonly category: 'participant-message'; readonly payload: ParticipantPayload }
  | { readonly category: 'system-event'; readonly event: SystemEvent }
  | { readonly category: 'unknown'; readonly unknownMedia: boolean }
)

function withoutMarks(value: string): string {
  return value.replace(/[\u200e\u2068\u2069]/gu, '')
}

function visibleText(text: string, exclusions: readonly ContentExclusion[]): string {
  const chunks: string[] = []
  let end = 0
  for (const exclusion of exclusions) { chunks.push(text.slice(end, exclusion.span.start)); end = exclusion.span.end }
  chunks.push(text.slice(end))
  return chunks.join('')
}

/** Templates establish origin/type; ordinary occurrences of reserved words do not. */
export function classifyBody(text: string, attributed: boolean, mediaEnvelope = false, android = false): BodyClassification {
  const exclusions: ContentExclusion[] = []
  const edited = EDITED.exec(text)
  const bodyEnd = edited?.index ?? text.length
  const semantic = text.slice(0, bodyEnd)
  const clean = withoutMarks(semantic).trim()
  let result: Omit<Extract<BodyClassification, { category: 'participant-message' }>, 'content' | 'attributes'>
    | Omit<Extract<BodyClassification, { category: 'system-event' }>, 'content' | 'attributes'>
    | Omit<Extract<BodyClassification, { category: 'unknown' }>, 'content' | 'attributes'>
  const deleted = DELETED.test(clean) || (android && /^(?:You deleted this message|This message was deleted)$/.test(clean))
  const call = CALL.exec(clean)
  const firstLineEnd = text.indexOf('\n')
  const event = android && !attributed ? androidEvent(firstLineEnd < 0 ? text : text.slice(0, firstLineEnd)) : null
  if (event) {
    result = { category: 'system-event', event: { type: event } }
    exclusions.push({ span: { start: 0, end: text.length }, reason: 'event-template' })
  } else if ((call || deleted) && edited) {
    result = { category: 'unknown', unknownMedia: false }
    exclusions.push({ span: { start: edited.index, end: text.length }, reason: 'edited-indicator' })
  } else if (call) {
    result = { category: 'system-event', event: { type: 'call', medium: call[1] as 'voice' | 'video', outcome: 'missed' } }
    exclusions.push({ span: { start: 0, end: text.length }, reason: 'event-template' })
  } else if (!attributed) {
    result = { category: 'unknown', unknownMedia: false }
  } else if (deleted && !edited) {
    result = { category: 'participant-message', payload: { kind: 'deleted' } }
    exclusions.push({ span: { start: 0, end: text.length }, reason: 'deleted-placeholder' })
  } else {
    let media: MediaType | null = null
    let unknownMedia = false
    let offset = 0
    // Inspect complete bodies, including media metadata after a filename newline.
    for (const line of semantic.split('\n')) {
      const trimmedEnd = line.replace(/\s+$/u, '')
      const match = /\u200e?\b(image|video|audio|video note|sticker|GIF|document) omitted\u200e?$/u.exec(trimmedEnd)
      if (android && withoutMarks(trimmedEnd).trim() === '<Media omitted>') {
        if (media && media !== 'unspecified') unknownMedia = true
        media = 'unspecified'
        exclusions.push({ span: { start: offset, end: offset + trimmedEnd.length }, reason: 'media-placeholder' })
      } else if (match) {
        const markerStart = match.index
        const prefix = trimmedEnd.slice(0, markerStart)
        const type = TYPED_MEDIA[match[1]]
        // Research also found captions BEFORE an inline LRM marker. The header LRM
        // supplies envelope evidence; never infer media from an arbitrary prose suffix.
        const allowedPrefix = prefix.length === 0 || (mediaEnvelope && trimmedEnd[markerStart] === '\u200e')
        if (allowedPrefix) {
          if (media && media !== type) unknownMedia = true
          media = type
          if (markerStart > 0 && type === 'document') exclusions.push({ span: { start: offset, end: offset + markerStart }, reason: 'attachment-metadata' })
          exclusions.push({ span: { start: offset + markerStart, end: offset + trimmedEnd.length }, reason: 'media-placeholder' })
        }
      } else if (/^\u200e(?:[^\n]+ omitted|<Media omitted>)\u200e?$/u.test(trimmedEnd)
        || /^<Media omitted>$/u.test(trimmedEnd)) unknownMedia = true
      offset += line.length + 1
    }
    if (unknownMedia) {
      // Evidence is insufficient to claim a supported media subtype or even authored payload.
      exclusions.length = 0
      result = { category: 'unknown', unknownMedia: true }
    } else if (media) result = { category: 'participant-message', payload: { kind: 'media', media: { type: media, availability: 'omitted' } } }
    else if (!clean) {
      result = { category: 'participant-message', payload: { kind: 'empty' } }
      if (bodyEnd > 0) exclusions.push({ span: { start: 0, end: bodyEnd }, reason: 'structural-formatting' })
    } else result = { category: 'participant-message', payload: { kind: 'text' } }
    if (edited) exclusions.push({ span: { start: edited.index, end: text.length }, reason: 'edited-indicator' })
  }
  exclusions.sort((a, b) => a.span.start - b.span.start)
  const visible = visibleText(text, exclusions)
  return {
    ...result,
    content: { text, scope: 'body', exclusions },
    attributes: { url: URL.test(visible) ? 'present' : 'absent', emoji: EMOJI.test(visible) ? 'present' : 'absent', editedIndicator: edited ? 'present' : 'absent' },
  }
}
