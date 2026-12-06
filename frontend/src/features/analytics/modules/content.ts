import { MEDIA_TYPES } from '../../chat/constants'
import type { MediaType, ParticipantMessage } from '../../chat/types'
import type { AnalyticsOptions, EmojiStatistics, Highlight, LinkStatistics, MediaStatistics, TextStatistics } from '../types'
import { Diagnostics, frequencies, increment, ratio, updateHighlight, AnalyticsFailure } from '../common'

const GRAPHEMES = new Intl.Segmenter('und', { granularity: 'grapheme' })
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\ufe0f?\u20e3/u
const ASCII = /^[\u0020-\u007e\n\r\t]*$/u
export function graphemeCount(text: string): number { return ASCII.test(text) ? text.length : Array.from(GRAPHEMES.segment(text)).length }
export function extractUrls(text: string): string[] {
  const result: string[] = []
  for (const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"']*/giu)) {
    let candidate = match[0].replace(/[.,!?;:]+$/u, '')
    for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
      while (candidate.endsWith(close) && candidate.split(close).length > candidate.split(open).length) candidate = candidate.slice(0, -1)
    }
    try { const url = new URL(/^www\./iu.test(candidate) ? 'https://' + candidate : candidate); if (['http:', 'https:'].includes(url.protocol) && url.hostname && !url.username && !url.password) result.push(url.href) } catch { /* Invalid candidates do not become URLs. */ }
  }
  return result
}
interface ContentFacts { characters: number; urls: string[]; domains: string[]; invalidUrls: number; sentences: string[][]; expression: string; questions: number; exclamations: number; emojis: string[] }
export class ContentAccumulator {
  messages = 0; words = 0; characters = 0; questionMarks = 0; exclamationMarks = 0
  emojiOccurrences = 0; emojiMessages = 0; mediaTotal = 0; linkMessages = 0; urlOccurrences = 0
  longest: Highlight | null = null
  readonly wordsMap = new Map<string, number>(); readonly bigrams = new Map<string, number>(); readonly trigrams = new Map<string, number>()
  readonly expressions = new Map<string, number>(); readonly vocabulary = new Set<string>(); readonly emojis = new Map<string, number>()
  readonly emojiDaily = new Map<string, number>(); readonly mediaDaily = new Map<string, number>(); readonly urls = new Map<string, number>(); readonly domains = new Map<string, number>()
  readonly media = Object.fromEntries(MEDIA_TYPES.map(type => [type, 0])) as Record<MediaType, number>
  private readonly stopwords: Set<string>
  readonly options: AnalyticsOptions
  constructor(options: AnalyticsOptions) { this.options = options; this.stopwords = new Set(options.stopwords.map(word => this.normalize(word))) }
  private normalize(text: string) { const normalized = text.normalize('NFC'); return this.options.caseNormalization === 'lower' ? normalized.toLowerCase() : normalized }
  prepare(text: string): ContentFacts {
    const urls = extractUrls(text), emojis: string[] = []
    if (!ASCII.test(text)) for (const { segment } of GRAPHEMES.segment(text)) if (EMOJI.test(segment)) emojis.push(segment)
    let lexical = text.replace(/(?:https?:\/\/|www\.)[^\s<>"']*/giu, ' ')
    // Keycaps contain digits; remove complete emoji clusters before lexical tokenization.
    for (const emoji of new Set(emojis)) lexical = lexical.replaceAll(emoji, ' ')
    lexical = this.normalize(lexical)
    const sentences = lexical.split(/[.!?。！？\n]+/u).map(sentence => [...sentence.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu)].map(match => match[0]).filter(token => this.options.includeNumbers || !/^\p{N}+$/u.test(token)))
    return { characters: graphemeCount(text), urls, domains: urls.map(url => new URL(url).hostname.toLowerCase().replace(/^www\./u, '')), invalidUrls: Math.max(0, (text.match(/(?:https?:\/\/|www\.)[^\s<>"']*/giu)?.length ?? 0) - urls.length), sentences, expression: this.normalize(text).replace(/\s+/gu, ' '), questions: (lexical.match(/[?？]/gu) ?? []).length, exclamations: (lexical.match(/[!！]/gu) ?? []).length, emojis }
  }
  add(message: ParticipantMessage, text: string, date: string | null, diagnostics?: Diagnostics, prepared?: ContentFacts): ContentFacts | undefined {
    const limit = this.options.maxDistinctTerms
    if (message.payload.kind === 'media') { this.mediaTotal++; this.media[message.payload.media.type]++; if (date) increment(this.mediaDaily, date) }
    if (!text) return
    const facts = prepared ?? this.prepare(text), { characters, urls, expression } = facts
    this.messages++; this.characters += characters
    if (urls.length) this.linkMessages++
    this.urlOccurrences += urls.length
    for (const url of urls) increment(this.urls, url, limit)
    for (const domain of facts.domains) increment(this.domains, domain, limit)
    diagnostics?.add('INVALID_URL', facts.invalidUrls)
    const words = facts.sentences.flat(); this.words += words.length
    for (const word of words) {
      if (!this.vocabulary.has(word) && this.vocabulary.size >= limit) throw new AnalyticsFailure('RESOURCE_LIMIT')
      this.vocabulary.add(word); if (!this.stopwords.has(word)) increment(this.wordsMap, word, limit)
    }
    for (const tokens of facts.sentences) {
      for (let i = 0; i < tokens.length; i++) {
        if (i + 1 < tokens.length && !tokens.slice(i, i + 2).some(token => this.stopwords.has(token))) increment(this.bigrams, tokens.slice(i, i + 2).join(' '), limit)
        if (i + 2 < tokens.length && !tokens.slice(i, i + 3).some(token => this.stopwords.has(token))) increment(this.trigrams, tokens.slice(i, i + 3).join(' '), limit)
      }
    }
    if (expression.length <= 160) increment(this.expressions, expression, limit)
    this.questionMarks += facts.questions; this.exclamationMarks += facts.exclamations
    this.longest = updateHighlight(this.longest, characters, message.id, this.options.topN)
    for (const segment of facts.emojis) { this.emojiOccurrences++; increment(this.emojis, segment, limit); if (date) increment(this.emojiDaily, date) }
    if (facts.emojis.length) this.emojiMessages++
    return facts
  }
  finish(): { text: TextStatistics; emoji: EmojiStatistics; media: MediaStatistics; links: LinkStatistics } {
    const n = this.options.topN
    return {
      text: { messages: this.messages, words: this.words, characters: this.characters, averageWords: ratio(this.words, this.messages), averageCharacters: ratio(this.characters, this.messages), vocabularySize: this.vocabulary.size, wordFrequency: frequencies(this.wordsMap, n), bigrams: frequencies(this.bigrams, n), trigrams: frequencies(this.trigrams, n), expressions: frequencies(this.expressions, n, 2), questionMarks: this.questionMarks, exclamationMarks: this.exclamationMarks, longestMessages: this.longest },
      emoji: { occurrences: this.emojiOccurrences, unique: this.emojis.size, messages: this.emojiMessages, ranking: frequencies(this.emojis, n), daily: frequencies(this.emojiDaily).sort((a, b) => a.value < b.value ? -1 : 1) },
      media: { total: this.mediaTotal, byType: this.media, daily: frequencies(this.mediaDaily).sort((a, b) => a.value < b.value ? -1 : 1) },
      links: { messages: this.linkMessages, occurrences: this.urlOccurrences, unique: this.urls.size, domains: frequencies(this.domains, n), urls: frequencies(this.urls, n) },
    }
  }
}
