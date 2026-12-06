import { describe, expect, it } from 'vitest'
import { parseWhatsAppChat } from '../index'
import { OPTIONS, header, conversation, codes, lexical } from './helpers'

describe('classification and nonduplicating metadata exclusions', () => {
  it.each([
    ['image', 'image'], ['video', 'video'], ['audio', 'audio'], ['video note', 'video-note'],
    ['sticker', 'sticker'], ['GIF', 'gif'], ['document', 'document'],
  ])('classifies %s omitted as %s', (label, type) => {
    const result = parseWhatsAppChat('\u200e' + header('Aster: \u200e' + label + ' omitted'), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ category: 'participant-message', payload: { kind: 'media', media: { type, availability: 'omitted' } } })
    expect(lexical(result)).toBe('')
  })
  it('preserves captions while excluding filename metadata and edited suffix', () => {
    const text = '\u200e' + header('Aster: \u200e\u2068training.txt\u2069 • \u200edocument omitted') + '\nA fictional caption. <This message was edited>'
    const result = parseWhatsAppChat(text, OPTIONS)
    expect(lexical(result)).toBe('\nA fictional caption. ')
    expect(conversation(result).messages[0].attributes.editedIndicator).toBe('present')
  })
  it.each(['I quote image omitted in a sentence.', '"image omitted"', 'This message was deleted. Or was it?', 'The word omitted is ordinary prose.'])('keeps quoted metadata as text: %s', body => {
    expect(conversation(parseWhatsAppChat(header('Aster: ' + body), OPTIONS)).messages[0]).toMatchObject({ category: 'participant-message', payload: { kind: 'text' } })
  })
  it('retains unknown media-like bodies without inventing a subtype', () => {
    const result = parseWhatsAppChat('\u200e' + header('Aster: \u200ehologram omitted'), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ category: 'unknown' })
    expect(codes(result)).toContain('UNKNOWN_MEDIA_PLACEHOLDER')
  })
  it.each(['You deleted this message.', 'This message was deleted.'])('recognizes complete deletion marker %s', body => {
    const result = parseWhatsAppChat(header('Aster: ' + body), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ category: 'participant-message', payload: { kind: 'deleted' } })
    expect(lexical(result)).toBe('')
  })
  it('recognizes attributed and senderless missed calls as events', () => {
    const result = parseWhatsAppChat([header('Aster: \u200eMissed voice call, \u200eClick to call back'), header('Missed video call, Tap to call back')].join('\n'), OPTIONS)
    const messages = conversation(result).messages
    expect(messages.map(message => message.category)).toEqual(['system-event', 'system-event'])
    expect(messages[0]).toHaveProperty('participantId'); expect(messages[1]).not.toHaveProperty('participantId')
    if (result.inspection.status !== 'available') throw new Error('Expected inspection')
    expect(result.inspection.participantMessages).toBe(0)
  })
  it('keeps URLs and multi-code-point emoji as secondary text attributes', () => {
    const result = parseWhatsAppChat(header('Aster: 🇮🇳 1️⃣ https://example.invalid/notes'), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ payload: { kind: 'text' }, attributes: { url: 'present', emoji: 'present' } })
  })
  it('never interpolates source content into diagnostic descriptions', () => {
    const secret = 'FictionalSensitiveToken'
    const result = parseWhatsAppChat([header(secret + ': Text.'), header(secret + ': Earlier.', '8:00:00')].join('\n'), OPTIONS, { filename: secret + '.txt' })
    expect(JSON.stringify(result.diagnostics)).not.toContain(secret)
  })
})

describe('inline media metadata regression cases', () => {
  it('preserves captions preceding an inline placeholder in a marked media envelope', () => {
    const text = '\u200e' + header('Aster: A fictional caption \u200eimage omitted')
    const result = parseWhatsAppChat(text, OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ payload: { kind: 'media', media: { type: 'image' } } })
    expect(lexical(result)).toBe('A fictional caption ')
  })
  it('preserves multiline captions before the final marker', () => {
    const result = parseWhatsAppChat('\u200e' + header('Aster: Caption first line') + '\nCaption second line \u200evideo omitted', OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ payload: { kind: 'media', media: { type: 'video' } } })
    expect(lexical(result)).toBe('Caption first line\nCaption second line ')
  })
  it('excludes an unwrapped filename and page metadata in the document marker line', () => {
    const result = parseWhatsAppChat('\u200e' + header('Aster: synthetic-notes.pdf • \u200e2 pages \u200edocument omitted'), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ payload: { kind: 'media', media: { type: 'document' } } })
    expect(lexical(result)).toBe('')
  })
  it('does not interpret an inline marker quotation without a marked envelope', () => {
    const result = parseWhatsAppChat(header('Aster: An inline quote \u200eimage omitted'), OPTIONS)
    expect(conversation(result).messages[0]).toMatchObject({ payload: { kind: 'text' } })
  })
})

it('does not resolve conflicting complete metadata by accidental regex order', () => {
  const result = parseWhatsAppChat(header('Aster: You deleted this message. <This message was edited>'), OPTIONS)
  expect(conversation(result).messages[0].category).toBe('unknown')
  expect(codes(result)).toContain('UNKNOWN_RECORD')
})
